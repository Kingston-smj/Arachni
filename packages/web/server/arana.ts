import { extractText } from 'unpdf';
import {
  ARANA_DISCLAIMER,
  type AranaConfigInfo,
  type AranaDeadline,
  type AranaEngineInfo,
  type AranaEvidence,
  type AranaFind,
  type AranaFindResponse,
  type AranaResponse,
  type AranaVerifyDetails,
  type AranaVerifyResponse,
  type DeadlineConfidence,
} from '../src/arana-types.ts';

export interface AranaEnv {
  [key: string]: string | undefined;
  XAI_API_KEY?: string;
  XAI_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  MARIN_API_KEY?: string;
  MARIN_MODEL?: string;
  MARIN_BASE_URL?: string;
  ARANA_FIND_PROVIDER?: string;
  ARANA_VERIFY_PROVIDER?: string;
}

export interface AranaRequestBody {
  mode?: unknown;
  query?: unknown;
  url?: unknown;
  text?: unknown;
}

type Provider = 'xai' | 'gemini' | 'marin';
type FetchLike = typeof fetch;

const DEFAULT_XAI_MODEL = 'grok-4.20-non-reasoning';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_MARIN_MODEL = 'deepseek-v4.1-flash-1214';
const DEFAULT_MARIN_BASE_URL = 'https://fabric.marin.io';
const MAX_SOURCE_CHARS = 28_000;
const MAX_PDF_BYTES = 12 * 1024 * 1024;
const MAX_ITEMS = 5;

function cleanString(value: unknown, max = 600): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed) return undefined;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function cleanDeadline(value: unknown): AranaDeadline | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const obj = value as Record<string, unknown>;
  const text = cleanString(obj.text, 240);
  if (!text) return undefined;
  const rawConfidence = cleanString(obj.confidence, 20)?.toLowerCase();
  const confidence: DeadlineConfidence =
    rawConfidence === 'confirmed' || rawConfidence === 'reported' ? rawConfidence : 'unknown';
  return { text, confidence };
}

/** Pull the first JSON object out of a model reply (handles ``` fences and stray prose). */
export function parseModelJson(text: string): Record<string, unknown> {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('The model did not return JSON.');
  }
  const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('The model returned JSON that was not an object.');
  }
  return parsed as Record<string, unknown>;
}

/** Convert raw HTML into readable plain text for the model. */
export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(?:br|hr)\b[^>]*>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|header|footer)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const decoded = stripped
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : ' ';
    });
  return decoded
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function providerHasKey(provider: Provider, env: AranaEnv): boolean {
  if (provider === 'xai') return !!env.XAI_API_KEY;
  if (provider === 'gemini') return !!env.GEMINI_API_KEY;
  return !!env.MARIN_API_KEY;
}

function engineFor(provider: Provider, env: AranaEnv, liveSearch: boolean): AranaEngineInfo {
  if (provider === 'xai') {
    return { provider, model: env.XAI_MODEL?.trim() || DEFAULT_XAI_MODEL, liveSearch };
  }
  if (provider === 'gemini') {
    return { provider, model: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL, liveSearch };
  }
  return { provider, model: env.MARIN_MODEL?.trim() || DEFAULT_MARIN_MODEL, liveSearch };
}

function explicitProvider(raw: string | undefined): Provider | undefined {
  const value = raw?.trim().toLowerCase();
  return value === 'xai' || value === 'gemini' || value === 'marin' ? value : undefined;
}

function pickProvider(mode: 'find' | 'verify', env: AranaEnv): Provider | undefined {
  const explicit = explicitProvider(mode === 'find' ? env.ARANA_FIND_PROVIDER : env.ARANA_VERIFY_PROVIDER);
  if (explicit) return explicit;
  const order: Provider[] = mode === 'find' ? ['marin', 'gemini', 'xai'] : ['marin', 'gemini', 'xai'];
  return order.find((p) => providerHasKey(p, env));
}

