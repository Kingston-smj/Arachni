import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { describe, expect, it } from 'vitest';
import { ADAPTERS_BY_ID, ParseError, type SourceAdapter } from '../src/adapters';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

function run(adapter: SourceAdapter, fixture: string) {
  const html = readFileSync(path.join(FIXTURES, fixture), 'utf8');
  const $ = cheerio.load(html);
  $('script, style, noscript, template, svg').remove();
  const text = ($('body').text() || $.root().text()).replace(/\s+/g, ' ').trim();
  return adapter.extract({
    source: { id: 'test', programmeId: 'test', url: 'https://example.org/', adapter: adapter.id, enabled: true, note: '' },
    url: 'https://example.org/',
    html,
    $,
    text,
  });
}

describe('unoosa-pnst adapter', () => {
  it('parses the 2027 round opening and closing dates', () => {
    const { signals } = run(ADAPTERS_BY_ID['unoosa-pnst']!, 'unoosa.html');
    expect(signals.opens).toBe('2026-12-01');
    expect(signals.closes).toBe('2027-01-03');
    expect(signals.facts.openForApplication).toBe(true);
    expect(signals.facts.round).toContain('2027 Round');
    expect(signals.evidence).toContain('3 January 2027');
  });

  it('throws ParseError when the deadline sentence disappears', () => {
    const html = '<html><body><p>OPEN FOR APPLICATION (2027 Round)</p></body></html>';
    const $ = cheerio.load(html);
    expect(() =>
      ADAPTERS_BY_ID['unoosa-pnst']!.extract({
        source: { id: 't', programmeId: 't', url: 'https://example.org/', adapter: 'unoosa-pnst', enabled: true, note: '' },
        url: 'https://example.org/',
        html,
        $,
        text: $.text(),
      }),
    ).toThrow(ParseError);
  });
});

describe('kth-scholarship adapter', () => {
  it('parses opens, closes, results and the nomination statistic', () => {
    const { signals } = run(ADAPTERS_BY_ID['kth-scholarship']!, 'kth.html');
    expect(signals.opens).toBe('2026-12-01');
    expect(signals.closes).toBe('2027-01-15');
    expect(signals.facts.resultsAnnounced).toBe('2027-04-01');
    expect(signals.facts.nominated).toBe(65);
    expect(signals.facts.applicants).toBe(718);
  });
});

describe('kaist-timeline adapter', () => {
  it('parses the Fall 2027 entry range', () => {
    const { signals } = run(ADAPTERS_BY_ID['kaist-timeline']!, 'kaist.html');
    expect(signals.opens).toBe('2027-01-07');
    expect(signals.closes).toBe('2027-02-05');
    expect(signals.facts.entryYear).toBe(2027);
  });

  it('follows the page to a later Fall entry (so the merge step can flag drift)', () => {
    const html = '<html><body><li>Fall 2028 Entry: <span>January 6 - February 4, 2028</span></li></body></html>';
    const $ = cheerio.load(html);
    const out = ADAPTERS_BY_ID['kaist-timeline']!.extract({
      source: { id: 't', programmeId: 't', url: 'https://example.org/', adapter: 'kaist-timeline', enabled: true, note: '' },
      url: 'https://example.org/',
      html,
      $,
      text: $.text(),
    });
    expect(out.signals.opens).toBe('2028-01-06');
    expect(out.signals.closes).toBe('2028-02-04');
  });
});

describe('acu-qecs adapter', () => {
  it('parses the cycle open/close paragraph', () => {
    const { signals } = run(ADAPTERS_BY_ID['acu-qecs']!, 'acu-qecs.html');
    expect(signals.opens).toBe('2026-11-26');
    expect(signals.closes).toBe('2027-01-13');
  });
});

describe('skoltech-admissions adapter', () => {
  it('reports the closed status and next-start hint', () => {
    const { signals, notes } = run(ADAPTERS_BY_ID['skoltech-admissions']!, 'skoltech.html');
    expect(signals.opens).toBeNull();
    expect(signals.closes).toBeNull();
    expect(signals.facts.applicationsOpen).toBe(false);
    expect(signals.facts.nextStartYearHint).toBe(2027);
    expect(notes).toMatch(/closed/i);
  });
});
