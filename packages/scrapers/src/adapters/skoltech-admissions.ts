import { ParseError, type AdapterResult, type AdapterContext, type SourceAdapter } from './types';
import { squash } from './dates';

/**
 * Skoltech admissions overview page. Skoltech announces rounds periodically and
 * the page carries a plain-language status line, e.g.
 *   "The application period for Skoltech master's and PhD programs is now closed.
 *    To apply for the 2027 start, check back in autumn or subscribe to receive notification."
 * There are no absolute dates in this sentence, so the adapter emits a status
 * signal (`applicationsOpen: false`) rather than a deadline.
 */
export const skoltechAdmissionsAdapter: SourceAdapter = {
  id: 'skoltech-admissions',
  description: 'Skoltech admissions page — open/closed status sentence',
  extract(ctx: AdapterContext): AdapterResult {
    const text = squash(ctx.text);
    const closed = /The application period for Skoltech[^.]*?\bis now closed\.?/i.exec(text);
    const open = /The application period for Skoltech[^.]*?\bis now open\.?/i.exec(text);
    const hint = /To apply for the (\d{4}) start,\s*([^.]*\.)/i.exec(text);

    const statusMatch = closed ?? open;
    if (!statusMatch) {
      throw new ParseError('No "application period ... is now open/closed" sentence found');
    }

    return {
      signals: {
        opens: null,
        closes: null,
        evidence: `“${statusMatch[0]}${hint ? ` ${hint[0]}` : ''}”`,
        facts: {
          applicationsOpen: Boolean(open),
          nextStartYearHint: hint ? Number(hint[1]) : null,
        },
      },
      notes: open
        ? 'Page says the application period is open'
        : 'Page says the application period is currently closed — check back for the next round',
    };
  },
};
