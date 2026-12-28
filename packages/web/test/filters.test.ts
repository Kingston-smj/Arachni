import { describe, expect, it } from 'vitest';
import { DatasetSchema, NEEDS_MANUAL_ATTENTION, ROUTES, type Dataset, type Programme } from '@arachni/schema';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_FILTERS,
  activeFilterCount,
  describeSearch,
  filterProgrammes,
  matchesFilters,
  sortProgrammes,
  summariseQuery,
  toggleInList,
  type FilterState,
} from '../src/filters';
import { addSavedSearch, makeSavedSearch, sanitizeFilters } from '../src/saved-searches';

const raw: unknown = JSON.parse(readFileSync(new URL('../../../data/scholarships.json', import.meta.url), 'utf8'));
const dataset: Dataset = DatasetSchema.parse(raw);
const NOW = new Date('2026-12-28T12:00:00Z');

function byId(id: string): Programme {
  const p = dataset.programmes.find((x) => x.id === id);
  if (!p) throw new Error(`missing programme ${id}`);
  return p;
}

function f(overrides: Partial<FilterState> = {}): FilterState {
  return { ...DEFAULT_FILTERS, ...overrides };
}

describe('matchesFilters', () => {
  it('returns everything (watchlist included) with default filters', () => {
    expect(filterProgrammes(dataset.programmes, f(), NOW)).toHaveLength(33);
  });

  it('treats scheme-wide (“any field”) programmes as matching a field choice', () => {
    const chevening = byId('chevening');
    expect(chevening.fields).toEqual(['any']);
    expect(matchesFilters(chevening, f({ fields: ['robotics'], includeWatchlist: true }), NOW)).toBe(true);
    // Purely robotics programmes still match robotics.
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ fields: ['robotics'] }), NOW)).toBe(true);
    // …and not business, unless they list it.
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ fields: ['business'] }), NOW)).toBe(false);
  });

  it('filters by country across multi-country records', () => {
    const jemaro = byId('jemaro');
    expect(matchesFilters(jemaro, f({ countries: ['PL'] }), NOW)).toBe(true);
    expect(matchesFilters(jemaro, f({ countries: ['DE'] }), NOW)).toBe(false);
  });

  it('requires coverage and tuition when asked, treating partial as covered', () => {
    const kaust = byId('kaust-fellowship');
    expect(kaust.funding.coverage.tuition).toBe('full');
    expect(matchesFilters(kaust, f({ tuitionCovered: true, coverage: ['housing'] }), NOW)).toBe(true);
    // A tuition-waiver-only record has unknown housing and must drop out.
    expect(matchesFilters(byId('khalifa-msc'), f({ coverage: ['housing'] }), NOW)).toBe(false);
  });

  it('filters by stipend amount in approximate USD/month and excludes one-off amounts', () => {
    const kth = byId('kth-scholarship');
    expect(kth.funding.stipend.usdMonthlyApprox).toBeNull();
    expect(matchesFilters(kth, f({ stipendMinUsd: 500 }), NOW)).toBe(false);
    expect(matchesFilters(byId('pnst-kyutech'), f({ stipendMinUsd: 500 }), NOW)).toBe(true);
    // one-off EUR 10,000 has no monthly figure
    expect(byId('polimi-merit').funding.stipend.usdMonthlyApprox).toBeNull();
  });

  it('filters by deadline window and hides expired deadlines relative to now', () => {
    // PNST closes 2027-01-03 (6 days from NOW); SI closes 2027-02-24 (58 days).
    expect(matchesFilters(byId('pnst-kyutech'), f({ deadlineWithin: 30 }), NOW)).toBe(true);
    expect(matchesFilters(byId('si-scholarship'), f({ deadlineWithin: 30 }), NOW)).toBe(false);
    expect(matchesFilters(byId('si-scholarship'), f({ deadlineWithin: 60 }), NOW)).toBe(true);
    expect(matchesFilters(byId('polimi-merit'), f({ deadlineWithin: 90 }), NOW)).toBe(false);
    expect(matchesFilters(byId('khalifa-msc'), f({ deadlineWithin: 90 }), NOW)).toBe(false);
  });

  it('filters by route and application fee', () => {
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ routes: ['professor_dependent'] }), NOW)).toBe(true);
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ routes: ['central'] }), NOW)).toBe(false);
    expect(matchesFilters(byId('chevening'), f({ fee: 'free', includeWatchlist: true }), NOW)).toBe(true);
    expect(matchesFilters(byId('hk-mphil-pgs'), f({ fee: 'paid' }), NOW)).toBe(true);
    expect(matchesFilters(byId('hk-mphil-pgs'), f({ fee: 'free' }), NOW)).toBe(false);
  });

  it('filters by eligibility (Nigerian, no GRE, no work experience, age, GPA, language)', () => {
    expect(filterProgrammes(dataset.programmes, f({ nigerianOnly: true }), NOW)).toHaveLength(33);
    expect(matchesFilters(byId('bologna-action2'), f({ noGre: true }), NOW)).toBe(false);
    expect(matchesFilters(byId('chevening'), f({ noWorkExp: true, includeWatchlist: true }), NOW)).toBe(false);
    expect(matchesFilters(byId('si-scholarship'), f({ noWorkExp: true }), NOW)).toBe(false);
    expect(matchesFilters(byId('turkiye-burslari'), f({ myAge: '31' }), NOW)).toBe(false);
    expect(matchesFilters(byId('turkiye-burslari'), f({ myAge: '25' }), NOW)).toBe(true);
    expect(matchesFilters(byId('mbzuai'), f({ myGpa: '2.8' }), NOW)).toBe(false);
    expect(matchesFilters(byId('mbzuai'), f({ myGpa: '3.5' }), NOW)).toBe(true);
  });

  it('filters by professor leverage, hidden gems, watchlist and auto-check status', () => {
    expect(matchesFilters(byId('si-scholarship'), f({ professorHelps: true }), NOW)).toBe(false);
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ professorHelps: true }), NOW)).toBe(true);
    expect(matchesFilters(byId('padua-excellence'), f({ hiddenGemOnly: true }), NOW)).toBe(true);
    expect(matchesFilters(byId('kth-scholarship'), f({ hiddenGemOnly: true }), NOW)).toBe(false);
    expect(matchesFilters(byId('chevening'), f({ includeWatchlist: false }), NOW)).toBe(false);
    for (const p of dataset.programmes) {
      const match = matchesFilters(p, f({ autoCheck: 'needs_manual' }), NOW);
      expect(match).toBe(NEEDS_MANUAL_ATTENTION.includes(p.verification.autoCheckStatus));
    }
  });

  it('searches across names, hosts, notes and lab names (all tokens must match)', () => {
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ q: 'yoshida' }), NOW)).toBe(true);
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ q: 'yoshida robotics' }), NOW)).toBe(true);
    expect(matchesFilters(byId('tohoku-space-robotics'), f({ q: 'yoshida finance' }), NOW)).toBe(false);
    expect(filterProgrammes(dataset.programmes, f({ q: 'robotics' }), NOW).length).toBeGreaterThan(5);
  });
});

