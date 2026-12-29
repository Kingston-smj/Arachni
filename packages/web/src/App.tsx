import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NEEDS_MANUAL_ATTENTION } from '@arachni/schema';
import { dataset } from './data';
import {
  DEFAULT_FILTERS,
  SORT_OPTIONS,
  activeFilterCount,
  filterProgrammes,
  sortProgrammes,
  summariseQuery,
  type FilterState,
  type SortKey,
} from './filters';
import {
  exportCurrentResultsToXlsx,
  exportSavedSearchesToXlsx,
  type SavedSearchExport,
} from './export-xlsx';
import {
  addSavedSearch,
  loadSavedSearches,
  makeSavedSearch,
  persistSavedSearches,
  sanitizeFilters,
  type SavedSearch,
} from './saved-searches';
import { describeQuery, formatDate, formatTimestamp } from './display';
import { activeFilterChips } from './active-filter-chips';
import { useTheme } from './theme';
import logoLightUrl from './assets/logo.svg';
import logoDarkUrl from './assets/logo-dark.svg';
import { FilterSidebar } from './components/FilterSidebar';
import { ResultCard } from './components/ResultCard';
import { HealthPanel } from './components/HealthPanel';
import { SavedSearchesPanel } from './components/SavedSearchesPanel';
import { Glossary } from './components/Glossary';
import { CloseIcon, MonitorIcon, MoonIcon, SearchIcon, SunIcon } from './components/Icons';

interface Toast {
  message: string;
  tone: 'ok' | 'warn';
}

