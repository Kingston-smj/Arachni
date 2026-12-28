import { ParseError, type AdapterResult, type AdapterContext, type SourceAdapter } from './types';
import { parseAnyDate, squash } from './dates';

/**
 * ACU Queen Elizabeth Commonwealth Scholarships (QECS) page.
 * Expected paragraph: "Applications open: 26 November 2026 / Applications close: 13 January 2027, 15:00 UTC".
 */
export const acuQecsAdapter: SourceAdapter = {
  id: 'acu-qecs',
  description: 'ACU QECS page — "Applications open/close" paragraph',
  extract(ctx: AdapterContext): AdapterResult {
    const text = squash(ctx.text);

    const openMatch = /Applications open:\s*([A-Za-z0-9 ,]{4,40}?\d{4})/i.exec(text);
    const closeMatch = /Applications close:\s*([A-Za-z0-9 ,:]{4,50}?\d{4})/i.exec(text);

    if (!openMatch && !closeMatch) {
      throw new ParseError('No "Applications open/close" dates found on the QECS page');
    }

    const opens = openMatch ? parseAnyDate(openMatch[1] ?? '') : null;
    const closes = closeMatch ? parseAnyDate(closeMatch[1] ?? '') : null;

    if (!closes) {
      throw new ParseError('QECS page did not expose a parseable closing date');
    }

    return {
      signals: {
        opens,
        closes,
        evidence: `“${[openMatch?.[0], closeMatch?.[0]].filter(Boolean).join(' · ')}”`,
        facts: {
          opensText: openMatch?.[0] ?? null,
          closesText: closeMatch?.[0] ?? null,
          cycle1Hosts: /Eswatini|Kenya|Lesotho/.test(text) ? 'Eswatini, Kenya, Lesotho (cycle 1)' : null,
        },
      },
      notes: 'Dates come from the current cycle paragraph; check host universities before applying',
    };
  },
};