describe('sortProgrammes', () => {
  it('puts the soonest open deadline first, then undated, then expired', () => {
    const sorted = sortProgrammes(dataset.programmes, 'deadline', NOW);
    // Two programmes close 3 Jan 2027 (tie broken by name); undated ones come after dated ones.
    expect(sorted[0]!.deadline.closes).toBe('2027-01-03');
    expect(sorted[1]!.deadline.closes).toBe('2027-01-03');
    const dated = sorted.filter((p) => p.deadline.closes);
    const undatedIdx = sorted.findIndex((p) => !p.deadline.closes);
    expect(undatedIdx).toBe(dated.length);
    for (let i = 1; i < dated.length; i++) {
      expect(dated[i - 1]!.deadline.closes! <= dated[i]!.deadline.closes!).toBe(true);
    }
    // Once deadlines pass: expired (most recently expired first), then undated/rolling.
    const past = new Date('2027-06-01T00:00:00Z');
    const late = sortProgrammes(dataset.programmes, 'deadline', past);
    expect(late.at(-1)!.deadline.closes).toBeNull();
    const expired = late.filter((p) => p.deadline.closes);
    expect(late.slice(0, expired.length).every((p) => p.deadline.closes !== null)).toBe(true);
    expect(expired.length).toBeGreaterThan(0);
    for (let i = 1; i < expired.length; i++) {
      expect(expired[i]!.deadline.closes! <= expired[i - 1]!.deadline.closes!).toBe(true);
    }
  });

  it('sorts hidden gems first and stipends high to low', () => {
    const gems = sortProgrammes(dataset.programmes, 'gem', NOW);
    expect(gems[0]!.hiddenGem).toBe(true);
    const stipends = sortProgrammes(dataset.programmes, 'stipend', NOW);
    expect(stipends[0]!.funding.stipend.usdMonthlyApprox ?? -1).toBeGreaterThanOrEqual(
      stipends[1]!.funding.stipend.usdMonthlyApprox ?? -1,
    );
  });
});

