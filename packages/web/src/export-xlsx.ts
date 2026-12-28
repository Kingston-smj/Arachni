import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/browser';
import {
  COVERAGE_KEYS,
  COVERAGE_LABELS,
  COMPETITION_LABELS,
  DEADLINE_CONFIDENCE_LABELS,
  ENGLISH_TEST_LABELS,
  FEE_LABELS,
  FIELD_LABELS,
  FUNDER_TYPE_LABELS,
  FUNDING_TYPE_LABELS,
  GRE_LABELS,
  LANGUAGE_LABELS,
  MODE_LABELS,
  PROGRAMME_STATUS_LABELS,
  PROGRAMME_TYPE_LABELS,
  PROFESSOR_HELP_LABELS,
  ROUTE_LABELS,
  ROUNDS_LABELS,
  SOURCE_STATUS_LABELS,
  TRI_LABELS,
  TUITION_LABELS,
  WORK_EXPERIENCE_LABELS,
  countryLabel,
  daysUntil,
  formatMoney,
  type Dataset,
  type Programme,
} from '@arachni/schema';
import { describeSearch, summariseQuery, type FilterState, type QuerySummary } from './filters';

/* --------------------------------- styling -------------------------------- */

const HEADER_BG = '#10231F';
const HEADER_FG = '#FFFFFF';
const ZEBRA_BG = '#F4F1E8';

function headerRow(headers: string[]): Row {
  return headers.map((h) => ({
    value: h,
    type: String,
    fontWeight: 'bold' as const,
    backgroundColor: HEADER_BG,
    textColor: HEADER_FG,
    alignVertical: 'center' as const,
    wrap: true,
    height: 30,
  }));
}

function bodyCell(value: string | number | null | undefined, zebra: boolean): Row[number] {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { value, type: Number, alignVertical: 'top' as const, backgroundColor: zebra ? ZEBRA_BG : undefined };
  }
  return {
    value: value == null ? '' : String(value),
    type: String,
    wrap: true,
    alignVertical: 'top' as const,
    backgroundColor: zebra ? ZEBRA_BG : undefined,
  };
}

function bodyRow(values: (string | number | null | undefined)[], zebra: boolean): Row {
  return values.map((v) => bodyCell(v, zebra));
}

/* --------------------------------- columns -------------------------------- */

type CellValue = string | number | null;

interface ResultColumn {
  header: string;
  width: number;
  pick: (p: Programme, now: Date) => CellValue;
}

const labsText = (p: Programme) =>
  p.professor.labs.map((l) => (l.url ? `${l.name} — ${l.url}` : l.name)).join(' | ');

function yesNo(value: string): string {
  return value === 'yes' ? 'Yes' : value === 'no' ? 'No' : value === 'unknown' ? 'Unknown' : value;
}

/**
 * One row per programme. Covers the full record: funding, deadline, eligibility,
 * route + application fee, professor leverage, verification and links.
 */
