import type {
  AranaConfigInfo,
  AranaFind,
  AranaResponse,
} from './arana-types';

export interface AranaTurn {
  id: string;
  mode: 'find' | 'verify';
  prompt: string;
  at: string;
  result?: AranaResponse;
  error?: string;
}

const TURNS_KEY = 'arachni.arana.turns.v1';
const SAVED_KEY = 'arachni.arana.saved.v1';

function readJsonArray(key: string): unknown[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked — best effort */
  }
}

export function newTurnId(): string {
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadTurns(): AranaTurn[] {
  return readJsonArray(TURNS_KEY)
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item): AranaTurn => {
      const mode: AranaTurn['mode'] = item.mode === 'verify' ? 'verify' : 'find';
      return {
        id: typeof item.id === 'string' ? item.id : newTurnId(),
        mode,
        prompt: typeof item.prompt === 'string' ? item.prompt : '',
        at: typeof item.at === 'string' ? item.at : new Date().toISOString(),
        ...(item.result && typeof item.result === 'object' ? { result: item.result as AranaResponse } : {}),
        ...(typeof item.error === 'string' ? { error: item.error } : {}),
      };
    })
    .filter((turn) => !!turn.result || !!turn.error);
}

export function persistTurns(turns: AranaTurn[]): void {
  writeJson(TURNS_KEY, turns.slice(-30));
}

export function loadSavedFinds(): AranaFind[] {
  return readJsonArray(SAVED_KEY).filter(
    (item): item is AranaFind =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as AranaFind).name === 'string' &&
      typeof (item as AranaFind).officialUrl === 'string',
  );
}

export function persistSavedFinds(finds: AranaFind[]): void {
  writeJson(SAVED_KEY, finds.slice(0, 100));
}

export function toggleSavedFind(list: AranaFind[], find: AranaFind): AranaFind[] {
  const exists = list.some((item) => item.officialUrl === find.officialUrl);
  const next = exists
    ? list.filter((item) => item.officialUrl !== find.officialUrl)
    : [{ ...find, verifiedByArachni: false as const }, ...list];
  persistSavedFinds(next);
  return next;
}

export async function fetchAranaStatus(): Promise<AranaConfigInfo> {
  const res = await fetch('./api/arana/status');
  if (!res.ok) throw new Error(`Could not reach Araña (HTTP ${res.status}).`);
  return (await res.json()) as AranaConfigInfo;
}

export type AranaRequest =
  | { mode: 'find'; query: string }
  | { mode: 'verify'; url?: string; text?: string };

export async function askArana(payload: AranaRequest): Promise<AranaResponse> {
  const res = await fetch('./api/arana', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => null)) as { error?: string } | AranaResponse | null;
  if (!res.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Araña request failed (HTTP ${res.status}).`;
    throw new Error(message);
  }
  return body as AranaResponse;
}
