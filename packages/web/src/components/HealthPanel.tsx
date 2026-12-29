import {
  NEEDS_MANUAL_ATTENTION,
  SOURCE_STATUS_LABELS,
  type Dataset,
  type SourceHealth,
} from '@arachni/schema';
import { autoCheckTone, formatTimestamp } from '../display';
import { Modal } from './Modal';
import { ExternalIcon } from './Icons';

interface Props {
  dataset: Dataset;
  onClose: () => void;
  onShowInResults: () => void;
}

function manualLink(s: SourceHealth): string {
  return s.fallbackUrl ?? s.url;
}

function SourceRow({ s }: { s: SourceHealth }) {
  return (
    <li className="src-row">
      <div className="src-main">
        <div className="src-title">
          <strong>{s.programmeName}</strong>
          <span className={`tag ${autoCheckTone(s.status)}`}>{SOURCE_STATUS_LABELS[s.status]}</span>
          {s.httpStatus !== null && <span className="src-http">HTTP {s.httpStatus}</span>}
          {s.deadlineDrift && <span className="tag tag--caution">Deadline drift — needs review</span>}
        </div>
        <p className="src-note">{s.notes}</p>
        {s.signals?.evidence && (
          <p className="evidence">
            <span className="evidence-k">Evidence seen on page</span>
            <span className="evidence-v">{s.signals.evidence}</span>
          </p>
        )}
        {s.signals?.facts && Object.keys(s.signals.facts).length > 0 && (
          <p className="src-facts">
            {Object.entries(s.signals.facts)
              .filter(([, v]) => v !== null && v !== '')
              .map(([k, v]) => `${k}: ${String(v)}`)
              .join(' · ')}
          </p>
        )}
      </div>
      <div className="src-actions">
        <a className="btn btn-small" href={s.url} target="_blank" rel="noopener noreferrer">
          {NEEDS_MANUAL_ATTENTION.includes(s.status) ? 'Open page' : 'Open source'} <ExternalIcon />
        </a>
        {s.fallbackUrl && (
          <a className="btn btn-small btn-caution" href={s.fallbackUrl} target="_blank" rel="noopener noreferrer">
            Alternative page <ExternalIcon />
          </a>
        )}
      </div>
    </li>
  );
}

export function HealthPanel({ dataset, onClose, onShowInResults }: Props) {
  const manual = dataset.sources.filter((s) => NEEDS_MANUAL_ATTENTION.includes(s.status));
  const flagged = dataset.sources.filter((s) => !NEEDS_MANUAL_ATTENTION.includes(s.status) && (s.status === 'ok' || s.deadlineDrift));
  const linkOk = dataset.sources.filter((s) => s.status === 'manual');
  const meta = dataset.meta;

  return (
    <Modal
      eyebrow="Auto-update health"
      title={`${manual.length} of ${meta.sourceCount} official pages need a human look`}
      onClose={onClose}
      wide
      footer={
        <>
          <p className="micro">
            Last refresh {formatTimestamp(meta.generatedAt)} · {meta.sourcesAutoParsed} pages parsed automatically · {meta.sourcesLinkOk} links live
            (facts curated) · {meta.sourcesNeedManual} need manual attention · FX rates as of {meta.fxAsOf}.
          </p>
          <div className="link-row">
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                onShowInResults();
                onClose();
              }}
            >
              Show these in results
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      }
    >
      <p className="modal-intro">
        Every week Arachni asks each official page for its dates, politely and with the bot clearly identified. Some sites refuse automated
        visitors (bot protection, <code>robots.txt</code>) or are unreachable. Arachni never tries to get around that — it records the reason
        here and leaves the curated facts untouched. <strong>Open those pages yourself</strong> to confirm the deadline before you apply.
      </p>

      <h3 className="src-heading">Couldn’t be checked automatically · open manually ({manual.length})</h3>
      <ul className="src-list">
        {manual.map((s) => (
          <SourceRow key={s.sourceId} s={s} />
        ))}
      </ul>

      {flagged.length > 0 && (
        <>
          <h3 className="src-heading">Checked with a parser this cycle ({flagged.length})</h3>
          <ul className="src-list">
            {flagged.map((s) => (
              <SourceRow key={s.sourceId} s={s} />
            ))}
          </ul>
        </>
      )}

      {linkOk.length > 0 && (
        <>
          <h3 className="src-heading">Link is live, facts are curated ({linkOk.length})</h3>
          <ul className="src-list src-list-compact">
            {linkOk.map((s) => (
              <li key={s.sourceId} className="src-row src-row-compact">
                <div className="src-main">
                  <div className="src-title">
                    <strong>{s.programmeName}</strong>
                    <span className={`tag ${autoCheckTone(s.status)}`}>{SOURCE_STATUS_LABELS[s.status]}</span>
                    {s.httpStatus !== null && <span className="src-http">HTTP {s.httpStatus}</span>}
                  </div>
                  <p className="src-note">{s.notes}</p>
                </div>
                <div className="src-actions">
                  <a className="btn btn-small btn-ghost" href={manualLink(s)} target="_blank" rel="noopener noreferrer">
                    Open page <ExternalIcon />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
