import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import type { CuratedProgramme, SourceHealth } from '@arachni/schema';
import { syncCuratedYaml } from '../src/curated-sync';

const PROGRAMMES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../data/curated/programmes.yaml',
);

function kthCheck(overrides: Partial<SourceHealth> = {}): SourceHealth {
  return {
    sourceId: 'kth-scholarship-page',
    programmeId: 'kth-scholarship',
    programmeName: 'kth-scholarship',
    url: 'https://www.kth.se/en/studies/master/admissions/scholarships/kth-scholarship-1.72827',
    mode: 'parse',
    adapter: 'kth-scholarship',
    status: 'ok',
    httpStatus: 200,
    finalUrl: null,
    linkAlive: true,
    robotsAllowed: true,
    checkedAt: '2026-12-30T10:00:00.000Z',
    durationMs: 100,
    notes: '',
    signals: {
      opens: '2027-12-01',
      closes: '2028-01-15',
      evidence: 'x',
      facts: {
        resultsAnnounced: '2028-04-01',
        nominationYear: 2027,
        nominationPercent: 10,
        nominated: 70,
        applicants: 700,
      },
    },
    deadlineDrift: false,
    ...overrides,
  };
}

describe('syncCuratedYaml', () => {
  it('updates matching KTH facts in place without deleting or reordering entries', () => {
    const raw = readFileSync(PROGRAMMES, 'utf8');
    const before = parseYaml(raw) as CuratedProgramme[];
    const result = syncCuratedYaml(raw, [kthCheck()], { now: new Date('2026-12-30T01:02:03Z') });
    const after = parseYaml(result.yaml) as CuratedProgramme[];
    const kth = after.find((record) => record.id === 'kth-scholarship')!;

    expect(result.changed).toBe(true);
    expect(result.entryCount).toBe(before.length);
    expect(after.map((record) => record.id)).toEqual(before.map((record) => record.id));
    expect(kth.deadline.opens).toBe('2027-12-01');
    expect(kth.deadline.closes).toBe('2028-01-15');
    expect(kth.deadline.label).toBe('1 Dec 2027 – 15 Jan 2028');
    expect(kth.deadline.note).toContain('Results announced 1 April 2028.');
    expect(kth.funding.summary).toContain('70 of 700 applicants nominated in 2027 (≈ 10%)');
    expect(kth.notes).toMatch(/^10% nomination rate \(70\/700 in 2027\)\./);
    expect(kth.verifiedOn).toBe('2026-12-30');

    // Every other record is untouched.
    expect(after.filter((record) => record.id !== 'kth-scholarship')).toEqual(
      before.filter((record) => record.id !== 'kth-scholarship'),
    );

    // The YAML still keeps its hand-written layout outside the changed scalars.
    expect(result.yaml).toContain('  countries: [SE]\n');
  }, 20_000);

  it('returns the exact original YAML when signals match the curated facts', () => {
    const raw = readFileSync(PROGRAMMES, 'utf8');
    const result = syncCuratedYaml(
      raw,
      [
        kthCheck({
          signals: {
            opens: '2026-12-01',
            closes: '2027-01-15',
            evidence: 'x',
            facts: {
              resultsAnnounced: '2027-04-01',
              nominationYear: 2026,
              nominationPercent: 9,
              nominated: 65,
              applicants: 718,
            },
          },
        }),
      ],
      { now: new Date('2026-12-30T01:02:03Z') },
    );
    expect(result.changed).toBe(false);
    expect(result.yaml).toBe(raw);
    expect(result.changes).toEqual([]);
  });

  it('ignores failed checks and checks for programmes absent from the file', () => {
    const raw = readFileSync(PROGRAMMES, 'utf8');
    const result = syncCuratedYaml(
      raw,
      [
        kthCheck({ status: 'blocked', signals: null }),
        kthCheck({ programmeId: 'not-a-programme', adapter: 'demo' }),
      ],
      { now: new Date('2026-12-30T01:02:03Z') },
    );
    expect(result.changed).toBe(false);
    expect(result.yaml).toBe(raw);
    expect(result.entryCount).toBe((parseYaml(raw) as CuratedProgramme[]).length);
  });

  it('updates generic adapter dates and the label for other matched programmes', () => {
    const raw = `- id: demo
  name: "Demo"
  host: "Demo University"
  funder: "Demo"
  countries: [JP]
  fields: [ai]
  programmeType: research
  funderType: university
  funding:
    type: fully_funded
    coverage:
      tuition: full
    summary: "Full funding"
  deadline:
    kind: fixed
    opens: "2026-12-01"
    closes: "2027-01-10"
    label: "1 Dec 2026 – 10 Jan 2027"
    confidence: confirmed
  eligibility:
    nigerian: "yes"
  mechanics:
    route: central
    applicationFee:
      state: free
    intake: "2027"
    rounds: fixed
  professor:
    useful: not_needed
  competition: unknown
  links:
    official: "https://example.org/demo"
  verifiedOn: "2026-12-16"
`;
    const result = syncCuratedYaml(
      raw,
      [
        kthCheck({
          programmeId: 'demo',
          adapter: 'demo',
          signals: { opens: '2027-01-01', closes: '2027-02-02', evidence: 'x', facts: {} },
        }),
      ],
      { now: new Date('2026-12-30T01:02:03Z') },
    );
    const [record] = parseYaml(result.yaml) as CuratedProgramme[];
    expect(record!.deadline.opens).toBe('2027-01-01');
    expect(record!.deadline.closes).toBe('2027-02-02');
    expect(record!.deadline.label).toBe('1 Jan 2027 – 2 Feb 2027');
    expect(record!.verifiedOn).toBe('2026-12-30');
  });
});
