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
  countryLabel,
  formatMoney,
  type Programme,
  type SourceHealth,
  type TriState,
  type TuitionState,
} from '@arachni/schema';
import { autoCheckTone, deadlineInfo, fieldShort, formatDate, formatTimestamp, type DeadlineInfo } from '../display';
import { ExternalIcon } from './Icons';

const TRI_ICON: Record<TriState, string> = { yes: '✓', partial: '◐', no: '✗', unknown: '?' };
const TUITION_ICON: Record<TuitionState, string> = { full: '✓', partial: '◐', none: '✗', unknown: '?' };

type ProfessorHelp = Programme['professor']['useful'];

const PROF_SHORT: Record<ProfessorHelp, string> = {
  high: 'High leverage',
  medium: 'Medium leverage',
  low: 'Low leverage',
  not_useful: 'Not useful',
  not_needed: 'Not needed',
};

function deadlineToneClass(info: DeadlineInfo): string {
  if (info.days === null || info.days < 0) return 'deadline-muted';
  if (info.days <= 1) return 'deadline-critical';
  if (info.days <= 14) return 'deadline-caution';
  return '';
}

function coverageTone(state: TriState | TuitionState): string {
  if (state === 'yes' || state === 'full') return 'cov-ok';
  if (state === 'partial') return 'cov-partial';
  if (state === 'no' || state === 'none') return 'cov-no';
  return 'cov-unknown';
}

function CoverageItem({ label, state, icon }: { label: string; state: TriState | TuitionState; icon: string }) {
  const text =
    state === 'yes'
      ? 'Yes'
      : state === 'partial'
        ? 'Partial'
        : state === 'no'
          ? 'No'
          : state === 'full'
            ? 'Full'
            : state === 'none'
              ? 'No'
              : 'Unknown';
  return (
    <div className={`cov ${coverageTone(state)}`} title={`${label}: ${text}`}>
      <span className="cov-icon" aria-hidden>
        {icon}
      </span>
      <span className="cov-label">{label}</span>
      <span className="cov-value">{text}</span>
    </div>
  );
}

interface Constraint {
  label: string;
  value: string;
  tone?: 'positive' | 'caution';
}