export const RESULT_COLUMNS: ResultColumn[] = [
  { header: 'Programme', width: 38, pick: (p) => p.name },
  { header: 'Host', width: 32, pick: (p) => p.host },
  { header: 'Funder', width: 26, pick: (p) => p.funder },
  { header: 'Funder type', width: 14, pick: (p) => FUNDER_TYPE_LABELS[p.funderType] },
  { header: 'Country/countries', width: 22, pick: (p) => countryLabel(p.countries) },
  { header: 'Country codes', width: 12, pick: (p) => p.countries.join(', ') },
  { header: 'Fields', width: 24, pick: (p) => p.fields.map((f) => FIELD_LABELS[f]).join(', ') },
  { header: 'Funding type', width: 16, pick: (p) => FUNDING_TYPE_LABELS[p.funding.type] },
  { header: 'Funding summary', width: 44, pick: (p) => p.funding.summary },
  { header: 'Tuition', width: 12, pick: (p) => TUITION_LABELS[p.funding.coverage.tuition] },
  ...COVERAGE_KEYS.map<ResultColumn>((key) => ({
    header: COVERAGE_LABELS[key],
    width: 13,
    pick: (p) => TRI_LABELS[p.funding.coverage[key]],
  })),
  { header: 'Stipend (as stated)', width: 22, pick: (p) => p.funding.stipend.note },
  {
    header: 'Stipend amount',
    width: 13,
    pick: (p) => (p.funding.stipend.amount !== null && p.funding.stipend.currency ? formatMoney(p.funding.stipend.amount, p.funding.stipend.currency) : null),
  },
  { header: 'Stipend period', width: 10, pick: (p) => p.funding.stipend.period ?? '' },
  { header: 'Approx USD/month', width: 13, pick: (p) => p.funding.stipend.usdMonthlyApprox },
  { header: 'Programme type', width: 12, pick: (p) => PROGRAMME_TYPE_LABELS[p.programmeType] },
  { header: 'Length (months)', width: 10, pick: (p) => p.durationMonths },
  { header: 'Deadline label', width: 36, pick: (p) => p.deadline.label },
  { header: 'Opens', width: 11, pick: (p) => p.deadline.opens ?? '' },
  { header: 'Closes', width: 11, pick: (p) => p.deadline.closes ?? '' },
  { header: 'Days until close', width: 10, pick: (p, now) => (p.deadline.closes ? daysUntil(p.deadline.closes, now) : null) },
  { header: 'Deadline confidence', width: 12, pick: (p) => DEADLINE_CONFIDENCE_LABELS[p.deadline.confidence] },
  { header: 'Deadline note', width: 40, pick: (p) => p.deadline.note },
  { header: 'Application route', width: 20, pick: (p) => ROUTE_LABELS[p.mechanics.route] },
  { header: 'Route explanation', width: 44, pick: (p) => p.mechanics.routeNote },
  { header: 'Separate scholarship form', width: 12, pick: (p) => yesNo(p.mechanics.separateForm) },
  { header: 'Application fee', width: 14, pick: (p) => FEE_LABELS[p.mechanics.applicationFee.state] },
  {
    header: 'Application fee amount',
    width: 14,
    pick: (p) => {
      const fee = p.mechanics.applicationFee;
      return fee.amount !== null && fee.currency ? formatMoney(fee.amount, fee.currency) : null;
    },
  },
  { header: 'Application fee note', width: 34, pick: (p) => p.mechanics.applicationFee.note },
  { header: 'Intake', width: 20, pick: (p) => p.mechanics.intake },
  { header: 'Rounds', width: 10, pick: (p) => ROUNDS_LABELS[p.mechanics.rounds] },
  { header: 'Mode', width: 11, pick: (p) => MODE_LABELS[p.mechanics.mode] },
  { header: 'Eligible: Nigerian', width: 11, pick: (p) => yesNo(p.eligibility.nigerian) },
  { header: 'Developing countries only', width: 11, pick: (p) => yesNo(p.eligibility.developingOnly) },
  {
    header: 'Minimum GPA',
    width: 11,
    pick: (p) => (p.eligibility.minGpa ? `${p.eligibility.minGpa.value} / ${p.eligibility.minGpa.scale}` : ''),
  },
  { header: 'English test', width: 14, pick: (p) => ENGLISH_TEST_LABELS[p.eligibility.englishTest] },
  { header: 'GRE', width: 13, pick: (p) => GRE_LABELS[p.eligibility.gre] },
  { header: 'Work experience', width: 13, pick: (p) => WORK_EXPERIENCE_LABELS[p.eligibility.workExperience] },
  { header: 'Age cap', width: 9, pick: (p) => p.eligibility.ageCapYears },
  { header: 'Language of instruction', width: 15, pick: (p) => LANGUAGE_LABELS[p.eligibility.language] },
  { header: 'Eligibility notes', width: 44, pick: (p) => p.eligibility.notes },
  { header: 'Professor contact useful?', width: 16, pick: (p) => PROFESSOR_HELP_LABELS[p.professor.useful] },
  { header: 'Professor note', width: 44, pick: (p) => p.professor.note },
  { header: 'Target labs / links', width: 46, pick: (p) => labsText(p) },
  { header: 'Hidden gem', width: 10, pick: (p) => (p.hiddenGem ? 'Yes' : 'No') },
  { header: 'Competition', width: 11, pick: (p) => COMPETITION_LABELS[p.competition] },
  { header: 'Status', width: 11, pick: (p) => PROGRAMME_STATUS_LABELS[p.status] },
  { header: 'Official link', width: 42, pick: (p) => p.links.official },
  { header: 'Notes', width: 50, pick: (p) => p.notes },
  { header: 'Curated facts verified on', width: 13, pick: (p) => p.verifiedOn },
  { header: 'Auto-check status', width: 24, pick: (p) => SOURCE_STATUS_LABELS[p.verification.autoCheckStatus] },
  { header: 'Last auto-checked', width: 20, pick: (p) => p.verification.lastChecked?.slice(0, 16).replace('T', ' ') ?? 'Never' },
  { header: 'Link alive (auto-check)', width: 10, pick: (p) => (p.verification.linkAlive === null ? '' : p.verification.linkAlive ? 'Yes' : 'No') },
  { header: 'Deadline needs review (drift)', width: 11, pick: (p) => (p.verification.deadlineDrift ? 'Yes' : 'No') },
];

