import {
  COUNTRY_CODES,
  COUNTRIES,
  NEEDS_MANUAL_ATTENTION,
  ROUTES,
  countryLabel,
  daysUntil,
  type CoverageKey,
  type FeeState,
  type Field,
  type FundingType,
  type FunderType,
  type ModeState,
  type Programme,
  type ProgrammeType,
  type Route,
  type RoundsState,
} from '@arachni/schema';

export type LengthBucket = 'short' | 'mid' | 'long';
export type AutoCheckFilter = '' | 'ok' | 'manual' | 'needs_manual';
export type SortKey = 'deadline' | 'name' | 'stipend' | 'gem';

export interface FilterState {
  q: string;
  countries: string[];
  fields: Field[];
  fundingTypes: FundingType[];
  tuitionCovered: boolean;
  coverage: CoverageKey[];
  stipendAny: boolean;
  stipendMinUsd: number | null;
  funderTypes: FunderType[];
  programmeTypes: ProgrammeType[];
  lengths: LengthBucket[];
  deadlineWithin: number | null;
  hideExpired: boolean;
  nigerianOnly: boolean;
  developingOnly: boolean;
  noGre: boolean;
  englishFlexible: boolean;
  noWorkExp: boolean;
  myAge: string;
  myGpa: string;
  language: '' | 'english' | 'other' | 'both' | 'unknown';
  routes: Route[];
  fee: '' | FeeState;
  modes: ModeState[];
  rounds: RoundsState[];
  professorHelps: boolean;
  hiddenGemOnly: boolean;
  includeWatchlist: boolean;
  autoCheck: AutoCheckFilter;
}

export const DEFAULT_FILTERS: FilterState = {
  q: '',
  countries: [],
  fields: [],
  fundingTypes: [],
  tuitionCovered: false,
  coverage: [],
  stipendAny: false,
  stipendMinUsd: null,
  funderTypes: [],
  programmeTypes: [],
  lengths: [],
  deadlineWithin: null,
  hideExpired: false,
  nigerianOnly: false,
  developingOnly: false,
  noGre: false,
  englishFlexible: false,
  noWorkExp: false,
  myAge: '',
  myGpa: '',
  language: '',
  routes: [],
  fee: '',
  modes: [],
  rounds: [],
  professorHelps: false,
  hiddenGemOnly: false,
  includeWatchlist: true,
  autoCheck: '',
};

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'deadline', label: 'Sort: deadline (soonest first)' },
  { value: 'gem', label: 'Sort: hidden gems first' },
  { value: 'stipend', label: 'Sort: stipend (highest first)' },
  { value: 'name', label: 'Sort: programme name (A–Z)' },
];

export const LENGTH_LABELS: Record<LengthBucket, string> = {
  short: 'Up to 12 months',
  mid: '13–24 months',
  long: 'More than 24 months',
};

export const DEADLINE_WINDOW_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Any time' },
  { value: 30, label: 'Closing in ≤ 30 days' },
  { value: 60, label: 'Closing in ≤ 60 days' },
  { value: 90, label: 'Closing in ≤ 90 days' },
];

export const STIPEND_MIN_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Any stipend amount' },
  { value: 500, label: '≥ USD 500 / month (approx.)' },
  { value: 1000, label: '≥ USD 1,000 / month (approx.)' },
  { value: 1500, label: '≥ USD 1,500 / month (approx.)' },
];

export function toggleInList<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function lengthBucket(months: number | null): LengthBucket | null {
  if (months === null) return null;
  return months <= 12 ? 'short' : months <= 24 ? 'mid' : 'long';
}

/** Number of filter dimensions that differ from the defaults (search box excluded). */
export function activeFilterCount(f: FilterState): number {
  const flags: boolean[] = [
    f.countries.length > 0,
    f.fields.length > 0,
    f.fundingTypes.length > 0,
    f.tuitionCovered,
    f.coverage.length > 0,
    f.stipendAny,
    f.stipendMinUsd !== null,
    f.funderTypes.length > 0,
    f.programmeTypes.length > 0,
    f.lengths.length > 0,
    f.deadlineWithin !== null,
    f.hideExpired,
    f.nigerianOnly,
    f.developingOnly,
    f.noGre,
    f.englishFlexible,
    f.noWorkExp,
    f.myAge.trim() !== '',
    f.myGpa.trim() !== '',
    f.language !== '',
    f.routes.length > 0,
    f.fee !== '',
    f.modes.length > 0,
    f.rounds.length > 0,
    f.professorHelps,
    f.hiddenGemOnly,
    !f.includeWatchlist,
    f.autoCheck !== '',
  ];
  return flags.filter(Boolean).length;
}

/* --------------------------------- search --------------------------------- */

const haystacks = new Map<string, string>();

