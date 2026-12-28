/**
 * @arachni/schema — the single source of truth for Arachni's data model.
 *
 * Two record shapes live here:
 *  - CuratedProgramme: hand-verified facts (data/curated/programmes.yaml)
 *  - Programme:        curated facts + auto-check verification (data/scholarships.json)
 *
 * The web UI imports its labels/options from this package too, so adding a
 * filter value here is enough for the whole pipeline to pick it up.
 */
import { z } from 'zod';

export const SCHEMA_VERSION = '0.1.0';

/* -------------------------------------------------------------------------- */
/*  Enumerations + human labels                                               */
/* -------------------------------------------------------------------------- */

export const COUNTRIES = {
  JP: 'Japan',
  KR: 'South Korea',
  SA: 'Saudi Arabia',
  FI: 'Finland',
  FR: 'France',
  SZ: 'Eswatini',
  KE: 'Kenya',
  LS: 'Lesotho',
  HU: 'Hungary',
  SE: 'Sweden',
  TR: 'Türkiye',
  IT: 'Italy',
  CN: 'China',
  AE: 'United Arab Emirates',
  TW: 'Taiwan',
  PL: 'Poland',
  RU: 'Russia',
  HK: 'Hong Kong',
  SG: 'Singapore',
  RW: 'Rwanda',
  ZA: 'South Africa',
  SN: 'Senegal',
  GH: 'Ghana',
  NG: 'Nigeria',
  NL: 'Netherlands',
  GB: 'United Kingdom',
  DE: 'Germany',
} as const;

export const COUNTRY_CODES = Object.keys(COUNTRIES) as [keyof typeof COUNTRIES, ...(keyof typeof COUNTRIES)[]];
export const CountryCodeSchema = z.enum(COUNTRY_CODES);

export const COUNTRY_FLAGS: Record<keyof typeof COUNTRIES, string> = {
  JP: '🇯🇵', KR: '🇰🇷', SA: '🇸🇦', FI: '🇫🇮', FR: '🇫🇷', SZ: '🇸🇿', KE: '🇰🇪', LS: '🇱🇸',
  HU: '🇭🇺', SE: '🇸🇪', TR: '🇹🇷', IT: '🇮🇹', CN: '🇨🇳', AE: '🇦🇪', TW: '🇹🇼', PL: '🇵🇱',
  RU: '🇷🇺', HK: '🇭🇰', SG: '🇸🇬', RW: '🇷🇼', ZA: '🇿🇦', SN: '🇸🇳', GH: '🇬🇭', NG: '🇳🇬',
  NL: '🇳🇱', GB: '🇬🇧', DE: '🇩🇪',
};

export const FIELDS = ['robotics', 'ai', 'automation', 'space', 'business', 'engineering', 'cs', 'any'] as const;
export type Field = (typeof FIELDS)[number];
export const FieldSchema = z.enum(FIELDS);

export const FIELD_LABELS: Record<Field, string> = {
  robotics: 'Robotics',
  ai: 'Artificial intelligence',
  automation: 'Automation & control',
  space: 'Space & aerospace',
  business: 'Business & management',
  engineering: 'Engineering (general / EE)',
  cs: 'Computer science & software',
  any: 'Any field (scheme-wide)',
};

export const FUNDING_TYPES = ['fully_funded', 'tuition_waiver', 'partial', 'stipend_only', 'unknown'] as const;
export type FundingType = (typeof FUNDING_TYPES)[number];
export const FundingTypeSchema = z.enum(FUNDING_TYPES);

export const FUNDING_TYPE_LABELS: Record<FundingType, string> = {
  fully_funded: 'Fully funded',
  tuition_waiver: 'Tuition waiver',
  partial: 'Partial funding',
  stipend_only: 'Stipend only',
  unknown: 'Unknown / verify',
};

export const TUITION_STATES = ['full', 'partial', 'none', 'unknown'] as const;
export type TuitionState = (typeof TUITION_STATES)[number];
export const TuitionStateSchema = z.enum(TUITION_STATES);

export const TUITION_LABELS: Record<TuitionState, string> = {
  full: 'Tuition fully covered',
  partial: 'Tuition partly covered',
  none: 'Tuition not covered',
  unknown: 'Tuition coverage unknown',
};

