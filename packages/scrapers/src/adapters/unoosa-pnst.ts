import { ParseError, type AdapterResult, type AdapterContext, type SourceAdapter } from './types';
import { parseDayMonthYear, parseMonthDayWithYear, squash } from './dates';

/**
 * UNOOSA / Kyutech PNST rounds page.
 * Expected markers: "OPEN FOR APPLICATION (2027 Round)" and
 * "Applications ... will be accepted until Sunday, 3 January 2027, 23:59 JST".
 */
export const unoosaPnstAdapter: SourceAdapter = {
  id: 'unoosa-pnst',
  description: 'UNOOSA PNST rounds page — open/closed banner + closing date sentence',
  extract(ctx: AdapterContext): AdapterResult {
    const text = squash(ctx.text);

    const round = /OPEN FOR APPLICATION\s*\((\d{4})\s+Round\)/i.exec(text);
    const deadline = /accepted\s+until\s+(?:[A-Za-z]+,\s*)?(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i.exec(text);

    if (!deadline) {
      throw new ParseError('No "accepted until <date>" sentence found on the PNST page');
    }

    const closes = parseDayMonthYear(deadline[1] ?? '');
    if (!closes) {
      throw new ParseError(`Could not parse closing date from "${deadline[1]}"`);
    }

    const closeYear = Number(closes.slice(0, 4));
    const closeMonth = Number(closes.slice(5, 7));
    const openHint = /Open on\s+(\d{1,2}\s+[A-Za-z]{3,9})\b/i.exec(text);
    const opens = openHint ? parseMonthDayWithYear(openHint[1] ?? '', closeYear, closeMonth) : null;

    // "updated on 9 December 2026" is handy for the evidence line, not a deadline.
    const updated = /updated on\s+(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i.exec(text);

    return {
      signals: {
        opens,
        closes,
        evidence: `“${deadline[0].trim()}”${updated ? ` · page ${updated[0].trim()}` : ''}`,
        facts: {
          openForApplication: Boolean(round),
          round: round ? round[0] : null,
          openedOnText: openHint?.[1] ?? null,
          updatedOnText: updated?.[1] ?? null,
        },
      },
      notes: round ? `Page shows “${round[0]}”` : 'No open-for-application banner found (round may be closed)',
    };
  },
};