function EligChip({ label, value, tone }: Constraint) {
  return (
    <span className={`elig-chip${tone ? ` elig-chip--${tone}` : ''}`}>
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
  const typeLabel =
    p.programmeType === 'research'
      ? 'Research master’s'
      : p.programmeType === 'taught'
        ? 'Taught master’s'
        : PROGRAMME_TYPE_LABELS[p.programmeType];

  const constraints: Constraint[] = [];
  if (el.nigerian !== 'yes') {
    constraints.push({
      label: 'Nigerian citizens',
      value: el.nigerian === 'no' ? 'Not eligible' : 'Check page',
      tone: 'caution',
    });
  }
  if (el.developingOnly === 'yes') constraints.push({ label: 'Target', value: 'Developing countries only' });
  if (el.ageCapYears !== null) constraints.push({ label: 'Age cap', value: `Under ${el.ageCapYears}` });
  if (gpa) constraints.push({ label: 'Min GPA', value: gpa });
  if (el.englishTest === 'required') {
    constraints.push({ label: 'English test', value: ENGLISH_TEST_LABELS[el.englishTest], tone: 'caution' });
  } else if (el.englishTest === 'waiver_possible') {
    constraints.push({ label: 'English test', value: ENGLISH_TEST_LABELS[el.englishTest], tone: 'positive' });
  } else if (el.englishTest === 'unknown') {
    constraints.push({ label: 'English test', value: 'Policy not stated' });
  }
  if (el.gre === 'required') {
    constraints.push({ label: 'GRE', value: GRE_LABELS[el.gre], tone: 'caution' });
  } else if (el.gre === 'optional') {
    constraints.push({ label: 'GRE', value: GRE_LABELS[el.gre] });
  }
  if (el.workExperience === 'required') {
    constraints.push({ label: 'Work experience', value: WORK_EXPERIENCE_LABELS[el.workExperience], tone: 'caution' });
  } else if (el.workExperience === 'preferred') {
    constraints.push({ label: 'Work experience', value: WORK_EXPERIENCE_LABELS[el.workExperience] });
  }
  if (el.language !== 'english') {
    constraints.push({ label: 'Language', value: LANGUAGE_LABELS[el.language] });
  }

  const deadlineTone = deadlineToneClass(info);
  const isWatchlist = p.status === 'watchlist';

  return (
    <article
      className={`card${isWatchlist ? ' card-watchlist' : ''}`}
      id={`p-${p.id}`}
      aria-labelledby={`title-${p.id}`}
    >
      <header className="card-head">
        <div className="card-title">
          <p className="card-kicker">
            {countryLabel(p.countries)}
            <span className="sep" aria-hidden>
              ·
            </span>
            {typeLabel}
            {p.fields.length > 0 && (
              <>
                <span className="sep" aria-hidden>
                  ·
                </span>
                {p.fields.map(fieldShort).join(' / ')}
              </>
            )}
          </p>
          <h3 id={`title-${p.id}`}>
            <a href={p.links.official} target="_blank" rel="noopener noreferrer">
              {p.name}
            </a>
          </h3>
          <p className="card-host">{p.host}</p>
          <p className="card-funder">
            Funded by {p.funder} · {FUNDER_TYPE_LABELS[p.funderType]}
          </p>
        </div>
        <div className={`deadline ${deadlineTone}`}>
          <span className="deadline-count">{info.text}</span>
          {p.deadline.closes ? (
            <span className="deadline-date">Closes {formatDate(p.deadline.closes)}</span>
          ) : (
            <span className="deadline-date">{p.deadline.label}</span>
          )}
          {p.deadline.closes && <span className="deadline-label">{p.deadline.label}</span>}
        </div>
      </header>

      <dl className="facts">
        <div className="fact">
          <dt>Funding</dt>
          <dd>{FUNDING_TYPE_LABELS[p.funding.type]}</dd>
        </div>
        <div className="fact">
          <dt>How to apply</dt>
          <dd>{ROUTE_LABELS[me.route]}</dd>
        </div>
        <div className="fact">
          <dt>Application fee</dt>
          <dd>{FEE_LABELS[fee.state]}</dd>
        </div>
        <div className="fact">
          <dt>Professor contact</dt>
          <dd>{PROF_SHORT[p.professor.useful]}</dd>
        </div>
      </dl>

      <div className="card-summary">
        <p>{p.funding.summary}</p>
        {me.routeNote && <p className="card-route-note">{me.routeNote}</p>}
      </div>

      <div className="card-tags">
        {p.hiddenGem && (
          <span
            className="tag"
            title="Hidden gem / low-traction: fewer applicants or a less-known funding route — a realistic shot, not just a prestige pick."
          >
            ◆ Hidden gem · low-traction
          </span>
        )}
        {isWatchlist && (
          <span
            className="tag"
            title="Watchlist: closed for this cycle or not a realistic route yet — kept so you can plan ahead."
          >
            Watchlist · {PROGRAMME_STATUS_LABELS[p.status]}
          </span>
        )}
        {p.competition !== 'unknown' && <span className="tag">{COMPETITION_LABELS[p.competition]}</span>}
      </div>

      {(drifted || manualSources.length > 0) && (
        <div className="card-alerts">
          {drifted && (
            <p className="card-alert">
              <span>
                <strong>Needs review</strong> — the deadline differs on the official page; the curated date above is unchanged.
              </span>
            </p>
          )}
          {manualSources.length > 0 && (
            <p className="card-alert">
              <span>
                <strong>Couldn’t auto-check this page</strong> — facts are from the curator’s last check. Confirm on the official page.
              </span>
              <a href={manualLink} target="_blank" rel="noopener noreferrer">
                Open source <ExternalIcon />
              </a>
            </p>
          )}
        </div>
      )}

      <div className="card-actions">
        <a className="btn btn-primary" href={p.links.official} target="_blank" rel="noopener noreferrer">
          Official page <ExternalIcon />
        </a>
        {p.links.apply && (
          <a className="btn" href={p.links.apply} target="_blank" rel="noopener noreferrer">
            Apply page <ExternalIcon />
          </a>
        )}
      </div>

      <details className="card-details">
        <summary>
          <span>Show details</span>
          <span className="details-hint">Funding breakdown, eligibility, professor contact, verification</span>
        </summary>
        <div className="details-grid">
          <div className="details-col">
            <section className="detail-section">
              <h4>How to apply</h4>
              <p className="block-text">{me.routeNote}</p>
              {fee.note && (
                <p className="block-note">
                  <strong>Fee note:</strong> {fee.note}
                </p>
              )}
              <dl className="kv">
                <div className="kv-row">
                  <dt>Separate scholarship form</dt>
                  <dd>{me.separateForm === 'yes' ? 'Yes' : me.separateForm === 'no' ? 'No' : 'Unknown'}</dd>
                </div>
                <div className="kv-row">
                  <dt>Intake</dt>
                  <dd>{me.intake}</dd>
                </div>
                <div className="kv-row">
                  <dt>Rounds</dt>
                  <dd>{ROUNDS_LABELS[me.rounds]}</dd>
                </div>
                <div className="kv-row">
                  <dt>Study mode</dt>
                  <dd>{MODE_LABELS[me.mode]}</dd>
                </div>
                <div className="kv-row">
                  <dt>Length</dt>
                  <dd>{p.durationNote || (p.durationMonths ? `${p.durationMonths} months` : 'Length varies')}</dd>
                </div>
              </dl>
              {me.note && <p className="block-note">{me.note}</p>}
            </section>

            <section className="detail-section">
              <h4>Funding details</h4>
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
                  <CoverageItem
                    key={key}
                    label={COVERAGE_LABELS[key]}
                    state={p.funding.coverage[key]}
                    icon={TRI_ICON[p.funding.coverage[key]]}
                  />
                ))}
              </div>
              <p className="micro">
                Tuition: {TUITION_LABELS[p.funding.coverage.tuition]}. Cash stipends are not counted as housing; “unknown” means the official
                page did not say.
              </p>
            </section>

            <section className="detail-section">
              <h4>Who can apply</h4>
              {constraints.length > 0 ? (
                <div className="elig-grid">
                  {constraints.map((c) => (
                    <EligChip key={`${c.label}-${c.value}`} {...c} />
                  ))}
                </div>
              ) : (
                <p className="block-text">Open to Nigerian applicants with no additional published caps.</p>
              )}
              {el.notes && <p className="block-text">{el.notes}</p>}
            </section>

            {(p.notes || p.tags.length > 0) && (
              <section className="detail-section">
                <h4>Arachni note &amp; tags</h4>
                {p.notes && <p className="block-text">{p.notes}</p>}
                {p.tags.length > 0 && (
                  <p className="tags">
                    {p.tags.map((t) => (
                      <span key={t} className="tag">
                        #{t}
                      </span>
                    ))}
                  </p>
                )}
              </section>
            )}
          </div>

          <div className="details-col">
            <section className="detail-section">
              <h4>Professor contact</h4>
              <p className="prof-verdict">
                <span className={`tag ${p.professor.useful === 'high' ? 'tag--accent' : ''}`}>
                  {PROFESSOR_HELP_LABELS[p.professor.useful]}
                </span>
              </p>
              {p.professor.note && <p className="block-text">{p.professor.note}</p>}
              {p.professor.labs.length > 0 && (
                <>
                  <p className="labs-heading">Target labs</p>
                  <ul className="lab-list">
                    {p.professor.labs.map((lab) => (
                      <li key={lab.name}>
                        {lab.url ? (
                          <a href={lab.url} target="_blank" rel="noopener noreferrer">
                            {lab.name} <ExternalIcon />
                          </a>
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

            <section className="detail-section">
              <h4>Source &amp; freshness</h4>
              <p className="verify-line">
                <span className={`tag ${autoCheckTone(ver.autoCheckStatus)}`}>{SOURCE_STATUS_LABELS[ver.autoCheckStatus]}</span>
              </p>
              <p className="micro">
                Facts checked {formatDate(p.verifiedOn)} · official source · auto-checked {formatTimestamp(ver.lastChecked)}
              </p>
              {ver.deadlineDrift && drifted && (
                <div className="alert">
                  <strong>Needs review — deadline differs on the official page.</strong>{' '}
                  {drifted.signals?.closes
                    ? `The auto-check saw a close date of ${formatDate(drifted.signals.closes)}`
                    : 'The auto-check saw a different deadline'}
                  {drifted.signals?.evidence ? <> (“{drifted.signals.evidence}”)</> : null}. The curated date above has not been overwritten.
                </div>
              )}
              {manualSources.length > 0 && (
                <div className="alert">
                  <strong>Couldn’t verify this page automatically.</strong> {manualSources[0]!.notes}
                  <div className="alert-actions">
                    <a className="btn btn-small" href={manualLink} target="_blank" rel="noopener noreferrer">
                      Open manually <ExternalIcon />
                    </a>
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
            </section>
          </div>
        </div>
      </details>
    </article>
  );
}