function haystack(p: Programme): string {
  const cached = haystacks.get(p.id);
  if (cached) return cached;
  const text = [
    p.name,
    p.host,
    p.funder,
    countryLabel(p.countries),
    p.countries.join(' '),
    p.fields.join(' '),
    p.funding.summary,
    p.funding.note,
    p.deadline.label,
    p.deadline.note,
    p.eligibility.notes,
    p.mechanics.routeNote,
    p.mechanics.note,
    p.mechanics.intake,
    p.professor.note,
    p.professor.labs.map((l) => l.name).join(' '),
    p.notes,
    p.tags.join(' '),
  ]
    .join(' \u2022 ')
    .toLowerCase();
  haystacks.set(p.id, text);
  return text;
}

export function matchesQuery(p: Programme, query: string): boolean {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const text = haystack(p);
  return tokens.every((t) => text.includes(t));
}

/* -------------------------------- filtering ------------------------------- */

export function matchesFilters(p: Programme, f: FilterState, now: Date): boolean {
  if (!f.includeWatchlist && p.status === 'watchlist') return false;
  if (f.hiddenGemOnly && !p.hiddenGem) return false;
  if (!matchesQuery(p, f.q)) return false;

  if (f.countries.length && !p.countries.some((c) => f.countries.includes(c))) return false;
  // Scheme-wide records ("any field") match every field selection.
  if (f.fields.length && !(p.fields.includes('any') || p.fields.some((x) => f.fields.includes(x)))) return false;

  if (f.fundingTypes.length && !f.fundingTypes.includes(p.funding.type)) return false;
  if (f.tuitionCovered && p.funding.coverage.tuition !== 'full' && p.funding.coverage.tuition !== 'partial') return false;
  for (const key of f.coverage) {
    const state = p.funding.coverage[key];
    if (state !== 'yes' && state !== 'partial') return false;
  }
  const stipend = p.funding.stipend;
  if (f.stipendAny && stipend.amount === null && stipend.note.trim() === '') return false;
  if (f.stipendMinUsd !== null) {
    if (stipend.usdMonthlyApprox === null || stipend.usdMonthlyApprox < f.stipendMinUsd) return false;
  }

  if (f.funderTypes.length && !f.funderTypes.includes(p.funderType)) return false;
  if (f.programmeTypes.length && !f.programmeTypes.includes(p.programmeType)) return false;
  if (f.lengths.length) {
    const bucket = lengthBucket(p.durationMonths);
    if (bucket === null || !f.lengths.includes(bucket)) return false;
  }

  const closes = p.deadline.closes;
  const days = closes ? daysUntil(closes, now) : null;
  if (f.hideExpired && days !== null && days < 0) return false;
  if (f.deadlineWithin !== null) {
    if (days === null || days < 0 || days > f.deadlineWithin) return false;
  }

  const el = p.eligibility;
  if (f.nigerianOnly && el.nigerian !== 'yes') return false;
  if (f.developingOnly && el.developingOnly !== 'yes') return false;
  if (f.noGre && el.gre !== 'not_required' && el.gre !== 'optional') return false;
  if (f.englishFlexible && el.englishTest !== 'waiver_possible' && el.englishTest !== 'not_required') return false;
  if (f.noWorkExp && el.workExperience !== 'not_required' && el.workExperience !== 'preferred') return false;

  const age = Number.parseInt(f.myAge, 10);
  if (Number.isFinite(age) && age > 0 && el.ageCapYears !== null && age >= el.ageCapYears) return false;
  const gpa = Number.parseFloat(f.myGpa);
  if (Number.isFinite(gpa) && gpa > 0 && el.minGpa) {
    const minOn4 = (el.minGpa.value / el.minGpa.scale) * 4;
    if (minOn4 > gpa + 1e-9) return false;
  }
  if (f.language) {
    if (f.language === 'english' && el.language !== 'english' && el.language !== 'both') return false;
    if (f.language === 'other' && el.language !== 'other' && el.language !== 'both') return false;
    if (f.language === 'both' && el.language !== 'both') return false;
    if (f.language === 'unknown' && el.language !== 'unknown') return false;
  }

  const me = p.mechanics;
  if (f.routes.length && !f.routes.includes(me.route)) return false;
  if (f.fee && me.applicationFee.state !== f.fee) return false;
  if (f.modes.length && !f.modes.includes(me.mode)) return false;
  if (f.rounds.length && !f.rounds.includes(me.rounds)) return false;
  if (f.professorHelps && p.professor.useful !== 'high' && p.professor.useful !== 'medium') return false;

  if (f.autoCheck === 'needs_manual' && !NEEDS_MANUAL_ATTENTION.includes(p.verification.autoCheckStatus)) return false;
  if ((f.autoCheck === 'ok' || f.autoCheck === 'manual') && p.verification.autoCheckStatus !== f.autoCheck) return false;

  return true;
}

export function filterProgrammes(programmes: Programme[], f: FilterState, now: Date): Programme[] {
  return programmes.filter((p) => matchesFilters(p, f, now));
}

