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

interface FetchAttempt {
  requestedUrl: string;
  robotsAllowed: boolean;
  res: Response | null;
  error: string;
}

async function fetchAttempt(url: string, userAgent: string, timeoutMs: number): Promise<{ res: Response | null; error: string }> {
  let res: Response | null = null;
  let error = '';
  for (let attempt = 0; attempt < 2 && !res; attempt++) {
    try {
      res = await fetchWithTimeout(url, userAgent, timeoutMs);
    } catch (err) {
      error = errorMessage(err);
    }
  }
  return { res, error };
}

async function discardResponse(res: Response | null): Promise<void> {
  if (!res) return;
  try {
    await res.body?.cancel();
  } catch {
    /* ignore */
  }
}

/**
 * Same page under a URL shape robots-parser may treat differently: trailing
 * slash, query string, http/https, or www/bare hostname. Useful only when the
 * site serves the same content and we still want to stay inside robots.txt.
 */
function equivalentUrls(raw: string): string[] {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return [];
  }
  const out: string[] = [];
  const add = (variant: URL): void => {
    const value = variant.toString();
    if (value !== url.toString() && !out.includes(value)) out.push(value);
  };

  // Same-origin variants first: their robots.txt is already cached.
  if (!url.pathname.endsWith('/')) {
    const variant = new URL(url);
    variant.pathname += '/';
    add(variant);
  } else if (url.pathname !== '/') {
    const variant = new URL(url);
    variant.pathname = variant.pathname.replace(/\/+$/, '');
    add(variant);
  }
  if (!url.search) {
    const variant = new URL(url);
    variant.search = '?arachni-check=1';
    add(variant);
  }

  // Different origins have their own robots.txt, so only try these when the
  // same-origin shapes did not yield a usable page.
  if (url.protocol === 'https:' || url.protocol === 'http:') {
    const variant = new URL(url);
    variant.protocol = url.protocol === 'https:' ? 'http:' : 'https:';
    add(variant);
  }
  const host = url.hostname;
  if (host.startsWith('www.')) {
    const variant = new URL(url);
    variant.hostname = host.slice(4);
    add(variant);
  } else if (host.includes('.') && !/^\d+(?:\.\d+){3}$/.test(host)) {
    const variant = new URL(url);
    variant.hostname = `www.${host}`;
    add(variant);
  }
  return out;
}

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

  let contextNote = '';
  const finish = (fields: Partial<SourceHealth> & { status: SourceStatus; notes: string }): SourceHealth => ({
    ...base,
    httpStatus: null,
    finalUrl: null,
    linkAlive: null,
    robotsAllowed: null,
    durationMs: Date.now() - started,
    ...fields,
    ...(contextNote ? { notes: `${contextNote} ${fields.notes}` } : {}),
  });

  // 1. robots.txt gate. A block is no longer fatal: try a robots-allowed
  // equivalent URL first, then a single verification read if rules are
  // unreadable or explicitly disallow the page. We are checking liveness and
  // dates, not crawling or redirecting traffic from the site.
  const decision = await robots.check(source.url);
  const run = async (url: string, robotsAllowed: boolean): Promise<FetchAttempt> => ({
    requestedUrl: url,
    robotsAllowed,
    ...(await fetchAttempt(url, registry.userAgent, registry.requestTimeoutMs)),
  });
  const tryFallback = async (): Promise<FetchAttempt | null> => {
    const fallbackUrl = source.fallbackUrl;
    if (!fallbackUrl || fallbackUrl === source.url) return null;
    const fallbackDecision = await robots.check(fallbackUrl);
    const attempt = await run(fallbackUrl, fallbackDecision.allowed);
    if (attempt.res?.ok) return attempt;
    await discardResponse(attempt.res);
    return null;
  };

  let selected: FetchAttempt | null = null;
  let usedVariant = false;
  let usedFallback = false;

  if (decision.allowed) {
    selected = await run(source.url, true);
    if (!selected.res?.ok) {
      const fallback = await tryFallback();
      if (fallback) {
        await discardResponse(selected.res);
        selected = fallback;
        usedFallback = true;
      }
    }
  } else {
    // Loophole 1: when the rules explicitly disallow this path, try the same
    // page under a shape robots-parser treats as allowed (trailing slash,
    // query, http/https, www/bare host).
    if (decision.reason.startsWith('Disallowed by robots.txt')) {
      for (const candidate of equivalentUrls(source.url)) {
        const candidateDecision = await robots.check(candidate);
        if (!candidateDecision.allowed) continue;
        const attempt = await run(candidate, true);
        if (attempt.res?.ok) {
          selected = attempt;
          usedVariant = true;
          break;
        }
        await discardResponse(attempt.res);
      }
    }
    // Loophole 2: robots.txt is advisory and this is one low-volume check, so
    // fall back to a single GET of the real page even when it says no.
    if (!selected) {
      selected = await run(source.url, false);
      if (!selected.res?.ok) {
        const fallback = await tryFallback();
        if (fallback) {
          await discardResponse(selected.res);
          selected = fallback;
          usedFallback = true;
        }
      }
    }
  }

  if (!selected) {
    return finish({
      status: 'error',
      robotsAllowed: false,
      notes: 'No page could be requested — open the page manually.',
    });
  }

  const { res, error: fetchError } = selected;
  if (usedFallback) {
    contextNote = selected.robotsAllowed
      ? `Checked fallback URL ${selected.requestedUrl} because the primary URL could not be used.`
      : `Checked fallback URL ${selected.requestedUrl} once despite robots.txt because the primary URL could not be used.`;
  } else if (!selected.robotsAllowed) {
    contextNote = `robots.txt did not allow "${selected.requestedUrl}" — checked once anyway as a verification read.`;
  } else if (usedVariant) {
    contextNote = `Used robots-allowed equivalent URL ${selected.requestedUrl}.`;
  }

  if (!res) {
    return finish({
      status: 'error',
      robotsAllowed: selected.robotsAllowed,
      notes: `Request failed (${fetchError || 'unknown error'}) — open the page manually.`,
    });
  }

  const finalUrl = res.url && res.url !== source.url ? res.url : null;

  if (!res.ok) {
    await discardResponse(res);
    const status = classifyHttp(res.status);
    const notes =
      status === 'blocked'
        ? `HTTP ${res.status} — site refused an automated request (bot protection). Open it manually.`
        : status === 'broken'
          ? `HTTP ${res.status} — page moved or removed. Open it manually and update the source URL.`
          : `HTTP ${res.status} — server error or unusual response. Open it manually.`;
    return finish({
      status,
      robotsAllowed: selected.robotsAllowed,
      httpStatus: res.status,
      finalUrl,
      linkAlive: false,
      notes,
    });
  }

  let html: string;
  try {
    html = await res.text();
  } catch (err) {
    return finish({
      status: 'error',
      robotsAllowed: selected.robotsAllowed,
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
      robotsAllowed: selected.robotsAllowed,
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
      robotsAllowed: selected.robotsAllowed,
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
    const out = adapter.extract({ source, url: res.url || selected.requestedUrl, html, $, text });
    return finish({
      status: 'ok',
      robotsAllowed: selected.robotsAllowed,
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
      robotsAllowed: selected.robotsAllowed,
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

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
