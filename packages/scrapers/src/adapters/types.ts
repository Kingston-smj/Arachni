import type { SourceEntry, SourceSignals } from '@arachni/schema';
import type { CheerioAPI } from 'cheerio';

/** Thrown when a page loaded fine but no longer looks the way the adapter expects. */
export class ParseError extends Error {
  override readonly name = 'ParseError';
}

export interface AdapterContext {
  source: SourceEntry;
  /** Final URL after redirects. */
  url: string;
  html: string;
  /** Cheerio handle on `html`, loaded once by the runner. */
  $: CheerioAPI;
  /** Visible text with whitespace collapsed — handy for regex-based extraction. */
  text: string;
}

export interface AdapterResult {
  signals: SourceSignals;
  notes?: string;
}

/**
 * An adapter reads one primary-source page and returns *signals* (what the page
 * currently says about dates/open status). It never mutates curated facts:
 * the merge step compares signals against curated data and flags drift.
 */
export interface SourceAdapter {
  id: string;
  description: string;
  /** `extract` must throw ParseError when expected content is missing. */
  extract(ctx: AdapterContext): AdapterResult;
}