/* ---------------------------------- sort ---------------------------------- */

function deadlineRank(p: Programme, now: Date): number {
  if (!p.deadline.closes) return Number.POSITIVE_INFINITY;
  const d = daysUntil(p.deadline.closes, now);
  // Upcoming first (soonest deadline at the top), then expired (most recently expired first),
  // then undated/rolling programmes (Infinity).
  return d >= 0 ? d : 1_000_000 - d;
}

export function sortProgrammes(list: Programme[], sort: SortKey, now: Date): Programme[] {
  const copy = [...list];
  switch (sort) {
    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case 'stipend':
      return copy.sort((a, b) => {
        const av = a.funding.stipend.usdMonthlyApprox ?? -1;
        const bv = b.funding.stipend.usdMonthlyApprox ?? -1;
        return bv - av || deadlineRank(a, now) - deadlineRank(b, now);
      });
    case 'gem':
      return copy.sort((a, b) => {
        if (a.hiddenGem !== b.hiddenGem) return a.hiddenGem ? -1 : 1;
        return deadlineRank(a, now) - deadlineRank(b, now);
      });
    case 'deadline':
    default:
      return copy.sort((a, b) => deadlineRank(a, now) - deadlineRank(b, now) || a.name.localeCompare(b.name));
  }
}

/* ------------------------------ query summary ----------------------------- */

export interface QuerySummary {
  total: number;
  shown: number;
  routes: { route: Route; count: number }[];
  fees: { state: FeeState; count: number }[];
  nearestDeadline: { id: string; name: string; date: string; days: number } | null;
}

/**
 * The "response to a query": result count, route mix, application-fee mix and
 * the nearest deadline. Route and fee are always reported, even when zero.
 */
export function summariseQuery(results: Programme[], total: number, now: Date): QuerySummary {
  const routeCounts = new Map<Route, number>(ROUTES.map((r) => [r, 0]));
  const feeCounts = new Map<FeeState, number>([
    ['free', 0],
    ['paid', 0],
    ['varies', 0],
    ['unknown', 0],
  ]);
  let nearest: QuerySummary['nearestDeadline'] = null;

  for (const p of results) {
    routeCounts.set(p.mechanics.route, (routeCounts.get(p.mechanics.route) ?? 0) + 1);
    feeCounts.set(p.mechanics.applicationFee.state, (feeCounts.get(p.mechanics.applicationFee.state) ?? 0) + 1);
    if (p.deadline.closes) {
      const d = daysUntil(p.deadline.closes, now);
      if (d >= 0 && (!nearest || d < nearest.days)) {
        nearest = { id: p.id, name: p.name, date: p.deadline.closes, days: d };
      }
    }
  }

  return {
    total,
    shown: results.length,
    routes: ROUTES.map((route) => ({ route, count: routeCounts.get(route) ?? 0 })),
    fees: (['free', 'paid', 'varies', 'unknown'] as FeeState[]).map((state) => ({ state, count: feeCounts.get(state) ?? 0 })),
    nearestDeadline: nearest,
  };
}

/* --------------------------------- labels --------------------------------- */

/** Short human label describing the active search, used for saved-export sheet names. */
export function describeSearch(f: FilterState, count: number): string {
  const parts: string[] = [];
  const q = f.q.trim();
  if (q) parts.push(`“${q}”`);
  if (f.fields.length) parts.push(f.fields.map((x) => (x === 'ai' ? 'AI' : x[0]!.toUpperCase() + x.slice(1))).join('/'));
  if (f.countries.length) parts.push(f.countries.map((c) => COUNTRIES[c as (typeof COUNTRY_CODES)[number]] ?? c).join('/'));
  if (f.fundingTypes.length) parts.push(f.fundingTypes.map((t) => t.replace('_', ' ')).join('/'));
  if (f.routes.length === 1) parts.push(f.routes[0]!.replace('_', ' '));
  else if (f.routes.length > 1) parts.push(`${f.routes.length} routes`);
  if (f.fee) parts.push(`${f.fee} fee`);
  if (f.deadlineWithin !== null) parts.push(`≤${f.deadlineWithin}d`);
  if (f.hiddenGemOnly) parts.push('hidden gems');
  if (f.stipendMinUsd !== null) parts.push(`stipend ≥ $${f.stipendMinUsd}`);
  if (f.professorHelps) parts.push('professor helps');
  if (!parts.length) parts.push('All programmes');
  return `${parts.join(' · ').slice(0, 48)} (${count})`;
}

/* -------------------------------- facet counts ---------------------------- */

export function countBy<T extends string>(
  programmes: Programme[],
  values: readonly T[],
  pick: (p: Programme) => T[],
): Record<T, number> {
  const counts = Object.fromEntries(values.map((v) => [v, 0])) as Record<T, number>;
  for (const p of programmes) {
    for (const v of new Set(pick(p))) counts[v] = (counts[v] ?? 0) + 1;
  }
  return counts;
}