export const TRI_STATES = ['yes', 'partial', 'no', 'unknown'] as const;
export type TriState = (typeof TRI_STATES)[number];
export const TriStateSchema = z.enum(TRI_STATES);

export const TRI_LABELS: Record<TriState, string> = {
  yes: 'Yes',
  partial: 'Partial / capped',
  no: 'No',
  unknown: 'Unknown',
};

export const FUNDER_TYPES = ['government', 'university', 'lab_ra', 'eu_programme', 'foundation', 'mixed', 'unknown'] as const;
export type FunderType = (typeof FUNDER_TYPES)[number];
export const FunderTypeSchema = z.enum(FUNDER_TYPES);

export const FUNDER_TYPE_LABELS: Record<FunderType, string> = {
  government: 'Government / national agency',
  university: 'University',
  lab_ra: 'Lab / research assistantship',
  eu_programme: 'EU programme',
  foundation: 'Foundation',
  mixed: 'Mixed',
  unknown: 'Unknown',
};

export const PROGRAMME_TYPES = ['research', 'taught', 'mixed', 'unknown'] as const;
export type ProgrammeType = (typeof PROGRAMME_TYPES)[number];
export const ProgrammeTypeSchema = z.enum(PROGRAMME_TYPES);

export const PROGRAMME_TYPE_LABELS: Record<ProgrammeType, string> = {
  research: 'Research / thesis master’s',
  taught: 'Taught coursework master’s',
  mixed: 'Research or taught',
  unknown: 'Unknown',
};

export const ROUTES = ['central', 'professor_dependent', 'institution_nomination', 'mixed'] as const;
export type Route = (typeof ROUTES)[number];
export const RouteSchema = z.enum(ROUTES);

export const ROUTE_LABELS: Record<Route, string> = {
  central: 'Central application',
  professor_dependent: 'Professor / lab dependent',
  institution_nomination: 'Institution nominates you',
  mixed: 'Central + lab contact helps',
};

export const ROUTE_SHORT_LABELS: Record<Route, string> = {
  central: 'Central',
  professor_dependent: 'Professor-dependent',
  institution_nomination: 'Institution nomination',
  mixed: 'Mixed',
};

export const YES_NO_UNKNOWN = ['yes', 'no', 'unknown'] as const;
export type YesNoUnknown = (typeof YES_NO_UNKNOWN)[number];
export const YesNoUnknownSchema = z.enum(YES_NO_UNKNOWN);

export const ENGLISH_TEST_STATES = ['required', 'waiver_possible', 'not_required', 'unknown'] as const;
export type EnglishTestState = (typeof ENGLISH_TEST_STATES)[number];
export const EnglishTestSchema = z.enum(ENGLISH_TEST_STATES);

export const ENGLISH_TEST_LABELS: Record<EnglishTestState, string> = {
  required: 'English test required',
  waiver_possible: 'Waiver possible (English-taught degree)',
  not_required: 'No English test required',
  unknown: 'English test policy unknown',
};

export const GRE_STATES = ['required', 'optional', 'not_required', 'unknown'] as const;
export type GreState = (typeof GRE_STATES)[number];
export const GreSchema = z.enum(GRE_STATES);

export const GRE_LABELS: Record<GreState, string> = {
  required: 'GRE / SAT required',
  optional: 'GRE optional',
  not_required: 'No GRE required',
  unknown: 'GRE policy unknown',
};

export const WORK_EXPERIENCE_STATES = ['required', 'preferred', 'not_required', 'unknown'] as const;
export type WorkExperienceState = (typeof WORK_EXPERIENCE_STATES)[number];
export const WorkExperienceSchema = z.enum(WORK_EXPERIENCE_STATES);

export const WORK_EXPERIENCE_LABELS: Record<WorkExperienceState, string> = {
  required: 'Work experience required',
  preferred: 'Work experience preferred',
  not_required: 'No work experience required',
  unknown: 'Work experience policy unknown',
};

export const LANGUAGES = ['english', 'other', 'both', 'unknown'] as const;
export type LanguageState = (typeof LANGUAGES)[number];
export const LanguageSchema = z.enum(LANGUAGES);