export function describeAranaConfig(env: AranaEnv): AranaConfigInfo {
  const findProvider = pickProvider('find', env);
  const verifyProvider = pickProvider('verify', env);
  const find = findProvider && providerHasKey(findProvider, env)
    ? engineFor(findProvider, env, findProvider === 'xai' || findProvider === 'gemini')
    : null;
  const verify = verifyProvider && providerHasKey(verifyProvider, env)
    ? engineFor(verifyProvider, env, false)
    : null;
  return {
    find,
    verify,
    ready: !!find && !!verify,
    keyFiles: ['packages/web/.env.local'],
  };
}

async function callXai(
  env: AranaEnv,
  prompt: string,
  useSearch: boolean,
  fetchImpl: FetchLike,
): Promise<string> {
  const response = await fetchImpl('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${env.XAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.XAI_MODEL?.trim() || DEFAULT_XAI_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      ...(useSearch
        ? {
            search_parameters: {
              mode: 'auto',
              return_citations: true,
              max_search_results: 8,
            },
          }
        : {}),
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`xAI returned ${response.status}: ${body.slice(0, 240)}`);
  }
  const data = JSON.parse(body) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('xAI returned an empty reply.');
  return content;
}

async function callGemini(
  env: AranaEnv,
  prompt: string,
  useSearch: boolean,
  fetchImpl: FetchLike,
): Promise<string> {
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const response = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY ?? '',
    },
    body: JSON.stringify({
      model,
      input: prompt,
      store: false,
      ...(useSearch ? { tools: [{ type: 'google_search' }] } : {}),
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Gemini returned ${response.status}: ${body.slice(0, 240)}`);
  }
  const data = JSON.parse(body) as {
    output_text?: string;
    steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
  };
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  const content = (data.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === 'text' || typeof part.text === 'string')
    .map((part) => part.text ?? '')
    .join('');
  if (!content.trim()) throw new Error('Gemini returned an empty reply.');
  return content;
}

async function callMarin(
  env: AranaEnv,
  prompt: string,
  fetchImpl: FetchLike,
): Promise<string> {
  const base = (env.MARIN_BASE_URL?.trim() || DEFAULT_MARIN_BASE_URL).replace(/\/+$/, '');
  const endpoint = base.endsWith('/v1') ? `${base}/messages` : `${base}/v1/messages`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.MARIN_API_KEY ?? '',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.MARIN_MODEL?.trim() || DEFAULT_MARIN_MODEL,
      max_tokens: 8192,
      temperature: 0.2,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Marin returned ${response.status}: ${body.slice(0, 240)}`);
  }
  const data = JSON.parse(body) as {
    content?: { type?: string; text?: string }[];
  };
  const content = (data.content ?? [])
    .filter((part) => part.type === 'text' || typeof part.text === 'string')
    .map((part) => part.text ?? '')
    .join('');
  if (!content.trim()) throw new Error('Marin returned an empty reply.');
  return content;
}

