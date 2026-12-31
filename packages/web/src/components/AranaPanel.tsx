import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import {
  ARANA_DISCLAIMER,
  type AranaConfigInfo,
  type AranaEvidence,
  type AranaFind,
  type AranaResponse,
  type AranaVerifyResponse,
} from '../arana-types';
import {
  askArana,
  fetchAranaStatus,
  loadSavedFinds,
  loadTurns,
  newTurnId,
  persistSavedFinds,
  persistTurns,
  toggleSavedFind,
  type AranaTurn,
} from '../arana-client';
import { formatTimestamp } from '../display';

const FIND_EXAMPLES = [
  'Fully funded master’s in Norway for Nigerian students',
  'Robotics master’s in Japan with no application fee',
  'Fully funded AI programmes in Canada for 2027 entry',
];

function engineLabel(engine: AranaConfigInfo['find']): string {
  if (!engine) return 'not configured';
  const name = engine.provider === 'xai' ? 'xAI' : engine.provider === 'gemini' ? 'Gemini' : 'Marin';
  return `${name} (${engine.model})${engine.liveSearch ? ' · live search' : ' · no live search'}`;
}

function EvidenceBlock({ evidence }: { evidence: AranaEvidence[] }) {
  return (
    <div className="arana-evidence-list">
      {evidence.map((ev, index) => (
        <div className="arana-evidence" key={`${ev.url}-${index}`}>
          {ev.url && (
            <a href={ev.url} target="_blank" rel="noreferrer" className="arana-source">
              {ev.url}
            </a>
          )}
          {ev.quote && <blockquote className="arana-quote">“{ev.quote}”</blockquote>}
          <span className="micro">
            {ev.retrievedAt ? `Retrieved ${formatTimestamp(ev.retrievedAt)}` : 'Retrieval time unknown'}
            {ev.page ? ` · p. ${ev.page}` : ''}
            {ev.extractor ? ` · via ${ev.extractor}` : ''}
          </span>
        </div>
      ))}
    </div>
  );
}

function FindCard({
  find,
  saved,
  onToggleSave,
}: {
  find: AranaFind;
  saved: boolean;
  onToggleSave: () => void;
}) {
  return (
    <article className="arana-card">
      <header className="arana-card-head">
        <div>
          <span className="arana-badge">Unverified by Arachni</span>
          <h4>{find.name}</h4>
          <p className="arana-card-sub">
            {[find.university, find.country, find.field].filter(Boolean).join(' · ') || 'Details not stated'}
          </p>
        </div>
        <button type="button" className="btn btn-small" onClick={onToggleSave}>
          {saved ? 'Saved ✓' : 'Save locally'}
        </button>
      </header>

      <dl className="arana-facts">
        <div>
          <dt>Funding</dt>
          <dd>{find.funding ?? 'not stated on source'}</dd>
        </div>
        <div>
          <dt>Deadline</dt>
          <dd>
            {find.deadline ? (
              <>
                {find.deadline.text} <span className="arana-confidence">({find.deadline.confidence})</span>
              </>
            ) : (
              'not stated on source'
            )}
          </dd>
        </div>
        <div>
          <dt>Application fee</dt>
          <dd>{find.fee ?? 'not stated on source'}</dd>
        </div>
        {find.matchReason && (
          <div>
            <dt>Why it matches</dt>
            <dd>{find.matchReason}</dd>
          </div>
        )}
      </dl>

      <div className="arana-official">
        <a href={find.officialUrl} target="_blank" rel="noreferrer">
          Open official page ↗
        </a>
      </div>
      <EvidenceBlock evidence={find.evidence} />
      <p className="arana-disclaimer">{ARANA_DISCLAIMER}</p>
    </article>
  );
}

function VerifyResult({ result }: { result: AranaVerifyResponse }) {
  const verdictLabel =
    result.verdict === 'read'
      ? 'Read from source'
      : result.verdict === 'partial'
        ? 'Partially read from source'
        : 'Could not read source';
  const d = result.details;
  return (
    <article className="arana-card">
      <header className="arana-card-head">
        <div>
          <span className={`arana-badge arana-verdict--${result.verdict}`}>{verdictLabel}</span>
          <h4>{d.name ?? 'Source verification'}</h4>
          <p className="arana-card-sub">
            {[d.university, d.country, d.field].filter(Boolean).join(' · ') || 'Details from the fetched source'}
          </p>
        </div>
      </header>

      {result.verdict !== 'unreadable' && (
        <dl className="arana-facts">
          <div>
            <dt>Funding</dt>
            <dd>{d.funding ?? 'not stated on source'}</dd>
          </div>
          <div>
            <dt>Deadline</dt>
            <dd>
              {d.deadline ? (
                <>
                  {d.deadline.text} <span className="arana-confidence">({d.deadline.confidence})</span>
                </>
              ) : (
                'not stated on source'
              )}
            </dd>
          </div>
          <div>
            <dt>Application fee</dt>
            <dd>{d.fee ?? 'not stated on source'}</dd>
          </div>
        </dl>
      )}

      {d.officialUrl && (
        <div className="arana-official">
          <a href={d.officialUrl} target="_blank" rel="noreferrer">
            Open source page ↗
          </a>
        </div>
      )}
      <EvidenceBlock evidence={result.evidence} />
      {result.notes.length > 0 && (
        <ul className="arana-notes">
          {result.notes.map((note, i) => (
            <li key={i}>{note}</li>
          ))}
        </ul>
      )}
      <p className="arana-disclaimer">{ARANA_DISCLAIMER}</p>
    </article>
  );
}

