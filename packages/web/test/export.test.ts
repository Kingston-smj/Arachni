import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DatasetSchema, FEE_LABELS, ROUTE_LABELS, type Dataset } from '@arachni/schema';
import { DEFAULT_FILTERS, filterProgrammes, sortProgrammes, summariseQuery, type FilterState } from '../src/filters';
import {
  RESULT_COLUMNS,
  buildCurrentResultsWorkbook,
  buildResultRows,
  buildSavedSearchesWorkbook,
  excelSheetName,
} from '../src/export-xlsx';

const raw: unknown = JSON.parse(readFileSync(new URL('../../../data/scholarships.json', import.meta.url), 'utf8'));
const dataset: Dataset = DatasetSchema.parse(raw);
const NOW = new Date('2026-12-28T12:00:00Z');
const filters: FilterState = { ...DEFAULT_FILTERS, fields: ['robotics'], countries: ['JP'] };
const results = sortProgrammes(filterProgrammes(dataset.programmes, filters, NOW), 'deadline', NOW);
const meta = { now: NOW, dataset, filters };

function cellText(cell: unknown): string {
  if (cell && typeof cell === 'object' && 'value' in cell) return String((cell as { value: unknown }).value ?? '');
  return cell == null ? '' : String(cell);
}

describe('RESULT_COLUMNS', () => {
  it('exposes route and application fee as their own labelled columns', () => {
    const headers = RESULT_COLUMNS.map((c) => c.header);
    expect(headers).toContain('Application route');
    expect(headers).toContain('Route explanation');
    expect(headers).toContain('Application fee');
    expect(headers).toContain('Application fee note');
    expect(headers).toContain('Professor contact useful?');
    expect(headers).toContain('Hidden gem');
    expect(headers).toContain('Target labs / links');
    expect(headers).toContain('Auto-check status');
  });

  it('builds one header row plus one row per programme with human-readable route and fee labels', () => {
    const rows = buildResultRows(results, NOW);
    expect(rows).toHaveLength(results.length + 1);
    expect(rows[0]).toHaveLength(RESULT_COLUMNS.length);
    expect(cellText(rows[0]![0])).toBe('Programme');
    const headers = RESULT_COLUMNS.map((c) => c.header);
    const routeIdx = headers.indexOf('Application route');
    const feeIdx = headers.indexOf('Application fee');
    const nameIdx = headers.indexOf('Programme');
    for (let i = 0; i < results.length; i++) {
      const p = results[i]!;
      const row = rows[i + 1]!;
      expect(row).toHaveLength(RESULT_COLUMNS.length);
      expect(cellText(row[nameIdx])).toBe(p.name);
      expect(cellText(row[routeIdx])).toBe(ROUTE_LABELS[p.mechanics.route]);
      expect(cellText(row[feeIdx])).toBe(FEE_LABELS[p.mechanics.applicationFee.state]);
    }
    expect(results.length).toBeGreaterThanOrEqual(3);
  });
});

describe('buildCurrentResultsWorkbook', () => {
  it('creates a Results sheet and a Query summary sheet covering the route and fee breakdown', () => {
    const summary = summariseQuery(results, dataset.programmes.length, NOW);
    const sheets = buildCurrentResultsWorkbook(results, summary, meta);
    expect(sheets.map((s) => s.sheet)).toEqual(['Results', 'Query summary']);
    const resultsSheet = sheets[0]!;
    if (!('data' in resultsSheet)) throw new Error('expected data sheet');
    expect(resultsSheet.stickyRowsCount).toBe(1);
    expect(resultsSheet.data).toHaveLength(results.length + 1);
    // Explicit range is required: `autoFilter: true` throws with width-only column definitions.
    expect(resultsSheet.autoFilter).toEqual({
      from: { row: 1, column: 1 },
      to: { row: results.length + 1, column: RESULT_COLUMNS.length },
    });

    const kv = sheets[1]!;
    if (!('data' in kv)) throw new Error('expected data sheet');
    const text = kv.data.map((row) => row.map(cellText).join(' | ')).join('\n');
    expect(text).toContain('HOW TO APPLY — route breakdown');
    expect(text).toContain('APPLICATION FEE — breakdown');
    for (const route of Object.values(ROUTE_LABELS)) expect(text).toContain(route);
    for (const fee of Object.values(FEE_LABELS)) expect(text).toContain(fee);
    expect(text).toContain('Matches for this search | ' + String(results.length));
    expect(text).toContain('Dataset auto-checked at');
    expect(text).toContain('Nearest open deadline');
  });
});

describe('buildSavedSearchesWorkbook', () => {
  const saved = [
    { name: 'Japan robotics', createdAt: '2026-12-28T10:00:00.000Z', filters, programmes: results },
    {
      name: 'Japan robotics',
      createdAt: '2026-12-27T09:00:00.000Z',
      filters: { ...DEFAULT_FILTERS, fields: ['ai' as const] },
      programmes: filterProgrammes(dataset.programmes, { ...DEFAULT_FILTERS, fields: ['ai'] }, NOW),
    },
  ];

  it('creates an overview sheet and a distinct results sheet per saved search', () => {
    const sheets = buildSavedSearchesWorkbook(saved, meta);
    expect(sheets).toHaveLength(3);
    expect(sheets[0]!.sheet).toBe('Saved searches');
    expect(sheets[1]!.sheet).toBe('Japan robotics');
    expect(sheets[2]!.sheet).toBe('Japan robotics (2)');
    for (const s of sheets) expect((s.sheet ?? '').length).toBeLessThanOrEqual(31);
    const overview = sheets[0]!;
    if (!('data' in overview)) throw new Error('expected data sheet');
    const text = overview.data.map((row) => row.map(cellText).join(' | ')).join('\n');
    expect(text).toContain(String(results.length));
    expect(text).toContain('routes:');
    expect(text).toContain('fees:');
  });

  it('sanitises Excel sheet names (length, forbidden characters, duplicates)', () => {
    const used = new Set<string>();
    expect(excelSheetName('AI/robotics: 2027 [Japan] *?', used)).toBe('AI robotics 2027 Japan');
    const long = excelSheetName('A very long saved search name that keeps going and going', used);
    expect(long.length).toBeLessThanOrEqual(31);
    const dup = excelSheetName('A very long saved search name that keeps going and going', used);
    expect(dup).not.toBe(long);
    expect(dup.length).toBeLessThanOrEqual(31);
    expect(dup).toMatch(/\(2\)$/);
    expect(excelSheetName('   ', used)).toBe('Sheet');
  });
});