async function callModel(
  provider: Provider,
  env: AranaEnv,
  prompt: string,
  useSearch: boolean,
  fetchImpl: FetchLike,
): Promise<string> {
  if (!providerHasKey(provider, env)) {
    const keyName = provider === 'xai' ? 'XAI_API_KEY' : provider === 'gemini' ? 'GEMINI_API_KEY' : 'MARIN_API_KEY';
    throw new Error(`Missing ${keyName}. Add it to packages/web/.env.local and restart npm run dev.`);
  }
  if (provider === 'xai') return callXai(env, prompt, useSearch, fetchImpl);
  if (provider === 'gemini') return callGemini(env, prompt, useSearch, fetchImpl);
  return callMarin(env, prompt, fetchImpl);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildFindPrompt(query: string, now: Date): string {
  return `You are Araña, a careful research assistant for Arachni, a signpost for fully funded master's opportunities open to Nigerian and other developing-country applicants. Today is ${isoDate(now)}.

User request: "${query}"

Search the live web for up to ${MAX_ITEMS} real scholarship or master's programme opportunities that match the request. Prefer official university, funder or government pages. Only include an opportunity if you have a real source URL.

Return ONLY a JSON object (no markdown fences, no prose) of this exact shape:
{
  "items": [
    {
      "name": "programme or scholarship name",
      "university": "university or funder",
      "country": "country",
      "field": "field(s) of study",
      "funding": "what is covered, only as stated on the source, else 'not stated on source'",
      "deadline": { "text": "deadline as stated or 'not stated on source'", "confidence": "confirmed | reported | unknown" },
      "fee": "application fee as stated or 'not stated on source'",
      "officialUrl": "https://...",
      "evidence": [ { "url": "https://...", "quote": "short verbatim snippet from that page/search result supporting the details" } ],
      "matchReason": "one sentence on why it matches the request"
    }
  ],
  "notes": ["optional caveats for the user"]
}

Rules:
- Never invent a deadline, fee, funding amount or eligibility rule. If the source does not state it, say "not stated on source".
- "confirmed" only when the official page itself clearly states the deadline; "reported" for third-party mentions; otherwise "unknown".
- Keep quotes short (under 40 words) and do not paraphrase them.
- If fewer than ${MAX_ITEMS} good matches exist, return fewer; if none, return an empty array.`;
}

function buildVerifyPrompt(input: {
  url?: string;
  extractor: string;
  retrievedAt: string;
  text: string;
  now: Date;
}): string {
  const sourceNote = input.url ? `Source URL: ${input.url}\n` : 'Source: user-pasted text\n';
  return `You are Araña, a careful research assistant for Arachni. Today is ${isoDate(input.now)}.

Below is text fetched from a scholarship/opportunity page (or pasted by the user). Extract ONLY what this text actually states. Do not use outside knowledge or the model's memory. If a detail is missing from the text, say "not stated on source".

${sourceNote}Extractor: ${input.extractor}
Retrieved: ${input.retrievedAt}

--- SOURCE TEXT START ---
${input.text.slice(0, MAX_SOURCE_CHARS)}
--- SOURCE TEXT END ---

Return ONLY a JSON object (no markdown fences, no prose) of this exact shape:
{
  "verdict": "read | partial",
  "details": {
    "name": "programme or scholarship name or null",
    "university": "university or funder or null",
    "country": "country or null",
    "field": "field(s) of study or null",
    "funding": "what is covered as stated, or 'not stated on source'",
    "deadline": { "text": "deadline as stated, or 'not stated on source'", "confidence": "confirmed | reported | unknown" },
    "fee": "application fee as stated, or 'not stated on source'",
    "officialUrl": "the source URL if provided, otherwise any official link stated in the text"
  },
  "evidence": [ { "quote": "short verbatim snippet copied from the source text above", "page": 1 } ],
  "notes": ["caveats, missing details, or contradictions; mention if the text looks truncated or unrelated"]
}

Rules:
- "read" when the text clearly covers the opportunity and its key details; "partial" when it is thin or missing important details.
- Every quote must appear in the source text above. Omit "page" unless the extractor is PDF.
- Deadline confidence: "confirmed" only if this appears to be the official source stating it directly; "reported" for a third-party page; otherwise "unknown".
- Do not claim the opportunity is open or legitimate beyond what the text says.`;
}

function normalizeEvidence(raw: unknown, fallbackUrl: string | undefined, defaults: {
  retrievedAt: string;
  extractor?: string;
}): AranaEvidence[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: AranaEvidence[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const url = cleanString(obj.url, 500) ?? fallbackUrl;
    const quote = cleanString(obj.quote, 600);
    if (!url && !quote) continue;
    const page = typeof obj.page === 'number' && Number.isFinite(obj.page) ? Math.trunc(obj.page) : undefined;
    out.push({
      url: url ?? '',
      ...(quote ? { quote } : {}),
      retrievedAt: cleanString(obj.retrievedAt, 40) ?? defaults.retrievedAt,
      ...(defaults.extractor ? { extractor: defaults.extractor } : {}),
      ...(page ? { page } : {}),
    });
  }
  return out;
}

function normalizeFindResponse(raw: Record<string, unknown>, query: string, now: Date, engine: AranaEngineInfo): AranaFindResponse {
  const searchedAt = now.toISOString();
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: AranaFind[] = [];
  for (const entry of rawItems.slice(0, MAX_ITEMS)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = cleanString(obj.name, 240);
    const officialUrl = cleanString(obj.officialUrl, 500);
    if (!name || !officialUrl || !/^https?:\/\//i.test(officialUrl)) continue;
    const evidence = normalizeEvidence(obj.evidence, officialUrl, { retrievedAt: searchedAt });
    if (!evidence.length) evidence.push({ url: officialUrl, retrievedAt: searchedAt });
    items.push({
      id: `arana-${now.getTime().toString(36)}-${items.length + 1}`,
      name,
      ...(cleanString(obj.university, 200) ? { university: cleanString(obj.university, 200) } : {}),
      ...(cleanString(obj.country, 120) ? { country: cleanString(obj.country, 120) } : {}),
      ...(cleanString(obj.field, 240) ? { field: cleanString(obj.field, 240) } : {}),
      ...(cleanString(obj.funding, 500) ? { funding: cleanString(obj.funding, 500) } : {}),
      ...(cleanDeadline(obj.deadline) ? { deadline: cleanDeadline(obj.deadline) } : {}),
      ...(cleanString(obj.fee, 300) ? { fee: cleanString(obj.fee, 300) } : {}),
      officialUrl,
      evidence,
      ...(cleanString(obj.matchReason, 400) ? { matchReason: cleanString(obj.matchReason, 400) } : {}),
      verifiedByArachni: false,
    });
  }
  const notes = (Array.isArray(raw.notes) ? raw.notes : [])
    .map((n) => cleanString(n, 500))
    .filter((n): n is string => !!n);
  if (engine.provider === 'marin') {
    notes.push('No live-search key (xAI or Gemini) was configured; results rely on the model’s memory and may be stale.');
  }
  return {
    mode: 'find',
    query,
    items,
    notes,
    engine,
    searchedAt,
    disclaimer: ARANA_DISCLAIMER,
  };
}

interface SourceFetch {
  ok: boolean;
  text: string;
  extractor: string;
  finalUrl?: string;
  retrievedAt: string;
  notes: string[];
}

async function extractPdf(bytes: Uint8Array): Promise<string> {
  const result = await extractText(bytes, { mergePages: true });
  return result.text;
}

function looksLikePdf(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

async function fetchSource(url: string, fetchImpl: FetchLike, now: Date): Promise<SourceFetch> {
  const retrievedAt = now.toISOString();
  const notes: string[] = [];
  let fallbackText = '';
  let fallbackExtractor = 'fetch';
  let directStatus: number | undefined;

  try {
    const response = await fetchImpl(url, {
      redirect: 'follow',
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; ArachniArana/0.1; +https://github.com/Kingston-smj/Arachni)',
        accept: 'text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.8',
        'accept-language': 'en-GB,en;q=0.9',
      },
      signal: AbortSignal.timeout(20_000),
    });
    directStatus = response.status;
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!response.ok) {
      notes.push(`Direct fetch returned HTTP ${response.status}.`);
    }
    if (looksLikePdf(bytes) || contentType.includes('pdf')) {
      fallbackExtractor = 'pdf';
      if (bytes.byteLength > MAX_PDF_BYTES) {
        notes.push('PDF is too large to extract in the demo.');
      } else {
        try {
          const text = (await extractPdf(bytes)).trim();
          if (text.length >= 80) {
            return {
              ok: true,
              text,
              extractor: 'pdf',
              finalUrl: response.url || url,
              retrievedAt,
              notes,
            };
          }
          notes.push('The PDF had little extractable text (it may be scanned).');
        } catch {
          notes.push('The PDF could not be parsed.');
        }
      }
    } else {
      const html = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const text = contentType.includes('html') || /<[a-z][\s\S]*>/i.test(html) ? htmlToText(html) : html.trim();
      fallbackText = text;
      if (text.length >= 120 && response.ok) {
        return {
          ok: true,
          text,
          extractor: 'fetch',
          finalUrl: response.url || url,
          retrievedAt,
          notes,
        };
      }
      if (response.ok) notes.push('Direct HTML had little readable text (the page may rely on JavaScript).');
    }
  } catch (err) {
    notes.push(`Direct fetch failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (directStatus === 404 || directStatus === 410) {
    notes.push('The source returned 404/410 (page missing or moved).');
    return {
      ok: false,
      text: '',
      extractor: 'fetch',
      finalUrl: url,
      retrievedAt,
      notes,
    };
  }

  // Fallback for JS-rendered or blocked pages: a reader proxy that renders pages to text.
  try {
    const response = await fetchImpl(`https://r.jina.ai/${url}`, {
      headers: { accept: 'text/plain' },
      signal: AbortSignal.timeout(30_000),
    });
    const text = (await response.text()).trim();
    if (response.ok && text.length >= 120 && !/^Title:.*\n?$/i.test(text)) {
      return {
        ok: true,
        text,
        extractor: 'reader',
        finalUrl: url,
        retrievedAt,
        notes: [...notes, 'Direct read was thin; text came from a public reader fallback (r.jina.ai).'],
      };
    }
    notes.push('Reader fallback returned little readable text.');
  } catch {
    notes.push('Reader fallback failed.');
  }

  if (fallbackText.trim().length > 0) {
    return {
      ok: false,
      text: fallbackText,
      extractor: fallbackExtractor,
      finalUrl: url,
      retrievedAt,
      notes,
    };
  }
  return { ok: false, text: '', extractor: fallbackExtractor, finalUrl: url, retrievedAt, notes };
}