function ResultView({
  result,
  savedFinds,
  onToggleSave,
}: {
  result: AranaResponse;
  savedFinds: AranaFind[];
  onToggleSave: (find: AranaFind) => void;
}) {
  if (result.mode === 'verify') {
    return (
      <>
        <VerifyResult result={result} />
        <p className="arana-meta-line">
          Checked {formatTimestamp(result.checkedAt)}
          {result.engine ? ` · ${result.engine.provider} (${result.engine.model})` : ' · no model call'}
        </p>
      </>
    );
  }
  return (
    <>
      {result.items.length === 0 ? (
        <p className="arana-empty">No matching opportunities came back. Try a broader request or another country/field.</p>
      ) : (
        <div className="arana-cards">
          {result.items.map((item) => (
            <FindCard
              key={item.id}
              find={item}
              saved={savedFinds.some((x) => x.officialUrl === item.officialUrl)}
              onToggleSave={() => onToggleSave(item)}
            />
          ))}
        </div>
      )}
      {result.notes.length > 0 && (
        <ul className="arana-notes">
          {result.notes.map((note, i) => (
            <li key={i}>{note}</li>
          ))}
        </ul>
      )}
      <p className="arana-meta-line">
        Searched {formatTimestamp(result.searchedAt)} · {result.engine.provider} ({result.engine.model})
        {result.engine.liveSearch ? ' · live web search' : ' · no live search'}
      </p>
    </>
  );
}

