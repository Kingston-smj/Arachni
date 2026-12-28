import { ParseError, type AdapterResult, type AdapterContext, type SourceAdapter } from './types';
import { parseDayMonthYear, squash } from './dates';

/**
 * KTH Scholarship page.
 * Expected block under the heading "Application deadlines for the KTH Scholarship":
 *   "1 December 2026: Application opens / 15 January 2027: Application closes / 1 April 2027: Scholarship results announced"
 */
export const kthScholarshipAdapter: SourceAdapter = {
  id: 'kth-scholarship',
  description: 'KTH Scholarship page — application opens/closes/results list + nomination stat',
  extract(ctx: AdapterContext): AdapterResult {
    const $ = ctx.$;
    const heading = $('h2')
      .filter((_, el) => /application deadlines for the kth scholarship/i.test($(el).text()))
      .first();

    if (heading.length === 0) {
      throw new ParseError('Heading "Application deadlines for the KTH Scholarship" not found');
    }

    const block = heading.nextAll('p').first();
    if (block.length === 0) {
      throw new ParseError('Deadline paragraph missing under the KTH deadline heading');
    }

    const blockText = squash(block.text());
    const dated = (label: string): { iso: string | null; raw: string | null } => {
      const m = new RegExp(`(\\d{1,2}\\s+[A-Za-z]{3,9}\\s+\\d{4})\\s*:\\s*${label}`, 'i').exec(blockText);
      return { iso: m ? parseDayMonthYear(m[1] ?? '') : null, raw: m?.[1] ?? null };
    };

    const openInfo = dated('Application opens');
    const closeInfo = dated('Application closes');
    const resultInfo = dated('Scholarship results announced');
    const opens = openInfo.iso;
    const closes = closeInfo.iso;
    const resultsAnnounced = resultInfo.iso;

    if (!closes) {
      throw new ParseError(`No "Application closes" date found in "${blockText.slice(0, 160)}"`);
    }

    const pageText = squash(ctx.text);
    const nomination = /In\s+(\d{4}),\s*(\d+)\s*%\s*of the scholarship applicants.*?\((\d+)\s*out of\s*(\d+)\)/i.exec(pageText);

    const evidence = [
      openInfo.raw && `${openInfo.raw}: Application opens`,
      closeInfo.raw && `${closeInfo.raw}: Application closes`,
      resultInfo.raw && `${resultInfo.raw}: Scholarship results announced`,
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      signals: {
        opens,
        closes,
        evidence: `“${evidence || blockText}”`,
        facts: {
          resultsAnnounced,
          nominationYear: nomination ? Number(nomination[1]) : null,
          nominationPercent: nomination ? Number(nomination[2]) : null,
          nominated: nomination ? Number(nomination[3]) : null,
          applicants: nomination ? Number(nomination[4]) : null,
        },
      },
      notes: resultsAnnounced ? `Scholarship results announced ${resultsAnnounced}` : '',
    };
  },
};
