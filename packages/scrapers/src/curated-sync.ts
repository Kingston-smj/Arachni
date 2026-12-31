import { isScalar, isSeq, parse as parseYaml, parseDocument } from 'yaml';
import { CuratedProgrammeSchema, type CuratedProgramme, type SourceHealth } from '@arachni/schema';

export interface CuratedSyncChange {
  programmeId: string;
  field: string;
  from: unknown;
  to: unknown;
}

export interface CuratedSyncResult {
  yaml: string;
  changed: boolean;
  changes: CuratedSyncChange[];
  entryCount: number;
}

export interface CuratedSyncOptions {
  now?: Date;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function dateParts(iso: string): { day: number; month: number; year: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function formatShortDate(iso: string): string {
  const parts = dateParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${SHORT_MONTHS[parts.month - 1] ?? ''} ${parts.year}`;
}

function formatLongDate(iso: string): string {
  const parts = dateParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${LONG_MONTHS[parts.month - 1] ?? ''} ${parts.year}`;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function setIfPresent(record: CuratedProgramme, path: string[], value: unknown): void {
  if (value === null || value === undefined) return;
  let cursor = record as unknown as Record<string, unknown>;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i]!;
    const next = cursor[key];
    if (!next || typeof next !== 'object' || Array.isArray(next)) return;
    cursor = next as Record<string, unknown>;
  }
  cursor[path[path.length - 1]!] = value;
}

function updateKthExtras(record: CuratedProgramme, check: SourceHealth): void {
  const facts = check.signals?.facts ?? {};

  const resultsAnnounced = facts.resultsAnnounced;
  if (typeof resultsAnnounced === 'string' && resultsAnnounced) {
    const long = formatLongDate(resultsAnnounced);
    const existing = record.deadline.note;
    if (/Results announced\s+[^.]*\./i.test(existing)) {
      record.deadline.note = existing.replace(/Results announced\s+[^.]*\./i, `Results announced ${long}.`);
    } else {
      record.deadline.note = existing ? `${existing} Results announced ${long}.` : `Results announced ${long}.`;
    }
  }

  const year = facts.nominationYear;
  const percent = facts.nominationPercent;
  const nominated = facts.nominated;
  const applicants = facts.applicants;
  if (
    typeof year === 'number' &&
    typeof percent === 'number' &&
    typeof nominated === 'number' &&
    typeof applicants === 'number'
  ) {
    const stat = `${nominated} of ${applicants} applicants nominated in ${year} (≈ ${percent}%)`;
    const summary = record.funding.summary;
    if (/\d+\s+of\s+\d+\s+applicants\s+nominated\s+in\s+\d{4}\s+\(≈\s*\d+%\)/i.test(summary)) {
      record.funding.summary = summary.replace(
        /\d+\s+of\s+\d+\s+applicants\s+nominated\s+in\s+\d{4}\s+\(≈\s*\d+%\)/i,
        stat,
      );
    } else if (!summary.includes(stat)) {
      record.funding.summary = summary ? `${summary}; ${stat}` : stat;
    }

    const rate = `${percent}% nomination rate (${nominated}/${applicants} in ${year})`;
    const notes = record.notes;
    if (/^\d+%\s+nomination rate\s+\(\d+\/\d+\s+in\s+\d{4}\)/i.test(notes)) {
      record.notes = notes.replace(/^\d+%\s+nomination rate\s+\(\d+\/\d+\s+in\s+\d{4}\)/i, rate);
    } else if (!notes.includes(rate)) {
      record.notes = notes ? `${rate}. ${notes}` : `${rate}.`;
    }
  }
}

function applyCheckToRecord(record: CuratedProgramme, check: SourceHealth): void {
  if (check.status !== 'ok' || !check.signals) return;

  const oldOpens = record.deadline.opens;
  const oldCloses = record.deadline.closes;
  const opens = check.signals.opens;
  const closes = check.signals.closes;

  if (opens) setIfPresent(record, ['deadline', 'opens'], opens);
  if (closes) setIfPresent(record, ['deadline', 'closes'], closes);

  const datesChanged = (opens != null && opens !== oldOpens) || (closes != null && closes !== oldCloses);
  if (datesChanged) {
    record.deadline.confidence = 'confirmed';
    if (record.deadline.opens && record.deadline.closes) {
      record.deadline.label = `${formatShortDate(record.deadline.opens)} – ${formatShortDate(record.deadline.closes)}`;
    } else if (record.deadline.closes) {
      record.deadline.label = `Closes ${formatShortDate(record.deadline.closes)}`;
    }
  }

  if (check.adapter === 'kth-scholarship') {
    updateKthExtras(record, check);
  }
}

function diffLeaves(
  programmeId: string,
  before: unknown,
  after: unknown,
  path: string[],
  out: CuratedSyncChange[],
): void {
  if (Array.isArray(before) || Array.isArray(after)) {
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      out.push({ programmeId, field: path.join('.'), from: before, to: after });
    }
    return;
  }
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    const beforeObj = before as Record<string, unknown>;
    const afterObj = after as Record<string, unknown>;
    const keys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]);
    for (const key of keys) {
      diffLeaves(programmeId, beforeObj[key], afterObj[key], [...path, key], out);
    }
    return;
  }
  if (before !== after) out.push({ programmeId, field: path.join('.'), from: before, to: after });
}