export function AranaPanel({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'find' | 'verify'>('find');
  const [query, setQuery] = useState('');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<AranaTurn[]>(() => loadTurns());
  const [savedFinds, setSavedFinds] = useState<AranaFind[]>(() => loadSavedFinds());
  const [status, setStatus] = useState<AranaConfigInfo | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const resultsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchAranaStatus()
      .then((info) => {
        if (!cancelled) setStatus(info);
      })
      .catch((err: unknown) => {
        if (!cancelled) setStatusError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    persistTurns(turns);
  }, [turns]);

  useEffect(() => {
    if (busy) resultsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [busy, turns.length]);

  const canSubmit = useMemo(() => {
    if (busy) return false;
    if (mode === 'find') return query.trim().length > 0;
    return url.trim().length > 0 || text.trim().length > 0;
  }, [busy, mode, query, url, text]);

  const handleToggleSave = (find: AranaFind) => {
    setSavedFinds((prev) => toggleSavedFind(prev, find));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const prompt =
      mode === 'find' ? query.trim() : url.trim() ? url.trim() : 'Pasted page text';
    const turn: AranaTurn = {
      id: newTurnId(),
      mode,
      prompt,
      at: new Date().toISOString(),
    };
    setTurns((prev) => [...prev, turn]);
    setBusy(true);
    try {
      const result = await askArana(
        mode === 'find'
          ? { mode: 'find', query: query.trim() }
          : {
              mode: 'verify',
              ...(url.trim() ? { url: url.trim() } : {}),
              ...(text.trim() ? { text: text.trim() } : {}),
            },
      );
      setTurns((prev) => prev.map((t) => (t.id === turn.id ? { ...t, result } : t)));
      if (mode === 'find') setQuery('');
      else {
        setUrl('');
        setText('');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setTurns((prev) => prev.map((t) => (t.id === turn.id ? { ...t, error: message } : t)));
    } finally {
      setBusy(false);
    }
  };

  const clearHistory = () => {
    setTurns([]);
    persistTurns([]);
  };

  const removeSaved = (find: AranaFind) => {
    setSavedFinds((prev) => {
      const next = prev.filter((item) => item.officialUrl !== find.officialUrl);
      persistSavedFinds(next);
      return next;
    });
  };

  return (
    <Modal
      title="Araña"
      eyebrow="Find & verify external opportunities · not hand-checked by Arachni"
      onClose={onClose}
      wide
      footer={
        <>
          <p className="micro">
            {ARANA_DISCLAIMER} Chats and saved finds stay in this browser’s storage.
          </p>
          <div className="arana-foot-actions">
            <button type="button" className="btn btn-small" onClick={() => setShowSaved((v) => !v)}>
              Saved finds ({savedFinds.length})
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={clearHistory} disabled={turns.length === 0}>
              Clear chat
            </button>
          </div>
        </>
      }
    >
      <div className="arana-panel">
        <p className="modal-intro">
          Ask for opportunities that aren’t on the page, or paste a link/text to check one you found elsewhere. Every answer is a lead, not
          a verified Arachni listing.
        </p>

        <div className="arana-status">
          {statusError && <span className="arana-status-warn">{statusError}</span>}
          {!status && !statusError && <span>Checking configured providers…</span>}
          {status && (
            <>
              <span>
                <strong>Find:</strong> {engineLabel(status.find)}
              </span>
              <span>
                <strong>Verify:</strong> {engineLabel(status.verify)}
              </span>
              {!status.ready && (
                <span className="arana-status-warn">
                  Add keys to <code>packages/web/.env.local</code> (see <code>packages/web/.env.example</code>) and restart{' '}
                  <code>npm run dev</code>.
                </span>
              )}
            </>
          )}
        </div>

        <div className="arana-mode-row">
          <div className="arana-modes" role="tablist" aria-label="Araña mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'find'}
              className={mode === 'find' ? 'is-active' : ''}
              onClick={() => setMode('find')}
            >
              Find opportunities
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'verify'}
              className={mode === 'verify' ? 'is-active' : ''}
              onClick={() => setMode('verify')}
            >
              Verify a source
            </button>
          </div>
        </div>

        <form className="arana-form" onSubmit={submit}>
          {mode === 'find' ? (
            <>
              <label className="arana-label" htmlFor="arana-find-query">
                What opportunity are you looking for?
              </label>
              <textarea
                id="arana-find-query"
                rows={2}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Fully funded master’s in Norway for Nigerian students…"
                disabled={busy}
              />
              <div className="arana-examples">
                {FIND_EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="arana-example"
                    onClick={() => setQuery(example)}
                    disabled={busy}
                  >
                    {example}
                  </button>
                ))}
              </div>
              <div className="arana-submit-row">
                <button type="submit" className="btn btn-primary btn-small" disabled={!canSubmit}>
                  {busy ? 'Searching…' : 'Find opportunities'}
                </button>
                <span className="micro">Searches the live web; results are not cross-checked against Arachni’s dataset.</span>
              </div>
            </>
          ) : (
            <>
              <label className="arana-label" htmlFor="arana-verify-url">
                Official page URL
              </label>
              <input
                id="arana-verify-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://university.edu/scholarship-page"
                disabled={busy}
              />
              <label className="arana-label" htmlFor="arana-verify-text">
                …or paste the page text / PDF text (works when a page can’t be fetched)
              </label>
              <textarea
                id="arana-verify-text"
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the deadline, fee and funding details here…"
                disabled={busy}
              />
              <div className="arana-submit-row">
                <button type="submit" className="btn btn-primary btn-small" disabled={!canSubmit}>
                  {busy ? 'Checking source…' : 'Verify source'}
                </button>
                <span className="micro">Fetches the page and quotes what it actually says. HTML, PDFs and a reader fallback are tried.</span>
              </div>
            </>
          )}
        </form>

        {showSaved && (
          <section className="arana-saved" aria-label="Saved Araña finds">
            <h3>Saved finds (this browser only)</h3>
            {savedFinds.length === 0 ? (
              <p className="arana-empty">Nothing saved yet. Use “Save locally” on any Araña card.</p>
            ) : (
              <div className="arana-cards">
                {savedFinds.map((find) => (
                  <FindCard key={find.officialUrl} find={find} saved onToggleSave={() => removeSaved(find)} />
                ))}
              </div>
            )}
          </section>
        )}

        <section className="arana-turns" aria-label="Araña conversation">
          {turns.length === 0 && !busy && (
            <div className="arana-empty-state">
              <p>
                <strong>Try “Verify a source”</strong> with an unfamiliar link, or ask for more opportunities from a country that isn’t on the page.
              </p>
            </div>
          )}
          {turns.map((turn) => (
            <div className="arana-turn" key={turn.id}>
              <div className="arana-user-msg">
                <span className="arana-user-mode">{turn.mode === 'find' ? 'Find' : 'Verify'}</span>
                <span>{turn.prompt}</span>
              </div>
              <div className="arana-assistant-msg">
                {turn.result && (
                  <ResultView result={turn.result} savedFinds={savedFinds} onToggleSave={handleToggleSave} />
                )}
                {turn.error && <p className="arana-error">{turn.error}</p>}
                {!turn.result && !turn.error && <p className="arana-pending">Araña is working…</p>}
              </div>
            </div>
          ))}
          <div ref={resultsEndRef} />
        </section>
      </div>
    </Modal>
  );
}
