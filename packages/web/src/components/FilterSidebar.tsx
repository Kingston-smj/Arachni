import type { ReactNode } from 'react';
import {
  COVERAGE_KEYS,
  COVERAGE_LABELS,
  COUNTRIES,
  COUNTRY_FLAGS,
  FEE_LABELS,
  FIELDS,
  FIELD_LABELS,
  FUNDER_TYPES,
  FUNDER_TYPE_LABELS,
  FUNDING_TYPES,
  FUNDING_TYPE_LABELS,
  LANGUAGES,
  LANGUAGE_LABELS,
  MODES,
  MODE_LABELS,
  PROGRAMME_TYPES,
  PROGRAMME_TYPE_LABELS,
  ROUTES,
  ROUTE_LABELS,
  ROUNDS,
  ROUNDS_LABELS,
  type CoverageKey,
  type FeeState,
  type Field,
  type FundingType,
  type FunderType,
  type LanguageState,
  type ModeState,
  type Programme,
  type ProgrammeType,
  type Route,
  type RoundsState,
} from '@arachni/schema';
import {
  DEADLINE_WINDOW_OPTIONS,
  LENGTH_LABELS,
  STIPEND_MIN_OPTIONS,
  activeFilterCount,
  countBy,
  toggleInList,
  type LengthBucket,
  type FilterState,
} from '../filters';
import { fieldShort } from '../display';

interface Props {
  filters: FilterState;
  programmes: Programme[];
  onChange: (patch: Partial<FilterState>) => void;
  onReset: () => void;
  onClose?: () => void;
}

function Check({
  label,
  checked,
  onChange,
  count,
  hint,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  count?: number;
  hint?: string;
}) {
  return (
    <label className={`check${count === 0 && !checked ? ' check-empty' : ''}`} title={hint}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="check-box" aria-hidden />
      <span className="check-label">{label}</span>
      {count !== undefined && <span className="check-count">{count}</span>}
    </label>
  );
}

function Section({ title, hint, children, open = false }: { title: string; hint?: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="fsec" open={open}>
      <summary>
        <span>{title}</span>
        {hint && <span className="fsec-hint">{hint}</span>}
      </summary>
      <div className="fsec-body">{children}</div>
    </details>
  );
}

