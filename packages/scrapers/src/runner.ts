import * as cheerio from 'cheerio';
import type { SourceEntry, SourceHealth, SourceRegistry, SourceStatus } from '@arachni/schema';
import { ADAPTERS_BY_ID, LINK_ONLY_ADAPTER, ParseError } from './adapters';
import { createRobotsCache, errorMessage, fetchWithTimeout, sleep } from './fetch';

export interface CheckOptions {
  registry: SourceRegistry;
  offline?: boolean;
  only?: string[];
  now?: Date;
  /** Results from the previous dataset, reused in offline mode. */
  previous?: SourceHealth[];
  delayMs?: number;
  log?: (line: string) => void;
}

const MAX_HTML_BYTES = 3_000_000;

export async function runChecks(opts: CheckOptions): Promise<SourceHealth[]> {
  const { registry } = opts;
  const now = opts.now ?? new Date();
  const offline = opts.offline ?? false;
  const delayMs = opts.delayMs ?? registry.minDelayMsBetweenRequests;
  const log = opts.log ?? (() => {});
  const previousById = new Map((opts.previous ?? []).map((s) => [s.sourceId, s]));
  const robots = createRobotsCache(registry.userAgent, registry.requestTimeoutMs);

  const selected = registry.sources.filter((s) => s.enabled && (!opts.only?.length || opts.only.includes(s.id)));
  const results: SourceHealth[] = [];
  let fetchedAny = false;

  for (const source of selected) {
    if (offline) {
      const prev = previousById.get(source.id);
      results.push(prev ?? skippedEntry(source, now, 'Offline refresh — no previous check on record'));
      log(`${source.id.padEnd(28)} ${offline ? 'kept previous result' : ''}`);
      continue;
    }

    if (fetchedAny && delayMs > 0) await sleep(delayMs);
    fetchedAny = true;

    const result = await checkOne(source, registry, robots, now);
    results.push(result);
    log(
      `${result.sourceId.padEnd(28)} ${result.status.padEnd(8)} ${String(result.httpStatus ?? '—').padEnd(4)} ${result.durationMs ?? '—'}ms  ${truncate(result.notes, 90)}`,
    );
  }

  return results;
}

function skippedEntry(source: SourceEntry, now: Date, note: string): SourceHealth {
  return {
    sourceId: source.id,
    programmeId: source.programmeId,
    programmeName: source.programmeId,
    url: source.url,
    ...(source.fallbackUrl ? { fallbackUrl: source.fallbackUrl } : {}),
    mode: source.adapter === LINK_ONLY_ADAPTER ? 'link-only' : 'parse',
    adapter: source.adapter,
    status: 'skipped',
    httpStatus: null,
    finalUrl: null,
    linkAlive: null,
    robotsAllowed: null,
    checkedAt: now.toISOString(),
    durationMs: null,
    notes: note,
    signals: null,
    deadlineDrift: false,
  };
}

