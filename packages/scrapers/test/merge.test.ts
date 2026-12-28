import { describe, expect, it } from 'vitest';
import type { CuratedProgramme, SourceHealth } from '@arachni/schema';
import { hasDeadlineDrift, mergeDataset } from '../src/merge';
import { classifyHttp } from '../src/runner';
import { parseAnyDate, parseMonthDayWithYear } from '../src/adapters/dates';

const curated: CuratedProgramme = {
  id: 'demo',
  name: 'Demo Scholarship',
  host: 'Demo University',
  funder: 'Demo Government',
  countries: ['JP'],
  fields: ['ai'],
  level: 'masters',
  programmeType: 'research',
  funderType: 'government',
  status: 'active',
  funding: {
    type: 'fully_funded',
    coverage: { tuition: 'full', housing: 'unknown', flights: 'yes', insurance: 'unknown', researchGrant: 'unknown', laptop: 'unknown' },
    stipend: { amount: 1000, currency: 'USD', period: 'month', usdMonthlyApprox: null, note: '' },
    summary: 'Full funding',
    note: '',
  },
  durationMonths: 24,
  durationNote: '',
  deadline: { kind: 'fixed', opens: '2026-12-01', closes: '2027-01-10', label: '10 Jan 2027', confidence: 'confirmed', note: '' },
  eligibility: {
    nigerian: 'yes',
    african: 'yes',
    developingOnly: 'no',
    minGpa: null,
    englishTest: 'required',
    gre: 'not_required',
    workExperience: 'not_required',
    ageCapYears: null,
    language: 'english',
    notes: '',
  },
  mechanics: {
    route: 'central',
    routeNote: '',
    separateForm: 'no',
    applicationFee: { state: 'free', amount: null, currency: null, note: '' },
    intake: 'Sep 2027',
    rounds: 'fixed',
    mode: 'on-campus',
    note: '',
  },
  professor: { useful: 'not_needed', note: '', labs: [] },
  competition: 'moderate',
  hiddenGem: false,
  tags: [],
  notes: '',
  links: { official: 'https://example.org/scholarship' },
  verifiedOn: '2026-12-16',
};

function check(overrides: Partial<SourceHealth>): SourceHealth {
  return {
    sourceId: 'demo-source',
    programmeId: 'demo',
    programmeName: 'demo',
    url: 'https://example.org/scholarship',
    mode: 'parse',
    adapter: 'demo',
    status: 'ok',
    httpStatus: 200,
    finalUrl: null,
    linkAlive: true,
    robotsAllowed: true,
    checkedAt: '2026-12-28T10:00:00.000Z',
    durationMs: 100,
    notes: '',
    signals: { opens: '2026-12-01', closes: '2027-01-10', evidence: 'x', facts: {} },
    deadlineDrift: false,
    ...overrides,
  };
}

describe('mergeDataset', () => {
  it('fills stipend USD approximation and marks a fresh ok check as verified', () => {
    const ds = mergeDataset([curated], [check({})], { now: new Date('2026-12-28T10:00:00Z') });
    expect(ds.programmes[0]!.funding.stipend.usdMonthlyApprox).toBe(1000);
    expect(ds.programmes[0]!.verification.autoCheckStatus).toBe('ok');
    expect(ds.programmes[0]!.verification.linkAlive).toBe(true);
    expect(ds.programmes[0]!.verification.lastChecked).toBe('2026-12-28T10:00:00.000Z');
    expect(ds.programmes[0]!.verification.deadlineDrift).toBe(false);
    expect(ds.meta.sourcesAutoParsed).toBe(1);
    expect(ds.meta.reviewCount).toBe(0);
  });

  it('never silently overwrites curated dates — conflicting page dates set deadlineDrift', () => {
    const drifted = check({ signals: { opens: '2026-12-01', closes: '2027-01-20', evidence: 'x', facts: {} } });
    expect(hasDeadlineDrift(curated, drifted)).toBe(true);
    const ds = mergeDataset([curated], [drifted]);
    expect(ds.programmes[0]!.deadline.closes).toBe('2027-01-10'); // curated value preserved
    expect(ds.programmes[0]!.verification.deadlineDrift).toBe(true);
    expect(ds.sources[0]!.deadlineDrift).toBe(true);
    expect(ds.meta.reviewCount).toBe(1);
  });

  it('counts sources that need manual attention and picks the best status', () => {
    const ds = mergeDataset(
      [curated],
      [check({ status: 'blocked', httpStatus: 403, linkAlive: false, signals: null, robotsAllowed: true, notes: 'blocked' })],
    );
    expect(ds.programmes[0]!.verification.autoCheckStatus).toBe('blocked');
    expect(ds.programmes[0]!.verification.linkAlive).toBe(false);
    expect(ds.meta.sourcesNeedManual).toBe(1);
    expect(ds.sources[0]!.programmeName).toBe('Demo Scholarship');
  });

  it('marks programmes with no check results as skipped', () => {
    const ds = mergeDataset([curated], []);
    expect(ds.programmes[0]!.verification.autoCheckStatus).toBe('skipped');
    expect(ds.programmes[0]!.verification.lastChecked).toBeNull();
  });
});

describe('helpers', () => {
  it('classifies HTTP statuses', () => {
    expect(classifyHttp(200)).toBe('ok');
    expect(classifyHttp(403)).toBe('blocked');
    expect(classifyHttp(412)).toBe('blocked');
    expect(classifyHttp(429)).toBe('blocked');
    expect(classifyHttp(404)).toBe('broken');
    expect(classifyHttp(500)).toBe('error');
  });

  it('parses dates across formats and year boundaries', () => {
    expect(parseAnyDate('Sunday, 3 January 2027')).toBe('2027-01-03');
    expect(parseAnyDate('13 January 2027, 15:00 UTC')).toBe('2027-01-13');
    expect(parseAnyDate('February 5, 2027')).toBe('2027-02-05');
    expect(parseMonthDayWithYear('January 7', 2027, 2)).toBe('2027-01-07');
    expect(parseMonthDayWithYear('December 15', 2027, 2)).toBe('2026-12-15');
    expect(parseMonthDayWithYear('1 December', 2027, 1)).toBe('2026-12-01');
    expect(parseAnyDate('31 February 2027')).toBeNull();
  });
});
