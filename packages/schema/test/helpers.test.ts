import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import {
  daysUntil,
  formatMoney,
  stipendToUsdMonthly,
  countryLabel,
  DatasetSchema,
  CuratedProgrammeSchema,
} from '../src/index';

describe('stipendToUsdMonthly', () => {
  it('converts monthly and yearly stipends to approximate USD/month', () => {
    expect(stipendToUsdMonthly({ amount: 1400, currency: 'EUR', period: 'month' })).toBe(1512);
    expect(stipendToUsdMonthly({ amount: 20000, currency: 'USD', period: 'year' })).toBe(1667);
    expect(stipendToUsdMonthly({ amount: 10000, currency: 'EUR', period: 'one_off' })).toBeNull();
    expect(stipendToUsdMonthly({ amount: null, currency: null, period: null })).toBeNull();
  });
});

describe('daysUntil', () => {
  it('counts whole days from UTC midnight', () => {
    const now = new Date('2026-12-28T15:30:00Z');
    expect(daysUntil('2027-01-03', now)).toBe(6);
    expect(daysUntil('2026-12-28', now)).toBe(0);
    expect(daysUntil('2026-12-20', now)).toBe(-8);
  });
});

describe('labels', () => {
  it('formats money and multi-country labels', () => {
    expect(formatMoney(1400, 'EUR')).toMatch(/1,400/);
    expect(countryLabel(['FR', 'IT', 'PL', 'JP'])).toBe('France · Italy · Poland · Japan');
  });
});

const dataUrl = (rel: string) => new URL(`../../../data/${rel}`, import.meta.url);

describe('seed dataset', () => {
  it('every curated record in data/curated/programmes.yaml satisfies the schema', () => {
    const records = parseYaml(readFileSync(dataUrl('curated/programmes.yaml'), 'utf8'));
    const parsed = z.array(CuratedProgrammeSchema).safeParse(records);
    expect(parsed.success, parsed.success ? '' : z.prettifyError(parsed.error)).toBe(true);
    if (parsed.success) {
      expect(parsed.data.length).toBe(33);
      expect(new Set(parsed.data.map((p) => p.id)).size).toBe(33);
    }
  });

  it('the built dataset in data/scholarships.json satisfies the dataset schema', () => {
    const raw = JSON.parse(readFileSync(dataUrl('scholarships.json'), 'utf8'));
    const parsed = DatasetSchema.safeParse(raw);
    expect(parsed.success, parsed.success ? '' : z.prettifyError(parsed.error)).toBe(true);
  });
});