export const LANGUAGE_LABELS: Record<LanguageState, string> = {
  english: 'Taught in English',
  other: 'Taught in another language',
  both: 'English or another language',
  unknown: 'Language unknown',
};

export const DEADLINE_KINDS = ['fixed', 'window', 'rolling', 'tba'] as const;
export type DeadlineKind = (typeof DEADLINE_KINDS)[number];
export const DeadlineKindSchema = z.enum(DEADLINE_KINDS);

export const DEADLINE_CONFIDENCES = ['confirmed', 'reported', 'tba'] as const;
export type DeadlineConfidence = (typeof DEADLINE_CONFIDENCES)[number];
export const DeadlineConfidenceSchema = z.enum(DEADLINE_CONFIDENCES);

export const DEADLINE_CONFIDENCE_LABELS: Record<DeadlineConfidence, string> = {
  confirmed: 'Confirmed on official page',
  reported: 'Reported — verify on official page',
  tba: 'To be announced',
};

export const ROUNDS = ['fixed', 'window', 'rolling'] as const;
export type RoundsState = (typeof ROUNDS)[number];
export const RoundsSchema = z.enum(ROUNDS);

export const ROUNDS_LABELS: Record<RoundsState, string> = {
  fixed: 'Single fixed deadline',
  window: 'Application window (open–close)',
  rolling: 'Rolling / multiple rounds',
};

export const MODES = ['on-campus', 'online', 'hybrid', 'unknown'] as const;
export type ModeState = (typeof MODES)[number];
export const ModeSchema = z.enum(MODES);

export const MODE_LABELS: Record<ModeState, string> = {
  'on-campus': 'On campus',
  online: 'Online',
  hybrid: 'Hybrid',
  unknown: 'Mode unknown',
};

export const FEE_STATES = ['free', 'paid', 'varies', 'unknown'] as const;
export type FeeState = (typeof FEE_STATES)[number];
export const FeeStateSchema = z.enum(FEE_STATES);

export const FEE_LABELS: Record<FeeState, string> = {
  free: 'No application fee',
  paid: 'Application fee applies',
  varies: 'Fee varies by programme',
  unknown: 'Application fee not verified',
};

export const PROFESSOR_HELP = ['high', 'medium', 'low', 'not_useful', 'not_needed'] as const;
export type ProfessorHelp = (typeof PROFESSOR_HELP)[number];
export const ProfessorHelpSchema = z.enum(PROFESSOR_HELP);

export const PROFESSOR_HELP_LABELS: Record<ProfessorHelp, string> = {
  high: 'Professor contact: high leverage',
  medium: 'Professor contact: medium leverage',
  low: 'Professor contact: low leverage',
  not_useful: 'Professor contact: not useful',
  not_needed: 'Professor contact: not needed',
};

export const COMPETITION_LEVELS = ['low', 'moderate', 'high', 'unknown'] as const;
export type CompetitionLevel = (typeof COMPETITION_LEVELS)[number];
export const CompetitionSchema = z.enum(COMPETITION_LEVELS);

export const COMPETITION_LABELS: Record<CompetitionLevel, string> = {
  low: 'Lower competition',
  moderate: 'Moderate competition',
  high: 'High competition',
  unknown: 'Competition unknown',
};

export const PROGRAMME_STATUSES = ['active', 'watchlist'] as const;
export type ProgrammeStatus = (typeof PROGRAMME_STATUSES)[number];
export const ProgrammeStatusSchema = z.enum(PROGRAMME_STATUSES);

export const PROGRAMME_STATUS_LABELS: Record<ProgrammeStatus, string> = {
  active: 'Active for 2027 cycle',
  watchlist: 'Watchlist / not open now',
};

export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'JPY', 'KRW', 'CNY', 'SEK', 'HUF', 'TRY', 'TWD', 'RUB', 'HKD', 'SGD', 'AED', 'NGN',
] as const;
export type Currency = (typeof CURRENCIES)[number];
export const CurrencySchema = z.enum(CURRENCIES);

export const STIPEND_PERIODS = ['month', 'year', 'one_off'] as const;
export type StipendPeriod = (typeof STIPEND_PERIODS)[number];
export const StipendPeriodSchema = z.enum(STIPEND_PERIODS);