export function FilterSidebar({ filters: f, programmes, onChange, onReset, onClose }: Props) {
  const active = activeFilterCount(f);
  const fieldCounts = countBy(programmes, FIELDS.filter((x) => x !== 'any'), (p) =>
    p.fields.includes('any') ? [...FIELDS.filter((x) => x !== 'any')] : p.fields,
  );
  const countryCounts = new Map<string, number>();
  for (const p of programmes) for (const c of p.countries) countryCounts.set(c, (countryCounts.get(c) ?? 0) + 1);
  const countryCodes = [...countryCounts.keys()].sort((a, b) => (COUNTRIES[a as keyof typeof COUNTRIES] ?? a).localeCompare(COUNTRIES[b as keyof typeof COUNTRIES] ?? b));
  const fundingCounts = countBy(programmes, FUNDING_TYPES, (p) => [p.funding.type]);
  const funderCounts = countBy(programmes, FUNDER_TYPES, (p) => [p.funderType]);
  const routeCounts = countBy(programmes, ROUTES, (p) => [p.mechanics.route]);

  return (
    <aside className="sidebar" aria-label="Filters">
      <div className="sidebar-head">
        <div>
          <p className="eyebrow">Refine</p>
          <h2>Filters {active > 0 && <span className="count-badge">{active}</span>}</h2>
        </div>
        <div className="sidebar-head-actions">
          {active > 0 && (
            <button type="button" className="btn btn-ghost btn-small" onClick={onReset}>
              Reset all
            </button>
          )}
          {onClose && (
            <button type="button" className="btn btn-ghost btn-small sidebar-close" onClick={onClose} aria-label="Close filters">
              Done
            </button>
          )}
        </div>
      </div>

      <Section title="Field" open>
        <div className="field-grid">
          {FIELDS.filter((x) => x !== 'any').map((field) => (
            <Check
              key={field}
              label={fieldShort(field)}
              checked={f.fields.includes(field)}
              count={fieldCounts[field] ?? 0}
              onChange={() => onChange({ fields: toggleInList(f.fields, field as Field) })}
            />
          ))}
        </div>
        <p className="fsec-note">Scheme-wide awards (“any field”) always match a field choice.</p>
      </Section>

      <Section title="Where you’d study" hint={f.countries.length ? `${f.countries.length} selected` : undefined}>
        <div className="country-grid">
          {countryCodes.map((code) => (
            <Check
              key={code}
              label={
                <>
                  <span aria-hidden>{COUNTRY_FLAGS[code as keyof typeof COUNTRY_FLAGS]} </span>
                  {COUNTRIES[code as keyof typeof COUNTRIES] ?? code}
                </>
              }
              checked={f.countries.includes(code)}
              count={countryCounts.get(code) ?? 0}
              onChange={() => onChange({ countries: toggleInList(f.countries, code) })}
            />
          ))}
        </div>
      </Section>

      <Section title="Funding" open>
        <p className="fsec-sub">Funding type</p>
        <div className="stack">
          {FUNDING_TYPES.map((t) => (
            <Check
              key={t}
              label={FUNDING_TYPE_LABELS[t]}
              checked={f.fundingTypes.includes(t)}
              count={fundingCounts[t] ?? 0}
              onChange={() => onChange({ fundingTypes: toggleInList(f.fundingTypes, t as FundingType) })}
            />
          ))}
        </div>
        <p className="fsec-sub">Must cover</p>
        <div className="stack">
          <Check label="Tuition (full or partial)" checked={f.tuitionCovered} onChange={(v) => onChange({ tuitionCovered: v })} />
          {COVERAGE_KEYS.map((key) => (
            <Check
              key={key}
              label={COVERAGE_LABELS[key]}
              checked={f.coverage.includes(key)}
              onChange={() => onChange({ coverage: toggleInList(f.coverage, key as CoverageKey) })}
              hint="Includes ‘partial’ coverage; cash stipends do not count as housing."
            />
          ))}
        </div>
        <p className="fsec-sub">Stipend</p>
        <div className="stack">
          <Check label="Any stipend mentioned (cash or living-cost contribution)" checked={f.stipendAny} onChange={(v) => onChange({ stipendAny: v })} />
        </div>
        <label className="select-row">
          <span>Minimum monthly stipend (approx.)</span>
          <select
            value={f.stipendMinUsd === null ? '' : String(f.stipendMinUsd)}
            onChange={(e) => onChange({ stipendMinUsd: e.target.value === '' ? null : Number(e.target.value) })}
          >
            {STIPEND_MIN_OPTIONS.map((o) => (
              <option key={String(o.value)} value={o.value === null ? '' : String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <p className="fsec-sub">Funder type</p>
        <div className="stack">
          {FUNDER_TYPES.map((t) => (
            <Check
              key={t}
              label={FUNDER_TYPE_LABELS[t]}
              checked={f.funderTypes.includes(t)}
              count={funderCounts[t] ?? 0}
              onChange={() => onChange({ funderTypes: toggleInList(f.funderTypes, t as FunderType) })}
            />
          ))}
        </div>
      </Section>

      <Section title="Route & application fee" open hint="Central vs professor-led">
        <p className="fsec-sub">How you apply</p>
        <div className="stack">
          {ROUTES.map((r) => (
            <Check
              key={r}
              label={ROUTE_LABELS[r]}
              checked={f.routes.includes(r)}
              count={routeCounts[r] ?? 0}
              onChange={() => onChange({ routes: toggleInList(f.routes, r as Route) })}
            />
          ))}
        </div>
        <label className="select-row">
          <span>Application fee</span>
          <select value={f.fee} onChange={(e) => onChange({ fee: e.target.value as '' | FeeState })}>
            <option value="">Any fee status</option>
            {(['free', 'paid', 'varies', 'unknown'] as FeeState[]).map((s) => (
              <option key={s} value={s}>
                {FEE_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <div className="stack">
          <Check label="Professor contact high or medium leverage" checked={f.professorHelps} onChange={(v) => onChange({ professorHelps: v })} />
        </div>
        <p className="fsec-sub">Study mode</p>
        <div className="stack">
          {MODES.map((m) => (
            <Check
              key={m}
              label={MODE_LABELS[m]}
              checked={f.modes.includes(m)}
              onChange={() => onChange({ modes: toggleInList(f.modes, m as ModeState) })}
            />
          ))}
        </div>
        <p className="fsec-sub">Application rounds</p>
        <div className="stack">
          {ROUNDS.map((r) => (
            <Check
              key={r}
              label={ROUNDS_LABELS[r]}
              checked={f.rounds.includes(r)}
              onChange={() => onChange({ rounds: toggleInList(f.rounds, r as RoundsState) })}
            />
          ))}
        </div>
      </Section>

      <Section title="Eligibility for you" hint="Personal fit">
        <div className="stack">
          <Check label="Open to Nigerian citizens" checked={f.nigerianOnly} onChange={(v) => onChange({ nigerianOnly: v })} />
          <Check label="Developing-countries awards only" checked={f.developingOnly} onChange={(v) => onChange({ developingOnly: v })} />
          <Check label="No GRE required (optional counts)" checked={f.noGre} onChange={(v) => onChange({ noGre: v })} />
          <Check label="English test waived or not required" checked={f.englishFlexible} onChange={(v) => onChange({ englishFlexible: v })} />
          <Check label="No work experience required" checked={f.noWorkExp} onChange={(v) => onChange({ noWorkExp: v })} />
        </div>
        <div className="two-inputs">
          <label className="select-row">
            <span>My age</span>
            <input
              type="number"
              min={15}
              max={70}
              inputMode="numeric"
              placeholder="e.g. 24"
              value={f.myAge}
              onChange={(e) => onChange({ myAge: e.target.value })}
            />
          </label>
          <label className="select-row">
            <span>My GPA (on a 4.0 scale)</span>
            <input
              type="number"
              min={0}
              max={4}
              step={0.01}
              inputMode="decimal"
              placeholder="e.g. 3.4"
              value={f.myGpa}
              onChange={(e) => onChange({ myGpa: e.target.value })}
            />
          </label>
        </div>
        <label className="select-row">
          <span>Language of instruction</span>
          <select value={f.language} onChange={(e) => onChange({ language: e.target.value as '' | LanguageState })}>
            <option value="">Any language</option>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
        <p className="fsec-note">Age and GPA hide programmes whose published cap/minimum you would miss.</p>
      </Section>

      <Section title="Length, deadline & fit">
        <p className="fsec-sub">Programme type</p>
        <div className="stack">
          {PROGRAMME_TYPES.map((t) => (
            <Check
              key={t}
              label={PROGRAMME_TYPE_LABELS[t]}
              checked={f.programmeTypes.includes(t)}
              onChange={() => onChange({ programmeTypes: toggleInList(f.programmeTypes, t as ProgrammeType) })}
            />
          ))}
        </div>
        <p className="fsec-sub">Length</p>
        <div className="stack">
          {(Object.keys(LENGTH_LABELS) as LengthBucket[]).map((b) => (
            <Check
              key={b}
              label={LENGTH_LABELS[b]}
              checked={f.lengths.includes(b)}
              onChange={() => onChange({ lengths: toggleInList(f.lengths, b) })}
            />
          ))}
        </div>
        <label className="select-row">
          <span>Deadline</span>
          <select
            value={f.deadlineWithin === null ? '' : String(f.deadlineWithin)}
            onChange={(e) => onChange({ deadlineWithin: e.target.value === '' ? null : Number(e.target.value) })}
          >
            {DEADLINE_WINDOW_OPTIONS.map((o) => (
              <option key={String(o.value)} value={o.value === null ? '' : String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div className="stack">
          <Check label="Hide expired deadlines" checked={f.hideExpired} onChange={(v) => onChange({ hideExpired: v })} />
          <Check label="◆ Hidden gems (low-traction) only" checked={f.hiddenGemOnly} onChange={(v) => onChange({ hiddenGemOnly: v })} />
          <Check label="Include watchlist items" checked={f.includeWatchlist} onChange={(v) => onChange({ includeWatchlist: v })} />
        </div>
        <label className="select-row">
          <span>Auto-check status</span>
          <select value={f.autoCheck} onChange={(e) => onChange({ autoCheck: e.target.value as FilterState['autoCheck'] })}>
            <option value="">Any status</option>
            <option value="ok">Auto-checked only</option>
            <option value="manual">Link OK — verify manually</option>
            <option value="needs_manual">Couldn’t check automatically</option>
          </select>
        </label>
      </Section>
    </aside>
  );
}
