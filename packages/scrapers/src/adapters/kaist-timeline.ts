import { ParseError, type AdapterResult, type AdapterContext, type SourceAdapter } from './types';
import { parseAnyDate, parseMonthDayWithYear, squash } from './dates';

/**
 * KAIST international graduate "Timeline" page.
 * Expected line: "Fall 2027 Entry: January 7 - February 5, 2027".
 * The adapter looks for the *next* Fall entry rather than hard-coding 2027, so
 * when the page rolls over to 2028 the merge step reports deadline drift.
 */
export const kaistTimelineAdapter: SourceAdapter = {
  id: 'kaist-timeline',
  description: 'KAIST graduate admissions timeline — "Fall YYYY Entry: <opens> - <closes>"',
  extract(ctx: AdapterContext): AdapterResult {
    const text = squash(ctx.text);

    const fall = /Fall\s+(\d{4})\s+Entry\s*:?\s*([A-Z][a-z]+\.?\s+\d{1,2})\s*[-–—~]\s*([A-Z][a-z]+\.?\s+\d{1,2}),?\s*(\d{4})/.exec(
      text,
    );

    if (!fall) {
      throw new ParseError('No "Fall <year> Entry: <date> - <date>" range found on the KAIST timeline page');
    }

    const year = Number(fall[4]);
    const closes = parseAnyDate(`${fall[3]} ${fall[4]}`);
    if (!closes) {
      throw new ParseError(`Could not parse KAIST closing date from "${fall[3]} ${fall[4]}"`);
    }
    const closingMonth = Number(closes.slice(5, 7));
    const opens = parseMonthDayWithYear(fall[2] ?? '', year, closingMonth);

    const gks = /2027 Global Korea Scholarship \(GKS\)|University Track:\s*to be announced[^.]*|Embassy Track\*?:\s*[^.]*?(?=\s+GKS|$)/i.exec(
      text,
    );

    return {
      signals: {
        opens,
        closes,
        evidence: `“${fall[0]}”`,
        facts: {
          entryYear: year,
          entryTerm: 'Fall',
          gksLine: gks ? squash(gks[0]) : null,
        },
      },
      notes: `Next Fall entry on page: Fall ${year}`,
    };
  },
};
