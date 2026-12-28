import {
  COMPETITION_LABELS,
  COVERAGE_KEYS,
  COVERAGE_LABELS,
  DEADLINE_CONFIDENCE_LABELS,
  ENGLISH_TEST_LABELS,
  FEE_LABELS,
  FUNDER_TYPE_LABELS,
  FUNDING_TYPE_LABELS,
  GRE_LABELS,
  LANGUAGE_LABELS,
  MODE_LABELS,
  NEEDS_MANUAL_ATTENTION,
  PROGRAMME_STATUS_LABELS,
  PROGRAMME_TYPE_LABELS,
  PROFESSOR_HELP_LABELS,
  ROUTE_LABELS,
  ROUNDS_LABELS,
  SOURCE_STATUS_LABELS,
  TUITION_LABELS,
  WORK_EXPERIENCE_LABELS,
  countryFlags,
  countryLabel,
  formatMoney,
  type Programme,
  type SourceHealth,
  type TriState,
  type TuitionState,
} from '@arachni/schema';
import { autoCheckTone, deadlineInfo, fieldShort, formatDate, formatTimestamp, fundingTone } from '../display';

const TRI_ICON: Record<TriState, string> = { yes: '✓', partial: '◐', no: '✗', unknown: '?' };
const TUITION_ICON: Record<TuitionState, string> = { full: '✓', partial: '◐', none: '✗', unknown: '?' };

function CoverageItem({ label, state, icon }: { label: string; state: TriState | TuitionState; icon: string }) {
  const text = state === 'yes' ? 'Yes' : state === 'partial' ? 'Partial' : state === 'no' ? 'No' : state === 'full' ? 'Full' : state === 'none' ? 'No' : 'Unknown';
  return (
    <div className={`cov cov-${state}`} title={`${label}: ${text}`}>
      <span className="cov-icon" aria-hidden>
        {icon}
      </span>
      <span className="cov-label">{label}</span>
      <span className="cov-value">{text}</span>
    </div>
  );
}

function EligChip({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <span className={`elig-chip${ok === true ? ' elig-ok' : ok === false ? ' elig-warn' : ''}`}>
      <span className="elig-k">{label}</span>
      <span className="elig-v">{value}</span>
    </span>
  );
}