export default function App() {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortKey>('deadline');
  const [now] = useState(() => new Date());
  const [saved, setSaved] = useState<SavedSearch[]>(() => loadSavedSearches());
  const [mobileFilters, setMobileFilters] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [exportingCurrent, setExportingCurrent] = useState(false);
  const [exportingSaved, setExportingSaved] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | null>(null);
  const { preference, setPreference } = useTheme();

  const meta = dataset.meta;
  const activeCount = activeFilterCount(filters);
  const chips = useMemo(() => activeFilterChips(filters), [filters]);

  const results = useMemo(
    () => sortProgrammes(filterProgrammes(dataset.programmes, filters, now), sort, now),
    [filters, sort, now],
  );
  const summary = useMemo(() => summariseQuery(results, dataset.programmes.length, now), [results, now]);
  const manualSources = useMemo(() => dataset.sources.filter((s) => NEEDS_MANUAL_ATTENTION.includes(s.status)), []);
  const activeProgrammes = useMemo(() => dataset.programmes.filter((p) => p.status === 'active').length, []);
  const watchlistProgrammes = dataset.programmes.length - activeProgrammes;
  const latestVerified = useMemo(() => {
    const latest = dataset.programmes.map((p) => p.verifiedOn).sort().at(-1);
    return latest ? formatDate(latest) : formatTimestamp(meta.generatedAt);
  }, [meta.generatedAt]);

  const notify = useCallback((message: string, tone: Toast['tone'] = 'ok') => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
  }, []);

  // Keep the browser-tab icon in step with the app's light/dark theme.
  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) return;
    const syncFavicon = () => {
      icon.href = document.documentElement.dataset.theme === 'dark' ? './favicon-dark.svg' : './favicon.svg';
    };
    syncFavicon();
    const observer = new MutationObserver(syncFavicon);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  const patchFilters = useCallback((patch: Partial<FilterState>) => {
    setFilters((f) => ({ ...f, ...patch }));
  }, []);

  const scrollToResults = useCallback(() => {
    document.getElementById('results-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const scrollToProgramme = useCallback((id: string) => {
    document.getElementById(`p-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS });
    notify('Filters cleared.');
  }, [notify]);

  const showManualInResults = useCallback(() => {
    setFilters((f) => ({ ...f, autoCheck: 'needs_manual', includeWatchlist: true, hideExpired: false }));
    setMobileFilters(false);
    scrollToResults();
  }, [scrollToResults]);

  const saveCurrent = useCallback(
    (name?: string) => {
      const search = makeSavedSearch(filters, results.length, name);
      setSaved((prev) => {
        const next = addSavedSearch(prev, search);
        persistSavedSearches(next);
        return next;
      });
      notify(`Saved ${search.name}. Export it any time from Saved searches.`);
    },
    [filters, results.length, notify],
  );

  const loadSearch = useCallback(
    (search: SavedSearch) => {
      setFilters({ ...sanitizeFilters(search.filters) });
      setShowSaved(false);
      scrollToResults();
      notify(`Loaded ${search.name}.`);
    },
    [notify, scrollToResults],
  );

  const deleteSearch = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.filter((s) => s.id !== id);
      persistSavedSearches(next);
      return next;
    });
  }, []);

  const exportCurrent = useCallback(async () => {
    if (!results.length) return;
    setExportingCurrent(true);
    try {
      const file = await exportCurrentResultsToXlsx(results, summary, { now, dataset, filters });
      notify(`Downloaded ${file} (${results.length} programmes + query summary).`);
    } catch (err) {
      notify(`Export failed: ${err instanceof Error ? err.message : String(err)}`, 'warn');
    } finally {
      setExportingCurrent(false);
    }
  }, [results, summary, now, filters, notify]);

  const exportSaved = useCallback(
    async (ids: string[]) => {
      if (!ids.length) return;
      setExportingSaved(true);
      try {
        const picks: SavedSearchExport[] = [];
        for (const id of ids) {
          const s = saved.find((x) => x.id === id);
          if (!s) continue;
          const f = sanitizeFilters(s.filters);
          picks.push({
            name: s.name,
            createdAt: s.createdAt,
            filters: f,
            programmes: sortProgrammes(filterProgrammes(dataset.programmes, f, now), 'deadline', now),
          });
        }
        const file = await exportSavedSearchesToXlsx(picks, dataset, now);
        notify(`Downloaded ${file} (${picks.length} saved ${picks.length === 1 ? 'search' : 'searches'}).`);
        setShowSaved(false);
      } catch (err) {
        notify(`Export failed: ${err instanceof Error ? err.message : String(err)}`, 'warn');
      } finally {
        setExportingSaved(false);
      }
    },
    [saved, now, notify],
  );

  const nearest = summary.nearestDeadline;

  return (
    <div className="app" id="top">
      <header className="masthead">
        <div className="masthead-inner">
          <a className="brand" href="#top" aria-label="Arachni — back to top">
            <img className="logo logo-light" src={logoLightUrl} alt="" width={36} height={36} />
            <img className="logo logo-dark" src={logoDarkUrl} alt="" width={36} height={36} />
            <span className="brand-word">Arachni</span>
          </a>
          <div className="masthead-tools">
            <div className="theme-toggle" role="group" aria-label="Colour theme">
              <button
                type="button"
                className={`theme-btn${preference === 'light' ? ' is-active' : ''}`}
                aria-pressed={preference === 'light'}
                aria-label="Light theme"
                title="Light theme"
                onClick={() => setPreference('light')}
              >
                <SunIcon />
              </button>
              <button
                type="button"
                className={`theme-btn${preference === 'dark' ? ' is-active' : ''}`}
                aria-pressed={preference === 'dark'}
                aria-label="Dark theme"
                title="Dark theme"
                onClick={() => setPreference('dark')}
              >
                <MoonIcon />
              </button>
              <button
                type="button"
                className={`theme-btn${preference === 'system' ? ' is-active' : ''}`}
                aria-pressed={preference === 'system'}
                aria-label="Match system theme"
                title="Match system theme"
                onClick={() => setPreference('system')}
              >
                <MonitorIcon />
              </button>
            </div>
            <nav className="top-nav" aria-label="Tools">
              <button type="button" onClick={() => setShowSaved(true)}>
                Saved searches{saved.length > 0 && <span className="nav-count">{saved.length}</span>}
              </button>
              <button type="button" onClick={() => setShowGlossary(true)}>
                Glossary
              </button>
              <button type="button" className={manualSources.length > 0 ? 'nav-warn' : undefined} onClick={() => setShowHealth(true)}>
                Manual-check list
                {manualSources.length > 0 && <span className="nav-count nav-count-warn">{manualSources.length}</span>}
              </button>
            </nav>
          </div>
        </div>
      </header>

      <section className="page-intro">
        <div className="page-intro-inner">
          <h1>
            Fully funded master’s programmes, <em>with the route and fee spelled out.</em>
          </h1>
          <p className="page-intro-sub">
            Masters awards each showing how you apply, what it
            costs, whether a professor helps, and how fresh the official page is. 
            No account, no tracking, no cost.
          </p>
          <p className="page-meta">
            <span>
              <strong>{meta.recordCount}</strong> programmes
            </span>
            <span aria-hidden className="sep">
              ·
            </span>
            <span>
              <strong>{activeProgrammes}</strong> active · <strong>{watchlistProgrammes}</strong> watchlist
            </span>
            <span aria-hidden className="sep">
              ·
            </span>
            <span>
              Last auto-check <strong>{formatTimestamp(meta.generatedAt)}</strong>
            </span>
            <span aria-hidden className="sep">
              ·
            </span>
            <span>
              <strong>{meta.sourcesAutoParsed}</strong> auto-parsed · <strong>{meta.sourcesLinkOk}</strong> link OK ·{' '}
              <strong>{meta.sourcesNeedManual}</strong> manual
            </span>
          </p>
        </div>
      </section>

      {manualSources.length > 0 && !bannerDismissed && (
        <div className="notice" role="status">
          <div className="notice-inner">
            <span className="notice-icon" aria-hidden="true">
              !
            </span>
            <p>
              <strong>
                {manualSources.length} of {meta.sourceCount} official pages couldn’t be checked automatically this week.
              </strong>{' '}
              Facts are from the curator’s last check ({latestVerified}) — open those pages yourself before you apply.
            </p>
            <div className="notice-actions">
              <button type="button" className="btn btn-small" onClick={() => setShowHealth(true)}>
                See list
              </button>
              <button type="button" className="btn btn-small btn-ghost" onClick={showManualInResults}>
                Show in results
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss notice"
              >
                <CloseIcon />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="layout" id="results-top">
        <div className={`sidebar-wrap${mobileFilters ? ' open' : ''}`}>
          <FilterSidebar
            filters={filters}
            programmes={dataset.programmes}
            onChange={patchFilters}
            onReset={resetFilters}
            onClose={mobileFilters ? () => setMobileFilters(false) : undefined}
          />
        </div>
        {mobileFilters && <div className="sidebar-scrim" role="presentation" onMouseDown={() => setMobileFilters(false)} />}

        <main className="content">
          <div className="search-row">
            <div className="search-box">
              <span className="search-icon" aria-hidden="true">
                <SearchIcon />
              </span>
              <input
                type="search"
                value={filters.q}
                onChange={(e) => patchFilters({ q: e.target.value })}
                placeholder="Search programme, country, funder, lab or professor…"
                aria-label="Search programmes"
              />
              {filters.q && (
                <button type="button" className="clear-q" onClick={() => patchFilters({ q: '' })}>
                  Clear
                </button>
              )}
            </div>
            <button type="button" className="btn btn-small mobile-filter-btn" onClick={() => setMobileFilters(true)}>
              Filters{activeCount > 0 && <span className="count-badge">{activeCount}</span>}
            </button>
          </div>

          <section className="results-bar" aria-label="Results summary and controls">
            <div className="results-head">
              <div>
                <h2 className="results-title" aria-live="polite">
                  {summary.shown === 0
                    ? 'No programmes match'
                    : `${summary.shown} ${summary.shown === 1 ? 'programme' : 'programmes'}`}
                </h2>
                <p className="results-query">{describeQuery(filters, summary.shown, summary.total)}</p>
              </div>
              {nearest && (
                <button
                  type="button"
                  className="nearest"
                  onClick={() => scrollToProgramme(nearest.id)}
                  title={`Jump to ${nearest.name}`}
                >
                  <span className="nearest-label">Nearest deadline</span>
                  <span className="nearest-value">
                    {formatDate(nearest.date)} ·{' '}
                    {nearest.days === 0 ? 'today' : nearest.days === 1 ? 'tomorrow' : `in ${nearest.days} days`}
                  </span>
                  <span className="nearest-name">{nearest.name}</span>
                </button>
              )}
            </div>

            {chips.length > 0 && (
              <div className="active-filters" aria-label="Active filters">
                {chips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className="filter-chip"
                    onClick={() => patchFilters(chip.patch)}
                    aria-label={`Remove filter: ${chip.label}`}
                  >
                    {chip.label}
                    <CloseIcon />
                  </button>
                ))}
                <button type="button" className="clear-filters" onClick={resetFilters}>
                  Clear all
                </button>
              </div>
            )}

            <div className="results-actions">
              <label className="sort-row">
                <span>Sort</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label.replace(/^Sort: /, '')}
                    </option>
                  ))}
                </select>
              </label>
              <div className="toolbar-actions">
                <button type="button" className="btn btn-small" onClick={() => saveCurrent()} disabled={results.length === 0}>
                  Save search
                </button>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={exportCurrent}
                  disabled={results.length === 0 || exportingCurrent}
                >
                  {exportingCurrent ? 'Building .xlsx…' : 'Export .xlsx'}
                </button>
              </div>
            </div>
          </section>

          {results.length === 0 ? (
            <div className="empty">
              <h3>Nothing matches all of those filters.</h3>
              <p>
                Try widening the deadline window, clearing the search box, or resetting the filters. Some programmes closed for 2027 and sit on
                the watchlist.
              </p>
              <div className="link-row">
                <button type="button" className="btn" onClick={resetFilters}>
                  Reset all filters
                </button>
                {filters.autoCheck === 'needs_manual' && (
                  <button type="button" className="btn btn-ghost" onClick={() => patchFilters({ autoCheck: '', includeWatchlist: true })}>
                    Show all programmes again
                  </button>
                )}
              </div>
            </div>
          ) : (
            <ol className="cards" aria-label="Programmes">
              {results.map((p) => (
                <li key={p.id}>
                  <ResultCard p={p} now={now} sources={dataset.sources} />
                </li>
              ))}
            </ol>
          )}

          <footer className="page-foot">
            <div>
              <p>
                <strong>Curated by hand, checked weekly in the open.</strong> Arachni is a signpost, not an intermediary: always apply through
                the official page. No affiliate links, no paid placements.
              </p>
            </div>
            <div className="foot-meta">
              <p>
                Dataset refreshed {formatTimestamp(meta.generatedAt)} · schema v{meta.schemaVersion} · FX rates as of {meta.fxAsOf}.
              </p>
              <div className="link-row">
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowGlossary(true)}>
                  Open glossary
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowHealth(true)}>
                  Manual-check list ({manualSources.length})
                </button>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {showHealth && <HealthPanel dataset={dataset} onClose={() => setShowHealth(false)} onShowInResults={showManualInResults} />}
      {showSaved && (
        <SavedSearchesPanel
          saved={saved}
          filters={filters}
          currentCount={results.length}
          exporting={exportingSaved}
          onSave={(name) => saveCurrent(name)}
          onLoad={loadSearch}
          onDelete={deleteSearch}
          onExport={exportSaved}
          onClose={() => setShowSaved(false)}
        />
      )}
      {showGlossary && <Glossary onClose={() => setShowGlossary(false)} />}

      <div className={`toast${toast ? ' show' : ''}${toast?.tone === 'warn' ? ' toast-warn' : ''}`} role="status" aria-live="polite">
        {toast?.message}
      </div>
    </div>
  );
}