function formatScalarLike(original: string, value: unknown): string {
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const text = String(value);
  const first = original[0];
  if (first === '"') return JSON.stringify(text);
  if (first === "'") return `'${text.replace(/'/g, "''")}'`;
  const plainSafe =
    text.length > 0 &&
    !/^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(text) &&
    !/[\r\n]|:\s|\s#/.test(text) &&
    !/\s$/.test(text);
  return plainSafe ? text : JSON.stringify(text);
}

/**
 * Apply successful adapter signals to curated programme facts without deleting
 * or inventing entries. Existing records stay in place; only matching fields
 * (deadline dates, KTH results date/nomination stat, verifiedOn) are changed.
 */
export function syncCuratedYaml(
  raw: string,
  checks: SourceHealth[],
  opts: CuratedSyncOptions = {},
): CuratedSyncResult {
  const now = opts.now ?? new Date();
  const parsed = parseYaml(raw);
  if (!Array.isArray(parsed)) throw new Error('Curated YAML is expected to be a list of programmes');
  const before = parsed as CuratedProgramme[];
  const records = structuredClone(parsed) as CuratedProgramme[];
  const byId = new Map(records.map((record, index) => [record.id, index]));

  for (const check of checks) {
    const index = byId.get(check.programmeId);
    if (index === undefined) continue;
    applyCheckToRecord(records[index]!, check);
  }

  // Give changed records a fresh "facts checked" date after the signal update.
  for (let index = 0; index < records.length; index++) {
    const changed: CuratedSyncChange[] = [];
    diffLeaves(records[index]!.id, before[index], records[index], [], changed);
    if (changed.length) records[index]!.verifiedOn = isoDate(now);
  }

  const changes: CuratedSyncChange[] = [];
  for (let index = 0; index < records.length; index++) {
    diffLeaves(records[index]!.id, before[index], records[index], [], changes);
  }

  if (changes.length === 0) {
    return { yaml: raw, changed: false, changes: [], entryCount: records.length };
  }

  // Validate before touching the file.
  const validated = CuratedProgrammeSchema.array().parse(records);
  if (validated.length !== records.length) {
    throw new Error(`Curated sync changed record count (${records.length} -> ${validated.length})`);
  }

  const doc = parseDocument(raw);
  if (!isSeq(doc.contents)) throw new Error('Curated YAML root is not a sequence');

  interface Replacement {
    start: number;
    end: number;
    text: string;
  }
  const replacements: Replacement[] = [];
  const missing: Array<{ path: (string | number)[]; value: unknown }> = [];

  for (let index = 0; index < records.length; index++) {
    const recordChanges: CuratedSyncChange[] = [];
    diffLeaves(records[index]!.id, before[index], records[index], [], recordChanges);
    for (const change of recordChanges) {
      const path: (string | number)[] = [index, ...change.field.split('.')];
      const node = doc.getIn(path, true);
      if (isScalar(node) && node.range) {
        const [start, valueEnd] = node.range;
        replacements.push({
          start,
          end: valueEnd,
          text: formatScalarLike(raw.slice(start, valueEnd), change.to),
        });
      } else {
        missing.push({ path, value: change.to });
      }
    }
  }

  let out: string;
  if (missing.length) {
    for (const item of missing) doc.setIn(item.path, item.value);
    out = doc.toString({ lineWidth: 0, flowCollectionPadding: false });
  } else {
    out = raw;
    for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
      out = out.slice(0, replacement.start) + replacement.text + out.slice(replacement.end);
    }
  }

  // Final safety check: same records in the same order, all schema-valid.
  const reparsed = parseYaml(out);
  const revalidated = CuratedProgrammeSchema.array().parse(reparsed);
  if (
    revalidated.length !== before.length ||
    revalidated.some((record, index) => record.id !== before[index]!.id)
  ) {
    throw new Error('Curated sync would change or reorder entries; aborting write');
  }

  return { yaml: out, changed: out !== raw, changes, entryCount: records.length };
}