export function ResultCard({ p, now, sources }: { p: Programme; now: Date; sources: SourceHealth[] }) {
  const info = deadlineInfo(p, now);
  const fee = p.mechanics.applicationFee;
  const stipend = p.funding.stipend;
  const el = p.eligibility;
  const me = p.mechanics;
  const ver = p.verification;
  const relevant = sources.filter((s) => ver.sourceIds.includes(s.sourceId));
  const manualSources = relevant.filter((s) => NEEDS_MANUAL_ATTENTION.includes(s.status));
  const manualLink = manualSources[0]?.fallbackUrl ?? manualSources[0]?.url ?? p.links.official;
  const parsed = relevant.find((s) => s.status === 'ok' && s.signals?.evidence);
  const drifted = relevant.find((s) => s.deadlineDrift);

  const stipendLine =
    stipend.amount !== null && stipend.currency
      ? `${formatMoney(stipend.amount, stipend.currency)}${stipend.period === 'month' ? ' / month' : stipend.period === 'year' ? ' / year' : ' one-off'}${stipend.usdMonthlyApprox !== null ? ` (≈ US$${stipend.usdMonthlyApprox.toLocaleString('en')} / month)` : ''}`
      : null;

  const gpa = el.minGpa ? `${el.minGpa.value} / ${el.minGpa.scale}` : null;
  const ageOk = el.ageCapYears === null ? undefined : true;

  return (
    <article className={`card${p.status === 'watchlist' ? ' card-watchlist' : ''}`} id={`p-${p.id}`} aria-labelledby={`title-${p.id}`}>
      <header className="card-head">
        <div className="card-title">
          <p className="card-country">
            <span aria-hidden className="flags">{countryFlags(p.countries)}</span> {countryLabel(p.countries)}
            <span className="dot">·</span> {p.programmeType === 'research' ? 'Research master\u2019s' : p.programmeType === 'taught' ? 'Taught master\u2019s' : PROGRAMME_TYPE_LABELS[p.programmeType]}
          </p>
          <h3 id={`title-${p.id}`}>
            <a href={p.links.official} target="_blank" rel="noopener noreferrer">{p.name}</a>
          </h3>
          <p className="card-host">{p.host}</p>
          <p className="card-funder">Funded by {p.funder} · {FUNDER_TYPE_LABELS[p.funderType]}</p>
        </div>
        <div className={`deadline deadline-${info.tone}`}>
          <span className="deadline-count">{info.text}</span>
          {p.deadline.closes ? (
            <span className="deadline-date">Closes {formatDate(p.deadline.closes)}</span>
          ) : (
            <span className="deadline-date">{p.deadline.label}</span>
          )}
          {p.deadline.closes && <span className="deadline-label">{p.deadline.label}</span>}
        </div>
      </header>

      <div className="pill-row">
        <span className={`pill pill-strong ${fundingTone(p.funding.type)}`}>{FUNDING_TYPE_LABELS[p.funding.type]}</span>
        <span className="pill pill-plain">{PROGRAMME_TYPE_LABELS[p.programmeType]}</span>
        {p.fields.map((f) => (
          <span key={f} className="pill pill-field">{fieldShort(f)}</span>
        ))}
        {p.hiddenGem && (
          <span className="pill pill-gem" title="Hidden gem / low-traction: fewer applicants or a less-known funding route — a realistic shot, not just a prestige pick.">
            ◆ Hidden gem · low-traction
          </span>
        )}
        <span className={`pill pill-comp pill-comp-${p.competition}`}>Competition: {COMPETITION_LABELS[p.competition]}</span>
        {p.status === 'watchlist' && (
          <span className="pill pill-watch" title="Watchlist: closed for this cycle or not a realistic route yet — kept so you can plan ahead.">
            Watchlist · {PROGRAMME_STATUS_LABELS[p.status]}
          </span>
        )}
        <span className={`pill ${autoCheckTone(ver.autoCheckStatus)}`} title={SOURCE_STATUS_LABELS[ver.autoCheckStatus]}>
          {ver.autoCheckStatus === 'ok' ? 'Auto-checked' : SOURCE_STATUS_LABELS[ver.autoCheckStatus]}
        </span>
      </div>

      <div className="card-body">
        <div className="card-main">
          <section className="block block-route" aria-label="How to apply">
            <h4>How to apply</h4>
            <div className="callout-row">
              <span className={`callout callout-route route-${me.route}`}>
                <span className="callout-k">Route</span>
                <span className="callout-v">{ROUTE_LABELS[me.route]}</span>
              </span>
              <span className={`callout callout-fee fee-${fee.state}`}>
                <span className="callout-k">Application fee</span>
                <span className="callout-v">{FEE_LABELS[fee.state]}</span>
              </span>
              <span className="callout callout-soft">
                <span className="callout-k">Separate scholarship form</span>
                <span className="callout-v">{me.separateForm === 'yes' ? 'Yes' : me.separateForm === 'no' ? 'No' : 'Unknown'}</span>
              </span>
            </div>
            <p className="block-text">{me.routeNote}</p>
            {fee.note && <p className="block-note"><strong>Fee:</strong> {fee.note}</p>}
            <p className="meta-line">
              Intake <strong>{me.intake}</strong> · {ROUNDS_LABELS[me.rounds]} rounds · {MODE_LABELS[me.mode]} · {p.durationNote || (p.durationMonths ? `${p.durationMonths} months` : 'Length varies')}
            </p>
            {me.note && <p className="block-note">{me.note}</p>}
          </section>

          <section className="block" aria-label="Funding">
            <h4>Funding</h4>
            <p className="funding-summary">{p.funding.summary}</p>
            {stipendLine && (
              <p className="stipend-line">
                <strong>Stipend:</strong> {stipendLine}
                {stipend.note ? ` — ${stipend.note}` : ''}
              </p>
            )}
            {!stipendLine && stipend.note && (
              <p className="stipend-line">
                <strong>Stipend:</strong> {stipend.note}
              </p>
            )}
            {p.funding.note && <p className="block-note">{p.funding.note}</p>}
            <div className="coverage-grid">
              <CoverageItem label="Tuition" state={p.funding.coverage.tuition} icon={TUITION_ICON[p.funding.coverage.tuition]} />
              {COVERAGE_KEYS.map((key) => (
                <CoverageItem key={key} label={COVERAGE_LABELS[key]} state={p.funding.coverage[key]} icon={TRI_ICON[p.funding.coverage[key]]} />
              ))}
            </div>
            <p className="micro">Tuition: {TUITION_LABELS[p.funding.coverage.tuition]}. Cash stipends are not counted as housing; “unknown” means the official page did not say.</p>
          </section>

          <section className="block" aria-label="Eligibility">
            <h4>Who can apply</h4>
            <div className="elig-grid">
              <EligChip label="Nigerian" value={el.nigerian === 'yes' ? 'Eligible' : el.nigerian === 'no' ? 'Not eligible' : 'Check'} ok={el.nigerian === 'yes' ? true : el.nigerian === 'no' ? false : undefined} />
              {el.developingOnly === 'yes' && <EligChip label="Target" value="Developing countries only" />}
              {el.ageCapYears !== null && <EligChip label="Age cap" value={`Under ${el.ageCapYears}`} ok={ageOk} />}
              {gpa && <EligChip label="Min GPA" value={gpa} />}
              <EligChip label="English test" value={ENGLISH_TEST_LABELS[el.englishTest]} ok={el.englishTest === 'required' ? false : el.englishTest === 'waiver_possible' || el.englishTest === 'not_required' ? true : undefined} />
              <EligChip label="GRE" value={GRE_LABELS[el.gre]} ok={el.gre === 'required' ? false : el.gre === 'not_required' || el.gre === 'optional' ? true : undefined} />
              <EligChip label="Work experience" value={WORK_EXPERIENCE_LABELS[el.workExperience]} ok={el.workExperience === 'required' ? false : el.workExperience === 'not_required' ? true : undefined} />
              <EligChip label="Language" value={LANGUAGE_LABELS[el.language]} />
            </div>
            {el.notes && <p className="block-text">{el.notes}</p>}
          </section>
        </div>

        <aside className="card-side">
          <section className={`block professor-block prof-block-${p.professor.useful}`} aria-label="Professor contact">
            <h4>Professor contact</h4>
            <p className="prof-verdict">
              <span className={`pill prof-pill prof-${p.professor.useful}`}>{PROFESSOR_HELP_LABELS[p.professor.useful]}</span>
            </p>
            {p.professor.note && <p className="block-text">{p.professor.note}</p>}
            {p.professor.labs.length > 0 && (
              <>
                <p className="labs-heading">Target labs</p>
                <ul className="lab-list">
                  {p.professor.labs.map((lab) => (
                    <li key={lab.name}>
                      {lab.url ? (
                        <a href={lab.url} target="_blank" rel="noopener noreferrer">{lab.name} ↗</a>
                      ) : (
                        <span>{lab.name}</span>
                      )}
                      {lab.note && <span className="lab-note"> — {lab.note}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="block verify-block" aria-label="Verification">
            <h4>Source &amp; freshness</h4>
            <p className="verify-line">
              <span className={`pill ${autoCheckTone(ver.autoCheckStatus)}`}>{SOURCE_STATUS_LABELS[ver.autoCheckStatus]}</span>
            </p>
            <p className="micro">
              Facts checked {formatDate(p.verifiedOn)} · official source · auto-checked {formatTimestamp(ver.lastChecked)}
            </p>
            {ver.deadlineDrift && drifted && (
              <div className="alert alert-amber">
                <strong>Needs review — deadline differs on the official page.</strong>{' '}
                {drifted.signals?.closes ? `The auto-check saw a close date of ${formatDate(drifted.signals.closes)}` : 'The auto-check saw a different deadline'}
                {drifted.signals?.evidence ? <> (“{drifted.signals.evidence}”)</> : null}. The curated date above has not been overwritten.
              </div>
            )}
            {manualSources.length > 0 && (
              <div className="alert alert-amber">
                <strong>Couldn’t verify this page automatically.</strong> {manualSources[0]!.notes}
                <div className="alert-actions">
                  <a className="btn btn-small btn-amber" href={manualLink} target="_blank" rel="noopener noreferrer">Open manually ↗</a>
                  <span className="micro">Facts shown are from the curator’s last check — confirm the deadline on the official page.</span>
                </div>
              </div>
            )}
            {parsed?.signals?.evidence && (
              <div className="evidence">
                <span className="evidence-k">Latest auto-check evidence</span>
                <span className="evidence-v">{parsed.signals.evidence}</span>
              </div>
            )}
            {p.deadline.note && (
              <p className="block-note">
                <strong>Deadline note ({DEADLINE_CONFIDENCE_LABELS[p.deadline.confidence].toLowerCase()}):</strong> {p.deadline.note}
              </p>
            )}
            <div className="link-row">
              <a className="btn btn-small" href={p.links.official} target="_blank" rel="noopener noreferrer">Official page ↗</a>
              {p.links.apply && (
                <a className="btn btn-small btn-ghost" href={p.links.apply} target="_blank" rel="noopener noreferrer">Apply page ↗</a>
              )}
            </div>
          </section>
        </aside>
      </div>

      {p.notes && (
        <footer className="card-foot">
          <p><strong>Arachni note:</strong> {p.notes}</p>
          {p.tags.length > 0 && (
            <p className="tags">{p.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</p>
          )}
        </footer>
      )}
    </article>
  );
}