describe('summariseQuery', () => {
  it('always reports every route and fee state, even when zero', () => {
    const results = filterProgrammes(dataset.programmes, f({ q: 'padua' }), NOW);
    const summary = summariseQuery(results, dataset.programmes.length, NOW);
    expect(summary.shown).toBe(1);
    expect(summary.routes.map((r) => r.route)).toEqual([...ROUTES]);
    expect(summary.routes.reduce((a, r) => a + r.count, 0)).toBe(1);
    expect(summary.fees.map((x) => x.state)).toEqual(['free', 'paid', 'varies', 'unknown']);
    expect(summary.fees.find((x) => x.state === 'free')!.count + summary.fees.find((x) => x.state === 'unknown')!.count).toBe(1);
  });

  it('reports the nearest open deadline and ignores expired or undated programmes', () => {
    const summary = summariseQuery(dataset.programmes, dataset.programmes.length, NOW);
    expect(summary.nearestDeadline).toMatchObject({ date: '2027-01-03', days: 6 });
    expect(['pnst-kyutech', 'kaust-fellowship']).toContain(dataset.programmes.find((p) => p.name === summary.nearestDeadline?.name)?.id);
    expect(summary.routes.find((r) => r.route === 'central')!.count).toBeGreaterThan(15);
  });

  it('describes an empty result honestly', () => {
    const summary = summariseQuery([], dataset.programmes.length, NOW);
    expect(summary.shown).toBe(0);
    expect(summary.nearestDeadline).toBeNull();
    expect(summary.routes.reduce((a, r) => a + r.count, 0)).toBe(0);
  });
});

describe('filter helpers', () => {
  it('counts active dimensions and describes the search for sheet names', () => {
    expect(activeFilterCount(f())).toBe(0);
    expect(activeFilterCount(f({ q: 'robotics', fields: ['robotics'], fee: 'free', hiddenGemOnly: true }))).toBe(3);
    expect(describeSearch(f(), 33)).toBe('All programmes (33)');
    const desc = describeSearch(f({ fields: ['robotics'], countries: ['JP'], fee: 'free' }), 4);
    expect(desc).toMatch(/Robotics/);
    expect(desc).toMatch(/Japan/);
    expect(desc).toMatch(/\(4\)$/);
    expect(desc.length).toBeLessThanOrEqual(56);
  });

  it('toggles list values', () => {
    expect(toggleInList(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggleInList(['a'], 'b')).toEqual(['a', 'b']);
  });
});

describe('saved searches', () => {
  it('sanitises stored filters onto defaults and drops bad keys', () => {
    const clean = sanitizeFilters({ q: 'ai', fields: ['ai', 3], countries: ['JP'], stipendMinUsd: 'oops', unknown: true });
    expect(clean.q).toBe('ai');
    expect(clean.fields).toEqual(['ai']);
    expect(clean.countries).toEqual(['JP']);
    expect(clean.stipendMinUsd).toBeNull();
    expect('unknown' in clean).toBe(false);
  });

  it('builds a named search and replaces same-named entries', () => {
    const a = makeSavedSearch(f({ fields: ['ai'] }), 4);
    expect(a.name).toContain('AI');
    expect(a.count).toBe(4);
    const b = makeSavedSearch(f({ fields: ['ai'], fee: 'free' }), 2, 'AI free');
    const list = addSavedSearch(addSavedSearch([], a), { ...b, name: a.name });
    expect(list).toHaveLength(1);
    expect(list[0]!.count).toBe(2);
  });
});
