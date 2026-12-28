/** Small, dependency-free English date parsing helpers shared by adapters. */

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_PATTERN =
  'January|February|March|April|May|June|July|August|September|October|November|December|Sept|Sep|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Oct|Nov|Dec';

function iso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** "3 January 2027" / "3 Jan 2027" -> "2027-01-03" */
export function parseDayMonthYear(text: string): string | null {
  const m = new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_PATTERN})\\.?,?\\s+(\\d{4})\\b`, 'i').exec(text);
  if (!m) return null;
  const month = MONTHS[m[2]!.toLowerCase()];
  return month ? iso(Number(m[3]), month, Number(m[1])) : null;
}

/** "January 3, 2027" / "Jan 3 2027" -> "2027-01-03" */
export function parseMonthDayYear(text: string): string | null {
  const m = new RegExp(`\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i').exec(text);
  if (!m) return null;
  const month = MONTHS[m[1]!.toLowerCase()];
  return month ? iso(Number(m[3]), month, Number(m[2])) : null;
}

/** Either order. Returns the first date found. */
export function parseAnyDate(text: string): string | null {
  return parseDayMonthYear(text) ?? parseMonthDayYear(text);
}

/**
 * "January 7" + year -> "2027-01-07". Used for date ranges where the year is
 * only printed on the closing date (e.g. "January 7 - February 5, 2027").
 * If the opening month is later than the closing month, the range crosses a
 * year boundary, so the opening year is the closing year minus one.
 */
export function parseMonthDayWithYear(text: string, fallbackYear: number, closingMonth?: number): string | null {
  let month: number | undefined;
  let day: number | undefined;

  // "December 1" / "Dec 1st"
  const monthFirst = new RegExp(`\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i').exec(text);
  if (monthFirst) {
    month = MONTHS[monthFirst[1]!.toLowerCase()];
    day = Number(monthFirst[2]);
  } else {
    // "1 December"
    const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\b`, 'i').exec(text);
    if (dayFirst) {
      day = Number(dayFirst[1]);
      month = MONTHS[dayFirst[2]!.toLowerCase()];
    }
  }

  if (month === undefined || day === undefined) return null;
  const year = closingMonth !== undefined && month > closingMonth ? fallbackYear - 1 : fallbackYear;
  return iso(year, month, day);
}

/** Extract a full date if present, otherwise a month+day using `fallbackYear`. */
export function parseFlexibleDate(text: string, fallbackYear?: number, closingMonth?: number): string | null {
  const full = parseAnyDate(text);
  if (full) return full;
  if (fallbackYear !== undefined) return parseMonthDayWithYear(text, fallbackYear, closingMonth);
  return null;
}

/** Normalise whitespace so regexes behave on multi-line HTML text. */
export function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