export const STIPEND_PERIOD_LABELS: Record<StipendPeriod, string> = {
  month: 'per month',
  year: 'per year',
  one_off: 'one-off',
};

/** Coverage checkboxes shown in the UI. `tuition` and `stipend` are special-cased. */
export const COVERAGE_KEYS = ['housing', 'flights', 'insurance', 'researchGrant', 'laptop'] as const;
export type CoverageKey = (typeof COVERAGE_KEYS)[number];

export const COVERAGE_LABELS: Record<CoverageKey, string> = {
  housing: 'Housing / accommodation',
  flights: 'Flights / travel',
  insurance: 'Health insurance',
  researchGrant: 'Research / thesis grant',
  laptop: 'Laptop',
};

/* -------------------------------------------------------------------------- */
/*  Approximate FX table (only used for the "stipend ≥ USD X/month" filter)   */
/* -------------------------------------------------------------------------- */

export const FX_AS_OF = '2026-12-01';

/** Approximate USD value of one unit of each currency. Editable; not financial advice. */
export const USD_PER_UNIT: Record<Currency, number> = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  JPY: 0.0067,
  KRW: 0.00072,
  CNY: 0.14,
  SEK: 0.095,
  HUF: 0.0028,
  TRY: 0.029,
  TWD: 0.031,
  RUB: 0.012,
  HKD: 0.128,
  SGD: 0.74,
  AED: 0.272,
  NGN: 0.00065,
};

/* -------------------------------------------------------------------------- */
/*  Zod schemas                                                               */
/* -------------------------------------------------------------------------- */

const ISODate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
const IsoDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T/, 'Expected an ISO timestamp');

const StipendSchema = z.object({
  amount: z.number().nonnegative().nullable().default(null),
  currency: CurrencySchema.nullable().default(null),
  period: StipendPeriodSchema.nullable().default(null),
  /** Filled by the pipeline, not by curators. */
  usdMonthlyApprox: z.number().nonnegative().nullable().default(null),
  note: z.string().default(''),
});

const CoverageSchema = z.object({
  tuition: TuitionStateSchema,
  housing: TriStateSchema.default('unknown'),
  flights: TriStateSchema.default('unknown'),
  insurance: TriStateSchema.default('unknown'),
  researchGrant: TriStateSchema.default('unknown'),
  laptop: TriStateSchema.default('unknown'),
});

const FundingSchema = z.object({
  type: FundingTypeSchema,
  coverage: CoverageSchema,
  stipend: StipendSchema.default({ amount: null, currency: null, period: null, usdMonthlyApprox: null, note: '' }),
  summary: z.string().min(1),
  note: z.string().default(''),
});

const DeadlineSchema = z.object({
  kind: DeadlineKindSchema,
  opens: ISODate.nullable().default(null),
  /** The date applicants care about: the closing deadline. Null when rolling/tba. */
  closes: ISODate.nullable().default(null),
  /** Human-readable window, e.g. "7 Jan – 5 Feb 2027". */
  label: z.string().min(1),
  confidence: DeadlineConfidenceSchema,
  note: z.string().default(''),
});

const MinGpaSchema = z.object({
  value: z.number().positive(),
  scale: z.number().positive(),
});

const EligibilitySchema = z.object({
  nigerian: YesNoUnknownSchema.default('unknown'),
  african: YesNoUnknownSchema.default('unknown'),
  developingOnly: YesNoUnknownSchema.default('unknown'),
  minGpa: MinGpaSchema.nullable().default(null),
  englishTest: EnglishTestSchema.default('unknown'),
  gre: GreSchema.default('unknown'),
  workExperience: WorkExperienceSchema.default('unknown'),
  ageCapYears: z.number().int().positive().nullable().default(null),
  language: LanguageSchema.default('english'),
  notes: z.string().default(''),
});

const ApplicationFeeSchema = z.object({
  state: FeeStateSchema,
  amount: z.number().nonnegative().nullable().default(null),
  currency: CurrencySchema.nullable().default(null),
  note: z.string().default(''),
});

const MechanicsSchema = z.object({
  route: RouteSchema,
  routeNote: z.string().default(''),
  separateForm: YesNoUnknownSchema.default('unknown'),
  applicationFee: ApplicationFeeSchema,
  intake: z.string().min(1),
  rounds: RoundsSchema,
  mode: ModeSchema.default('on-campus'),
  note: z.string().default(''),
});

