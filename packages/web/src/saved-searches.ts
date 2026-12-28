import { DEFAULT_FILTERS, describeSearch, type FilterState } from './filters';

export interface SavedSearch {
  id: string;
  name: string;
  createdAt: string;
  filters: FilterState;
  /** Number of results when saved (a hint only — exports recompute from the current dataset). */
  count: number;
}

const STORAGE_KEY = 'arachni.saved-searches.v1';
const MAX_SAVED = 40;

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
}

/** Merge a stored/unknown object onto the current default filters, keeping only known keys of the right shape. */
export function sanitizeFilters(raw: unknown): FilterState {
  const out: FilterState = { ...DEFAULT_FILTERS };
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_FILTERS) as (keyof FilterState)[]) {
    const fallback = DEFAULT_FILTERS[key];
    const value = obj[key];
    if (value === undefined) continue;
    if (Array.isArray(fallback)) {
      if (Array.isArray(value)) {
        (out as unknown as Record<string, unknown>)[key] = value.filter((v) => typeof v === 'string');
      }
    } else if (typeof value === typeof fallback) {
      (out as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return out;
}

export function loadSavedSearches(): SavedSearch[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : newId(),
        name: typeof item.name === 'string' ? item.name : 'Saved search',
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        filters: sanitizeFilters(item.filters),
        count: typeof item.count === 'number' ? item.count : 0,
      }));
  } catch {
    return [];
  }
}

export function persistSavedSearches(list: SavedSearch[]): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
  } catch {
    /* storage full or blocked — saving is best-effort */
  }
}

function newId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function makeSavedSearch(filters: FilterState, count: number, name?: string): SavedSearch {
  const trimmed = name?.trim();
  const generated = describeSearch(filters, count);
  return {
    id: newId(),
    name: trimmed || generated,
    createdAt: new Date().toISOString(),
    filters: { ...filters },
    count,
  };
}

/** Add (or replace a same-named search) and return the new list. */
export function addSavedSearch(list: SavedSearch[], search: SavedSearch): SavedSearch[] {
  const withoutDuplicate = list.filter((s) => s.name.toLowerCase() !== search.name.toLowerCase());
  return [search, ...withoutDuplicate].slice(0, MAX_SAVED);
}