export function buildResultRows(programmes: Programme[], now: Date): Row[] {
  const rows: Row[] = [headerRow(RESULT_COLUMNS.map((c) => c.header))];
  programmes.forEach((p, i) => {
    rows.push(bodyRow(RESULT_COLUMNS.map((c) => c.pick(p, now)), i % 2 === 1));
  });
  return rows;
}

/* ---------------------------------- sheets -------------------------------- */

function resultSheet(sheet: string, programmes: Programme[], now: Date): Sheet<Blob> {
  return {
    sheet,
    data: buildResultRows(programmes, now),
    columns: RESULT_COLUMNS.map((c) => ({ width: c.width })),
    stickyRowsCount: 1,
    // Explicit range: `autoFilter: true` throws "Column count unknown" when `columns` only carries widths.
    autoFilter: { from: { row: 1, column: 1 }, to: { row: programmes.length + 1, column: RESULT_COLUMNS.length } },
    showGridLines: false,
  };
}

/** Excel sheet names: ≤31 chars, no []:*?/\\, not blank, unique. */
export function excelSheetName(raw: string, used: Set<string>): string {
  const base = (raw.replace(/[\[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim() || 'Sheet').slice(0, 31);
  let name = base;
  let n = 2;
  while (used.has(name.toLowerCase())) {
    const suffix = ` (${n})`;
    name = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    n += 1;
  }
  used.add(name.toLowerCase());
  return name;
}

function kvSheet(sheet: string, rows: [string, string | number][], title = 'Field'): Sheet<Blob> {
  const data: Row[] = [
    [
      { value: title, type: String, fontWeight: 'bold', backgroundColor: HEADER_BG, textColor: HEADER_FG, height: 26 },
      { value: 'Value', type: String, fontWeight: 'bold', backgroundColor: HEADER_BG, textColor: HEADER_FG, height: 26 },
    ],
    ...rows.map(([k, v], i) => bodyRow([k, v], i % 2 === 1)),
  ];
  return {
    sheet,
    data,
    columns: [{ width: 34 }, { width: 90 }],
    stickyRowsCount: 1,
    showGridLines: false,
  };
}

function timestamp(now: Date): string {
  return `${now.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export interface ExportMeta {
  now: Date;
  dataset: Dataset;
  filters: FilterState;
}

function summaryLines(summary: QuerySummary, meta: ExportMeta): [string, string | number][] {
  const { dataset, filters, now } = meta;
  const lines: [string, string | number][] = [
    ['Query', describeSearch(filters, summary.shown)],
    ['Exported at', timestamp(now)],
    ['Dataset auto-checked at', timestamp(new Date(dataset.meta.generatedAt))],
    ['Dataset schema version', dataset.meta.schemaVersion],
    ['FX rates as of', dataset.meta.fxAsOf],
    ['Curated records in dataset', dataset.meta.recordCount],
    ['Matches for this search', summary.shown],
    ['Sources automatically parsed', dataset.meta.sourcesAutoParsed],
    ['Sources reachable (link OK)', dataset.meta.sourcesLinkOk],
    ['Sources that could not be auto-verified — open manually', dataset.meta.sourcesNeedManual],
    ['Deadline conflicts needing review', dataset.meta.reviewCount],
    ['', ''],
    ['HOW TO APPLY — route breakdown', ''],
    ...summary.routes.map<[string, string | number]>(({ route, count }) => [`  ${ROUTE_LABELS[route]}`, count]),
    ['', ''],
    ['APPLICATION FEE — breakdown', ''],
    ...summary.fees.map<[string, string | number]>(({ state, count }) => [`  ${FEE_LABELS[state]}`, count]),
    ['', ''],
    ['Nearest open deadline', summary.nearestDeadline ? `${summary.nearestDeadline.name} — ${summary.nearestDeadline.date} (in ${summary.nearestDeadline.days} days)` : 'None in the current results'],
    ['', ''],
    ['Active filters (JSON)', JSON.stringify(filters)],
  ];
  return lines;
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'search'
  );
}

/** Workbook for the current search results (+ how-to-apply / fee summary). */
export function buildCurrentResultsWorkbook(programmes: Programme[], summary: QuerySummary, meta: ExportMeta): Sheet<Blob>[] {
  const used = new Set<string>();
  return [
    resultSheet('Results', programmes, meta.now),
    kvSheet(excelSheetName('Query summary', used), summaryLines(summary, meta), 'Query summary'),
  ];
}

export interface SavedSearchExport {
  name: string;
  createdAt: string;
  filters: FilterState;
  programmes: Programme[];
}

/**
 * Workbook for selected saved searches: an overview sheet, then one sheet of
 * results per saved search (plus each search's route/fee summary rows).
 */
export function buildSavedSearchesWorkbook(searches: SavedSearchExport[], meta: ExportMeta): Sheet<Blob>[] {
  const used = new Set<string>();
  const overviewRows: Row[] = [
    headerRow(['#', 'Saved search', 'Saved on', 'Results now', 'Query summary', 'Sheet']),
  ];
  const resultSheets: Sheet<Blob>[] = [];

  searches.forEach((s, i) => {
    const results = s.programmes;
    const summary = summariseQuery(results, meta.dataset.programmes.length, meta.now);
    const sheetName = excelSheetName(s.name || `Search ${i + 1}`, used);
    overviewRows.push(
      bodyRow(
        [
          i + 1,
          s.name,
          s.createdAt.slice(0, 10),
          results.length,
          `${describeSearch(s.filters, results.length)} · routes: ${summary.routes
            .filter((r) => r.count > 0)
            .map((r) => `${ROUTE_LABELS[r.route]} ${r.count}`)
            .join(', ') || 'none'} · fees: ${summary.fees
            .filter((f) => f.count > 0)
            .map((f) => `${FEE_LABELS[f.state]} ${f.count}`)
            .join(', ') || 'none'}`,
          sheetName,
        ],
        i % 2 === 1,
      ),
    );
    resultSheets.push(resultSheet(sheetName, results, meta.now));
  });

  // Section for query context? Keep the overview self-explanatory instead.
  return [
    {
      sheet: 'Saved searches',
      data: overviewRows,
      columns: [{ width: 5 }, { width: 30 }, { width: 12 }, { width: 12 }, { width: 70 }, { width: 24 }],
      stickyRowsCount: 1,
      autoFilter: { from: { row: 1, column: 1 }, to: { row: searches.length + 1, column: 6 } },
      showGridLines: false,
    },
    ...resultSheets,
  ];
}

/* ------------------------------- file writers ------------------------------ */

export async function exportCurrentResultsToXlsx(programmes: Programme[], summary: QuerySummary, meta: ExportMeta): Promise<string> {
  const file = `arachni-results-${meta.now.toISOString().slice(0, 10)}${meta.filters.q.trim() ? `-${slug(meta.filters.q)}` : ''}.xlsx`;
  const sheets = buildCurrentResultsWorkbook(programmes, summary, meta);
  await writeXlsxFile(sheets).toFile(file);
  return file;
}

export async function exportSavedSearchesToXlsx(searches: SavedSearchExport[], dataset: Dataset, now: Date): Promise<string> {
  const file = `arachni-saved-searches-${now.toISOString().slice(0, 10)}.xlsx`;
  const sheets = buildSavedSearchesWorkbook(searches, { now, dataset, filters: searches[0]?.filters ?? ({} as FilterState) });
  await writeXlsxFile(sheets).toFile(file);
  return file;
}