const LaboratorySchema = z.object({
  name: z.string().min(1),
  url: z.url().optional(),
  note: z.string().default(''),
});

const ProfessorSchema = z.object({
  useful: ProfessorHelpSchema,
  note: z.string().default(''),
  labs: z.array(LaboratorySchema).default([]),
});

const LinksSchema = z.object({
  official: z.url(),
  apply: z.url().optional(),
});

const CuratedProgrammeBase = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id must be kebab-case'),
  name: z.string().min(1),
  host: z.string().min(1),
  funder: z.string().min(1),
  countries: z.array(CountryCodeSchema).min(1),
  fields: z.array(FieldSchema).min(1),
  level: z.enum(['masters', 'phd', 'both']).default('masters'),
  programmeType: ProgrammeTypeSchema,
  funderType: FunderTypeSchema,
  status: ProgrammeStatusSchema.default('active'),
  funding: FundingSchema,
  /** Typical full length of the funded programme, in months. Null when it varies widely. */
  durationMonths: z.number().int().positive().nullable().default(null),
  durationNote: z.string().default(''),
  deadline: DeadlineSchema,
  eligibility: EligibilitySchema,
  mechanics: MechanicsSchema,
  professor: ProfessorSchema,
  competition: CompetitionSchema.default('unknown'),
  hiddenGem: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  notes: z.string().default(''),
  links: LinksSchema,
  /** When the curator last verified the facts. */
  verifiedOn: ISODate,
});

export const CuratedProgrammeSchema = CuratedProgrammeBase;
export type CuratedProgramme = z.infer<typeof CuratedProgrammeSchema>;

/* -------------------------------------------------------------------------- */
/*  Auto-check results                                                        */
/* -------------------------------------------------------------------------- */

export const SOURCE_STATUSES = [
  'ok', // fetched, robots-allowed, adapter parsed signals
  'manual', // reachable, but no parser (link-only check) — open it yourself
  'blocked', // fetched but refused by WAF/bot protection (401/403/429/412) or robots.txt
  'broken', // 404/410 or dead link
  'error', // network failure / timeout / 5xx
  'skipped', // online refresh disabled (offline mode) and no prior result
] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];
export const SourceStatusSchema = z.enum(SOURCE_STATUSES);

export const SOURCE_STATUS_LABELS: Record<SourceStatus, string> = {
  ok: 'Auto-checked',
  manual: 'Link OK — verify facts manually',
  blocked: 'Could not access automatically — open manually',
  broken: 'Link looks broken — open manually',
  error: 'Site unreachable — open manually',
  skipped: 'Not checked yet',
};

/** Statuses where the user should be told the page could not be verified autonomously. */
export const NEEDS_MANUAL_ATTENTION: SourceStatus[] = ['blocked', 'broken', 'error', 'skipped'];

export const SourceSignalsSchema = z.object({
  /** Deadline the adapter observed on the page (ISO dates). */
  opens: ISODate.nullable().default(null),
  closes: ISODate.nullable().default(null),
  /** Verbatim-ish snippet the date was parsed from, for human review. */
  evidence: z.string().default(''),
  /** Adapter-specific extras, e.g. `{ openForApplication: true }`. */
  facts: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
});
export type SourceSignals = z.infer<typeof SourceSignalsSchema>;

export const SourceHealthSchema = z.object({
  sourceId: z.string(),
  programmeId: z.string(),
  programmeName: z.string(),
  url: z.url(),
  /** Alternative live page to open when `url` is blocked or broken. */
  fallbackUrl: z.url().optional(),
  mode: z.enum(['parse', 'link-only']),
  adapter: z.string(),
  status: SourceStatusSchema,
  httpStatus: z.number().int().nullable().default(null),
  finalUrl: z.url().nullable().default(null),
  linkAlive: z.boolean().nullable().default(null),
  robotsAllowed: z.boolean().nullable().default(null),
  checkedAt: IsoDateTime,
  durationMs: z.number().int().nonnegative().nullable().default(null),
  notes: z.string().default(''),
  signals: SourceSignalsSchema.nullable().default(null),
  /** True when the auto-check saw a different deadline from what is curated. */
  deadlineDrift: z.boolean().default(false),
});
export type SourceHealth = z.infer<typeof SourceHealthSchema>;