async function checkOne(
  source: SourceEntry,
  registry: SourceRegistry,
  robots: ReturnType<typeof createRobotsCache>,
  now: Date,
): Promise<SourceHealth> {
  const started = Date.now();
  const isLinkOnly = source.adapter === LINK_ONLY_ADAPTER;
  const base = {
    sourceId: source.id,
    programmeId: source.programmeId,
    programmeName: source.programmeId,
    url: source.url,
    ...(source.fallbackUrl ? { fallbackUrl: source.fallbackUrl } : {}),
    mode: (isLinkOnly ? 'link-only' : 'parse') as 'link-only' | 'parse',
    adapter: source.adapter,
    checkedAt: now.toISOString(),
    signals: null,
    deadlineDrift: false,
  };

  const finish = (fields: Partial<SourceHealth> & { status: SourceStatus; notes: string }): SourceHealth => ({
    ...base,
    httpStatus: null,
    finalUrl: null,
    linkAlive: null,
    robotsAllowed: null,
    durationMs: Date.now() - started,
    ...fields,
  });

  // 1. robots.txt gate
  const decision = await robots.check(source.url);
  if (!decision.allowed) {
    const reason = decision.reason.startsWith('robots.txt') ? decision.reason : `${capitalise(decision.reason)}`;
    return finish({
      status: 'blocked',
      robotsAllowed: false,
      notes: `${reason} — not fetched. Open the page manually.`,
    });
  }

  // 2. polite, identified GET (one retry for transient network failures)
  let res: Response | null = null;
  let fetchError = '';
  for (let attempt = 0; attempt < 2 && !res; attempt++) {
    try {
      res = await fetchWithTimeout(source.url, registry.userAgent, registry.requestTimeoutMs);
    } catch (err) {
      fetchError = errorMessage(err);
    }
  }
  if (!res) {
    return finish({
      status: 'error',
      robotsAllowed: true,
      notes: `Request failed (${fetchError}) — open the page manually.`,
    });
  }

  const finalUrl = res.url && res.url !== source.url ? res.url : null;

  if (!res.ok) {
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    const status = classifyHttp(res.status);
    const notes =
      status === 'blocked'
        ? `HTTP ${res.status} — site refused an automated request (bot protection). Open it manually.`
        : status === 'broken'
          ? `HTTP ${res.status} — page moved or removed. Open it manually and update the source URL.`
          : `HTTP ${res.status} — server error or unusual response. Open it manually.`;
    return finish({ status, robotsAllowed: true, httpStatus: res.status, finalUrl, linkAlive: false, notes });
  }

  let html: string;
  try {
    html = await res.text();
  } catch (err) {
    return finish({
      status: 'error',
      robotsAllowed: true,
      httpStatus: res.status,
      finalUrl,
      notes: `Could not read response body (${errorMessage(err)})`,
    });
  }
  if (html.length > MAX_HTML_BYTES) html = html.slice(0, MAX_HTML_BYTES);

  // 3. link-only sources: reachable, but a human must read them
  if (isLinkOnly) {
    return finish({
      status: 'manual',
      robotsAllowed: true,
      httpStatus: res.status,
      finalUrl,
      linkAlive: true,
      notes: `Link is live — no automatic parser configured. ${source.note || 'Verify the dates and facts on the page.'}`,
    });
  }

  // 4. run the adapter
  const adapter = ADAPTERS_BY_ID[source.adapter];
  if (!adapter) {
    return finish({
      status: 'manual',
      robotsAllowed: true,
      httpStatus: res.status,
      finalUrl,
      linkAlive: true,
      notes: `Unknown adapter "${source.adapter}" — configure one or use ${LINK_ONLY_ADAPTER}.`,
    });
  }

  try {
    const $ = cheerio.load(html);
    $('script, style, noscript, template, svg').remove();
    const text = ($('body').text() || $.root().text()).replace(/\s+/g, ' ').trim();
    const out = adapter.extract({ source, url: res.url || source.url, html, $, text });
    return finish({
      status: 'ok',
      robotsAllowed: true,
      httpStatus: res.status,
      finalUrl,
      linkAlive: true,
      signals: out.signals,
      notes: out.notes ?? `Parsed by ${adapter.id}`,
    });
  } catch (err) {
    const isParse = err instanceof ParseError;
    return finish({
      status: 'manual',
      robotsAllowed: true,
      httpStatus: res.status,
      finalUrl,
      linkAlive: true,
      notes: isParse
        ? `Page reachable, but adapter "${adapter.id}" could not find the expected content (${err.message}). Verify manually.`
        : `Adapter "${adapter.id}" crashed (${errorMessage(err)}). Verify manually.`,
    });
  }
}

export function classifyHttp(status: number): SourceStatus {
  if (status >= 200 && status < 300) return 'ok';
  if ([401, 403, 407, 412, 429, 451, 999].includes(status)) return 'blocked';
  if (status === 404 || status === 410) return 'broken';
  return 'error';
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
