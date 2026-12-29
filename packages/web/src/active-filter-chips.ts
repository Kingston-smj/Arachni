import {
  COUNTRIES,
  COVERAGE_LABELS,
  FEE_LABELS,
  FIELD_LABELS,
  FUNDER_TYPE_LABELS,
  FUNDING_TYPE_LABELS,
  LANGUAGE_LABELS,
  MODE_LABELS,
  PROGRAMME_TYPE_LABELS,
  ROUNDS_LABELS,
  ROUTE_LABELS,
} from '@arachni/schema';
import { DEADLINE_WINDOW_OPTIONS, LENGTH_LABELS, STIPEND_MIN_OPTIONS, type FilterState } from './filters';

export interface ActiveFilterChip {
  key: string;
  label: string;
  patch: Partial<FilterState>;
}

const AUTO_CHECK_LABELS: Record<string, string> = {
  ok: 'Auto-checked only',
  manual: 'Link OK — verify manually',
  needs_manual: 'Couldn’t check automatically',
};

/** One removable chip per active filter value, in the same order the sidebar presents them. */
export function activeFilterChips(f: FilterState): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  for (const v of f.fields) {
    chips.push({ key: `field-${v}`, label: FIELD_LABELS[v] ?? v, patch: { fields: f.fields.filter((x) => x !== v) } });
  }
  for (const v of f.countries) {
    chips.push({
      key: `country-${v}`,
      label: COUNTRIES[v as keyof typeof COUNTRIES] ?? v,
      patch: { countries: f.countries.filter((x) => x !== v) },
    });
  }
  for (const v of f.fundingTypes) {
    chips.push({
      key: `funding-${v}`,
      label: FUNDING_TYPE_LABELS[v],
      patch: { fundingTypes: f.fundingTypes.filter((x) => x !== v) },
    });
  }
  if (f.tuitionCovered) chips.push({ key: 'tuition', label: 'Tuition covered', patch: { tuitionCovered: false } });
  for (const v of f.coverage) {
    chips.push({
      key: `coverage-${v}`,
      label: COVERAGE_LABELS[v],
      patch: { coverage: f.coverage.filter((x) => x !== v) },
    });
  }
  if (f.stipendAny) chips.push({ key: 'stipend-any', label: 'Stipend mentioned', patch: { stipendAny: false } });
  if (f.stipendMinUsd !== null) {
    const opt = STIPEND_MIN_OPTIONS.find((o) => o.value === f.stipendMinUsd);
    chips.push({
      key: 'stipend-min',
      label: `Stipend: ${opt?.label ?? `≥ USD ${f.stipendMinUsd}/mo`}`,
      patch: { stipendMinUsd: null },
    });
  }
  for (const v of f.funderTypes) {
    chips.push({
      key: `funder-${v}`,
      label: FUNDER_TYPE_LABELS[v],
      patch: { funderTypes: f.funderTypes.filter((x) => x !== v) },
    });
  }
  for (const v of f.programmeTypes) {
    chips.push({
      key: `type-${v}`,
      label: PROGRAMME_TYPE_LABELS[v],
      patch: { programmeTypes: f.programmeTypes.filter((x) => x !== v) },
    });
  }
  for (const v of f.lengths) {
    chips.push({
      key: `length-${v}`,
      label: LENGTH_LABELS[v],
      patch: { lengths: f.lengths.filter((x) => x !== v) },
    });
  }
  if (f.deadlineWithin !== null) {
    const opt = DEADLINE_WINDOW_OPTIONS.find((o) => o.value === f.deadlineWithin);
    chips.push({
      key: 'deadline-within',
      label: opt?.label ?? `Closing in ≤ ${f.deadlineWithin} days`,
      patch: { deadlineWithin: null },
    });
  }
  if (f.hideExpired) chips.push({ key: 'hide-expired', label: 'Hide expired deadlines', patch: { hideExpired: false } });
  if (f.nigerianOnly) chips.push({ key: 'nigerian', label: 'Open to Nigerian citizens', patch: { nigerianOnly: false } });
  if (f.developingOnly) {
    chips.push({ key: 'developing', label: 'Developing-countries awards only', patch: { developingOnly: false } });
  }
  if (f.noGre) chips.push({ key: 'no-gre', label: 'No GRE required', patch: { noGre: false } });
  if (f.englishFlexible) {
    chips.push({ key: 'english-flex', label: 'English test waived or not required', patch: { englishFlexible: false } });
  }
  if (f.noWorkExp) chips.push({ key: 'no-work', label: 'No work experience required', patch: { noWorkExp: false } });
  if (f.myAge.trim() !== '') chips.push({ key: 'age', label: `Age ${f.myAge.trim()}`, patch: { myAge: '' } });
  if (f.myGpa.trim() !== '') chips.push({ key: 'gpa', label: `GPA ${f.myGpa.trim()} / 4.0`, patch: { myGpa: '' } });
  if (f.language) {
    chips.push({ key: 'language', label: LANGUAGE_LABELS[f.language], patch: { language: '' } });
  }
  for (const v of f.routes) {
    chips.push({
      key: `route-${v}`,
      label: ROUTE_LABELS[v],
      patch: { routes: f.routes.filter((x) => x !== v) },
    });
  }
  if (f.fee) chips.push({ key: 'fee', label: FEE_LABELS[f.fee], patch: { fee: '' } });
  for (const v of f.modes) {
    chips.push({
      key: `mode-${v}`,
      label: MODE_LABELS[v],
      patch: { modes: f.modes.filter((x) => x !== v) },
    });
  }
  for (const v of f.rounds) {
    chips.push({
      key: `rounds-${v}`,
      label: ROUNDS_LABELS[v],
      patch: { rounds: f.rounds.filter((x) => x !== v) },
    });
  }
  if (f.professorHelps) {
    chips.push({ key: 'professor-helps', label: 'Professor contact helps', patch: { professorHelps: false } });
  }
  if (f.hiddenGemOnly) chips.push({ key: 'hidden-gem', label: 'Hidden gems only', patch: { hiddenGemOnly: false } });
  if (!f.includeWatchlist) chips.push({ key: 'watchlist', label: 'Excluding watchlist', patch: { includeWatchlist: true } });
  if (f.autoCheck) {
    chips.push({
      key: 'auto-check',
      label: AUTO_CHECK_LABELS[f.autoCheck] ?? f.autoCheck,
      patch: { autoCheck: '' },
    });
  }

  return chips;
}