export const VerificationSchema = z.object({
  /** Primary evidence behind the curated facts. */
  sourceType: z.enum(['official', 'secondary', 'mixed']),
  lastChecked: IsoDateTime.nullable().default(null),
  /** Best status across the programme's sources (ok > manual > …). */
  autoCheckStatus: SourceStatusSchema,
  linkAlive: z.boolean().nullable().default(null),
  deadlineDrift: z.boolean().default(false),
  sourceIds: z.array(z.string()).default([]),
});
export type Verification = z.infer<typeof VerificationSchema>;

export const ProgrammeSchema = CuratedProgrammeBase.extend({
  verification: VerificationSchema,
});
export type Programme = z.infer<typeof ProgrammeSchema>;

/* -------------------------------------------------------------------------- */
/*  Dataset (what the static site loads)                                      */
/* -------------------------------------------------------------------------- */

export const DatasetMetaSchema = z.object({
  generatedAt: IsoDateTime,
  schemaVersion: z.string(),
  recordCount: z.number().int().nonnegative(),
  sourceCount: z.number().int().nonnegative(),
  sourcesAutoParsed: z.number().int().nonnegative(),
  sourcesLinkOk: z.number().int().nonnegative(),
  sourcesNeedManual: z.number().int().nonnegative(),
  reviewCount: z.number().int().nonnegative(),
  fxAsOf: ISODate,
});
export type DatasetMeta = z.infer<typeof DatasetMetaSchema>;

export const DatasetSchema = z.object({
  meta: DatasetMetaSchema,
  programmes: z.array(ProgrammeSchema),
  sources: z.array(SourceHealthSchema),
});
export type Dataset = z.infer<typeof DatasetSchema>;

/* -------------------------------------------------------------------------- */
/*  Source registry (data/sources.yaml)                                       */
/* -------------------------------------------------------------------------- */

/** Adapter names are filled in by the scrapers package; keep this open-ended. */
export const SourceEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  programmeId: z.string(),
  url: z.url(),
  /** Used for the "open manually" button if `url` is blocked/broken. */
  fallbackUrl: z.url().optional(),
  adapter: z.string().min(1),
  enabled: z.boolean().default(true),
  note: z.string().default(''),
});
export type SourceEntry = z.infer<typeof SourceEntrySchema>;

export const SourceRegistrySchema = z.object({
  /** Politeness + identification. The bot never hides who it is. */
  userAgent: z.string().min(1),
  requestTimeoutMs: z.number().int().positive().default(20000),
  minDelayMsBetweenRequests: z.number().int().nonnegative().default(800),
  sources: z.array(SourceEntrySchema).min(1),
});
export type SourceRegistry = z.infer<typeof SourceRegistrySchema>;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

/** Convert a stipend to an approximate USD monthly figure for filtering. */
export function stipendToUsdMonthly(stipend: {
  amount: number | null;
  currency: Currency | null;
  period: StipendPeriod | null;
}): number | null {
  if (stipend.amount === null || stipend.currency === null || stipend.period === null) return null;
  const rate = USD_PER_UNIT[stipend.currency];
  switch (stipend.period) {
    case 'month':
      return Math.round(stipend.amount * rate);
    case 'year':
      return Math.round((stipend.amount * rate) / 12);
    case 'one_off':
      return null;
  }
}

/** Days from `now` until an ISO date (negative = in the past). Uses UTC midnights. */
export function daysUntil(isoDate: string, now: Date): number {
  const target = Date.parse(`${isoDate}T00:00:00Z`);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / 86_400_000);
}

export function formatMoney(amount: number, currency: Currency): string {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en')}`;
  }
}

export function countryLabel(codes: readonly string[]): string {
  return codes.map((c) => (c in COUNTRIES ? COUNTRIES[c as keyof typeof COUNTRIES] : c)).join(' · ');
}

export function countryFlags(codes: readonly string[]): string {
  return codes.map((c) => (c in COUNTRY_FLAGS ? COUNTRY_FLAGS[c as keyof typeof COUNTRY_FLAGS] : '')).join(' ');
}