function normalizeVerifyDetails(raw: unknown, fallbackUrl: string | undefined): AranaVerifyDetails {
  if (!raw || typeof raw !== 'object') return fallbackUrl ? { officialUrl: fallbackUrl } : {};
  const obj = raw as Record<string, unknown>;
  return {
    ...(cleanString(obj.name, 240) ? { name: cleanString(obj.name, 240) } : {}),
    ...(cleanString(obj.university, 200) ? { university: cleanString(obj.university, 200) } : {}),
    ...(cleanString(obj.country, 120) ? { country: cleanString(obj.country, 120) } : {}),
    ...(cleanString(obj.field, 240) ? { field: cleanString(obj.field, 240) } : {}),
    ...(cleanString(obj.funding, 500) ? { funding: cleanString(obj.funding, 500) } : {}),
    ...(cleanDeadline(obj.deadline) ? { deadline: cleanDeadline(obj.deadline) } : {}),
    ...(cleanString(obj.fee, 300) ? { fee: cleanString(obj.fee, 300) } : {}),
    ...(cleanString(obj.officialUrl, 500) ? { officialUrl: cleanString(obj.officialUrl, 500) } : fallbackUrl ? { officialUrl: fallbackUrl } : {}),
  };
}

async function handleFind(query: string, env: AranaEnv, fetchImpl: FetchLike, now: Date): Promise<AranaFindResponse> {
  const provider = pickProvider('find', env);
  if (!provider) {
    throw new Error(
      'No model key configured. Add XAI_API_KEY, GEMINI_API_KEY or MARIN_API_KEY to packages/web/.env.local (see .env.example) and restart the dev server.',
    );
  }
  const liveSearch = provider !== 'marin';
  const engine = engineFor(provider, env, liveSearch);
  const content = await callModel(provider, env, buildFindPrompt(query, now), liveSearch, fetchImpl);
  const raw = parseModelJson(content);
  return normalizeFindResponse(raw, query, now, engine);
}

async function handleVerify(
  url: string | undefined,
  pastedText: string | undefined,
  env: AranaEnv,
  fetchImpl: FetchLike,
  now: Date,
): Promise<AranaVerifyResponse> {
  const checkedAt = now.toISOString();
  let sourceText = pastedText?.trim() ?? '';
  let extractor = 'user-text';
  let evidenceUrl = url;
  let notes: string[] = [];

  if (!sourceText) {
    if (!url) throw new Error('Provide a URL or paste the page text to verify.');
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('That does not look like a valid URL.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only http(s) URLs can be verified.');
    }
    const source = await fetchSource(url, fetchImpl, now);
    sourceText = source.text;
    extractor = source.extractor;
    evidenceUrl = source.finalUrl ?? url;
    notes = source.notes;
    if (!source.ok || sourceText.trim().length < 80) {
      return {
        mode: 'verify',
        verdict: 'unreadable',
        details: evidenceUrl ? { officialUrl: evidenceUrl } : {},
        evidence: [{ url: evidenceUrl ?? '', retrievedAt: checkedAt, extractor }],
        notes: [...notes, 'Paste the page text instead and Araña will extract the details from that.'],
        engine: null,
        checkedAt,
        disclaimer: ARANA_DISCLAIMER,
      };
    }
  }

  const provider = pickProvider('verify', env);
  if (!provider) {
    throw new Error(
      'No model key configured. Add MARIN_API_KEY, GEMINI_API_KEY or XAI_API_KEY to packages/web/.env.local (see .env.example) and restart the dev server.',
    );
  }
  const engine = engineFor(provider, env, false);
  const content = await callModel(
    provider,
    env,
    buildVerifyPrompt({ url: url, extractor, retrievedAt: checkedAt, text: sourceText, now }),
    false,
    fetchImpl,
  );
  const raw = parseModelJson(content);
  const verdict: AranaVerifyResponse['verdict'] = raw.verdict === 'read' ? 'read' : 'partial';
  const evidence = normalizeEvidence(raw.evidence, evidenceUrl, { retrievedAt: checkedAt, extractor });
  if (!evidence.length && evidenceUrl) {
    evidence.push({ url: evidenceUrl, retrievedAt: checkedAt, extractor });
  }
  const modelNotes = (Array.isArray(raw.notes) ? raw.notes : [])
    .map((n) => cleanString(n, 500))
    .filter((n): n is string => !!n);
  return {
    mode: 'verify',
    verdict,
    details: normalizeVerifyDetails(raw.details, evidenceUrl),
    evidence,
    notes: [...notes, ...modelNotes],
    engine,
    checkedAt,
    disclaimer: ARANA_DISCLAIMER,
  };
}

export async function handleAranaRequest(
  body: AranaRequestBody,
  env: AranaEnv,
  fetchImpl: FetchLike = fetch,
  now: Date = new Date(),
): Promise<AranaResponse> {
  const mode = cleanString(body.mode, 20)?.toLowerCase();
  if (mode === 'find') {
    const query = cleanString(body.query, 1000);
    if (!query) throw new Error('Type what you are looking for first.');
    return handleFind(query, env, fetchImpl, now);
  }
  if (mode === 'verify') {
    const url = cleanString(body.url, 1000);
    const text = cleanString(body.text, 60_000);
    if (!url && !text) throw new Error('Provide a URL or paste the page text to verify.');
    return handleVerify(url, text, env, fetchImpl, now);
  }
  throw new Error('Unknown Araña mode. Use "find" or "verify".');
}
