# Arachni — Architecture

Arachni is a static site with no running costs. There is no server, no database and nothing billed per request: a scheduled GitHub Action checks the official pages once a week and commits a JSON file, and a static Vite + React frontend does all filtering, summarising and Excel export in the visitor's browser.

```text
                     weekly GitHub Action (or npm run refresh)
                                     │
   data/curated/programmes.yaml ─────┤ curated facts (edited by people only)
   data/sources.yaml ────────────────┤ robots-aware auto-check + adapters
                                     ▼
                         data/scholarships.json  (committed, versioned)
                                     │
                     Vite build (static assets, no server code)
                                     ▼
                  Cloudflare Workers ──►  browser: filters, sorting,
                                         saved searches (localStorage),
                                         .xlsx export (write-excel-file,
                                         with the route + fee summary)
```

Two rules keep the design simple and the data honest:

1. **People own the facts; adapters may sync verified fields in place.** The hand-curated records remain the baseline and are never deleted or reordered. The weekly check adds evidence next to them. On an explicit `refresh:update` run, successful adapter signals (such as KTH deadlines, results date and nomination stats) safely update matching fields; otherwise disagreements are flagged for review.
2. **Give up gracefully.** A site that blocks bots, publishes no reachable `robots.txt` or changes its markup is recorded as "could not verify", never guessed.

---

## 1. Workspaces

The repository is an npm-workspaces monorepo, TypeScript end to end. Shared compiler settings live in `tsconfig.base.json`, and `npm run check` at the root runs the typecheck and tests of all three packages.

| Package | Responsibility |
| --- | --- |
| `@arachni/schema` (`packages/schema`) | zod schemas and inferred types for curated programmes, the generated dataset, the source registry and source health; enum label maps; helpers (`stipendToUsdMonthly`, `daysUntil`, `formatMoney`, `countryLabel`, `countryFlags`); the dated FX table (`FX_AS_OF`, `USD_PER_UNIT`). The single source of truth for data shape and display labels. |
| `@arachni/scrapers` (`packages/scrapers`) | Loads the registry and the curated records, checks each source politely, parses signals, merges everything and writes `data/scholarships.json`. Exposed as the `refresh` CLI. |
| `@arachni/web` (`packages/web`) | Static SPA (Vite 7, React 19, TypeScript). Imports `../../../data/scholarships.json` at build time, validates it against `DatasetSchema` and bundles it into the site. |

---

## 2. Data files

### 2.1 Curated layer: `data/curated/programmes.yaml`

One YAML list item per programme, holding the hand-verified facts (`id`, `name`, `host`, `funder`, `funderType`, `countries`, `fields`, `level`, `programmeType`, `funding`, `durationMonths`, `durationNote`, `deadline`, `mechanics`, `eligibility`, `professor`, `competition`, `hiddenGem`, `status`, `tags`, `notes`, `links`, `verifiedOn`).

Conventions to keep in mind when editing:

- `countries` is **where you study** (ISO 3166 alpha-2). Joint programmes list several, e.g. JEMARO: `[FR, IT, PL, JP]`.
- `fields` may include `any`, for a scheme-wide programme that matches every field filter.
- `coverage` flags `housing`, `flights`, `insurance`, `researchGrant`, `laptop` use `yes | partial | no | unknown`; `tuition` uses `full | partial | none | unknown`. A cash stipend does **not** count as housing unless housing is explicitly covered.
- `stipend` carries the stated `amount`, `currency`, `period` and a `note`. `usdMonthlyApprox` is left empty here; the merge step computes it from the fixed, dated FX table so the approximate figure is transparent and reproducible.
- `status` is `active` or `watchlist`. Watchlist records are kept for the next cycle but are not currently open; the UI shows them by default with a dashed outline, behind an "include watchlist" toggle.
- `deadline` has `kind` (`fixed | window | rolling | tba`), `opens`, `closes`, a human-readable `label`, `confidence` (`confirmed | reported | tba`) and a `note`. Dates are ISO `YYYY-MM-DD` strings; a `null` `closes` means rolling or not yet announced.
- `mechanics` holds `route` (`central | professor_dependent | institution_nomination | mixed`) with `routeNote`, `separateForm`, `applicationFee` (`state`: `free | paid | varies | unknown`, plus amount, currency and note), `intake`, `rounds` (`fixed | window | rolling`), `mode` (`on-campus | online | hybrid | unknown`) and a `note`.
- `eligibility` covers Nigerian and African eligibility, developing-country-only rules, minimum GPA (value and scale), English test, GRE, work experience, age cap, language of instruction and free-text notes.
- `professor` holds `useful` (`high | medium | low | not_useful | not_needed`), a `note`, and `labs[]` (`name`, optional `url`, optional `note`), so a reader can go straight to a target lab.
- `links.official` is the primary source and `links.apply` an optional direct application URL. `verifiedOn` is the date a person last checked the record; it is the date shown on cards.
- `level` is `masters | phd | both` (defaulting to `masters`). The current dataset contains master's records only.

### 2.2 Source registry: `data/sources.yaml`

One entry per official page Arachni watches. Top-level settings are `userAgent`, `requestTimeoutMs` (20 s) and `minDelayMsBetweenRequests` (600 ms in this repository; the schema default is 800 ms). Each source has `id`, `programmeId`, `url`, `adapter`, an optional `fallbackUrl` (an alternative page to open when the main one cannot be checked), `enabled` and `note`.

`refresh` validates the registry before touching the network. Duplicate ids, a `programmeId` that does not exist, an unknown `adapter`, or a curated programme with no source entry are all hard errors.

### 2.3 Dataset: `data/scholarships.json`

The generated output, shaped as `{ meta, programmes, sources }` and validated against `DatasetSchema` by the schema tests and again when the web app builds. It is committed to git, so every build is deterministic and each weekly run leaves a reviewable diff.

`meta` records `generatedAt`, `schemaVersion` (`0.1.0`), `recordCount`, `sourceCount`, `sourcesAutoParsed`, `sourcesLinkOk`, `sourcesNeedManual`, `reviewCount` and `fxAsOf`.

---

## 3. The weekly check (`@arachni/scrapers`)

One run of the refresh pipeline:

```text
load registry + curated records (zod) → validate cross-references
→ check each source in turn (or reuse previous results offline)
→ merge with curated records → write data/scholarships.json
```

The dataset file is written once, at the very end, so a run that fails on validation or on the network leaves the previous file untouched.

### 3.1 Fetcher and robots policy: `src/fetch.ts`, `src/runner.ts`

Every source goes through the same gate:

1. Fetch `robots.txt` for the source's origin (cached per origin for the run) and decide:
   - `2xx`: apply its rules to the bot token `ArachniBot`.
   - `404` / `410`: allowed (no robots file).
   - `401` / `403` or unreachable/`5xx`: rules unavailable; try the page anyway as a single verification read.
   - When rules explicitly disallow the path, first try an equivalent URL shape (trailing slash, query, `http`/`https`, `www`/bare host) that the same `robots.txt` allows.
2. Fetch the page (or `fallbackUrl` if the primary response is unusable) with an honest, identifying `User-Agent`, following redirects, with a 20 s timeout and one polite retry for transient failures. If robots disallows the page and no allowed equivalent works, make one verification GET anyway and record `robotsAllowed: false`.
3. Read at most 3 MB of HTML, strip `script`/`style`/`noscript`/`template`/`svg`, and hand the page to the adapter.

Requests are made one at a time with `minDelayMsBetweenRequests` between them. There is no browser impersonation, no headless browser, no cookies or logins, no CAPTCHA or proxy bypass. Robots blocks are reported via `robotsAllowed` and the notes rather than always forcing a `blocked` status.

Non-2xx responses are classified by `classifyHttp`:

| Response | Status |
| --- | --- |
| `2xx` | Continue to the adapter. |
| `401`, `403`, `407`, `412`, `429`, `451`, `999` | `blocked` |
| `404`, `410` | `broken` |
| Anything else (`5xx` and other unusual codes) | `error` |

Network failures, timeouts and unreadable bodies are `error`.

### 3.2 Adapters: `src/adapters/`

An adapter receives the fetched HTML together with a cheerio instance (`$`), the visible page text and the source entry, and returns **signals**: parsed `opens`/`closes` dates, simple `facts` (e.g. `applicationsOpen: false`) and a short `evidence` snippet quoted from the page. If the text it expects is missing, it throws `ParseError`, which the runner turns into a `manual` status.

| Adapter | Programme | What it extracts |
| --- | --- | --- |
| `unoosa-pnst` | PNST Fellowship (Kyutech) | Application-open banner and the "accepted until" close date. |
| `kaist-timeline` | KAIST Scholarship | The next "Fall YYYY entry" open and close dates from the graduate admissions timeline. |
| `acu-qecs` | Queen Elizabeth Commonwealth Scholarships | The "applications open/close" paragraph for the current cycle. |
| `kth-scholarship` | KTH Scholarship | Opens, closes and results dates, and the nomination statistic. |
| `skoltech-admissions` | Skoltech | Application period status and the next-start year hint. |
| `link-only` | All remaining sources | No parser. The runner only confirms the link is reachable. |

Each adapter has an HTML fixture in `packages/scrapers/test/fixtures/`, so a parser change can be tested without the network. Shared date parsing in `adapters/dates.ts` handles day-first ("31 January 2027") and month-first formats, including ranges.

Having a parser does not guarantee a result on any given week: the site may block bots, change its markup or be unreachable, and that is recorded as a status rather than treated as a bug. In the dataset generated on 2026-12-30, 3 sources were auto-parsed (`ok`), 19 were reachable without a parser (`manual`) and 11 were blocked. Check `meta` in the dataset for the current tally.

### 3.3 Source health

Each source produces a `SourceHealth` record in the dataset: `sourceId`, `programmeId`, `programmeName`, `url`, optional `fallbackUrl`, `mode` (`parse | link-only`), `adapter`, `status`, `httpStatus`, `finalUrl`, `linkAlive`, `robotsAllowed`, `checkedAt`, `durationMs`, `notes`, `signals` and `deadlineDrift`.

| Status | Meaning |
| --- | --- |
| `ok` | Fetched (preferably robots-allowed) and the adapter found the expected signals. |
| `manual` | Link reachable, but there is no parser, the parser found nothing (`ParseError`), or it crashed. A person should read the page. |
| `blocked` | The page answered 401/403/407/412/429/451/999, or no verification read could be made. |
| `broken` | The page answered 404 or 410. |
| `error` | Network failure, timeout, unreadable body or an unusual HTTP status. |
| `skipped` | Offline refresh with no previous result to reuse. (Disabled sources, and sources excluded with `--only=`, produce no record at all.) |

`NEEDS_MANUAL_ATTENTION = ['blocked', 'broken', 'error', 'skipped']` drives the `sourcesNeedManual` count in `meta` and the to-review list the CLI prints at the end of a run. These statuses are for maintainers; the public UI does not show them (see section 5.3).

### 3.4 Merge: `src/merge.ts`

`mergeDataset(curated, checks, { now })` builds the final dataset:

- Curated facts are copied through untouched.
- Each programme gets a `verification` object for maintainers: the best status across its sources by rank (`ok` < `manual` < `error` < `broken` < `blocked` < `skipped`), `lastChecked`, `linkAlive`, `deadlineDrift` and the list of `sourceIds`.
- **Deadline drift:** if an `ok` check parsed an `opens` or `closes` date that differs from the curated one, the check and the programme are flagged `deadlineDrift` and counted in `meta.reviewCount`. During an `updateCurated` refresh those dates are first synced in place so the final dataset has no stale drift; a normal refresh leaves the curated date untouched for a person to decide.
- `stipendToUsdMonthly` fills `usdMonthlyApprox` from the fixed FX table (`FX_AS_OF`).

### 3.5 Offline mode and the CLI

`--offline` reuses the previous `data/scholarships.json` health entries for each enabled source and marks a source with no previous entry `skipped`. It needs no network and is the quick way to validate a curated or schema edit. A live refresh takes about one to two minutes because of the polite delay and timeouts.

The CLI (`src/index.ts`, run with `tsx`) accepts `--offline`, `--update-curated`, `--only=id1,id2` (check just those sources) and `--quiet`. `--update-curated` runs `syncCuratedYaml` against successful adapter checks before merging: scalar fields are edited in place in `data/curated/programmes.yaml`, `verifiedOn` is refreshed only for changed records, and the result must still satisfy the schema with the same entry count and id order. KTH sync also updates the deadline window label, results-announced note, and nomination summary/rate. After writing the dataset the CLI prints the sources that need manual attention and any deadline drift.

---

## 4. Frontend: `packages/web`

A React 19 SPA built with Vite, with `base: './'` so the build works from any static path. There is no router and no runtime fetch: the dataset is bundled at build time, and a dataset that fails validation breaks the build instead of rendering broken cards.

### 4.1 Modules

| File | Role |
| --- | --- |
| `src/data.ts` | Imports and validates `data/scholarships.json`; exports the typed `dataset`. |
| `src/filters.ts` | `FilterState`, defaults, sort options, `matchesFilters`, `filterProgrammes`, `sortProgrammes`, `summariseQuery`, `describeSearch`, `activeFilterCount`, `toggleInList`. Pure functions, fully unit-tested. |
| `src/display.ts` | Presentation helpers: deadline tone and wording (`deadlineInfo`), funding-type tone, short field labels, the plain-language query sentence (`describeQuery`), date and timestamp formatting. |
| `src/active-filter-chips.ts` | Builds one removable chip per active filter value, in the order the sidebar presents them. |
| `src/saved-searches.ts` | `SavedSearch` model, `localStorage` persistence (`arachni.saved-searches.v1`, up to 40), `sanitizeFilters` for untrusted stored JSON, `makeSavedSearch`, `addSavedSearch` (replaces a same-named search). |
| `src/export-xlsx.ts` | `RESULT_COLUMNS`, `buildResultRows`, `excelSheetName` (31-character sanitise and de-duplicate), the two workbook builders and the browser download functions. |
| `src/theme.ts` | `useTheme` hook: light, dark or follow-system, stored in `localStorage` under `arachni-theme`. |
| `src/App.tsx` | State, derived results and summary, layout, modals and the toast. |
| `src/components/` | `FilterSidebar`, `ResultCard`, `SavedSearchesPanel`, `Glossary`, `Modal`, `Icons`. |
| `src/styles.css` | The warm-paper design system with a dark theme, responsive layout, no external fonts or requests. |
| `src/assets/` | `logo.svg` and `logo-dark.svg`. |
| `public/` | Favicons (light and dark), app icons and `site.webmanifest`. |
| `index.html` | A small inline script applies the stored theme before first paint so the page does not flash. |

### 4.2 Filtering and the query summary

`matchesFilters` is AND across dimensions and OR within list dimensions (except `fields`, where a programme's `any` matches any selected field). The rules that are easy to get wrong:

- Text `q` is split into tokens, and every token must appear in the programme's searchable text (name, host, funder, fields, notes, tags, lab names, route and fee notes).
- Coverage filters treat **partial as covered** for housing, flights, insurance, research grant and laptop. `tuitionCovered` requires `full` or `partial`. `unknown` never counts as covered.
- `stipendMinUsd` compares against the approximate USD per month and excludes one-off or non-monthly amounts.
- `deadlineWithin` looks only at open, dated deadlines; `hideExpired` hides records whose close date has passed.
- Age and GPA inputs apply only when filled in. A programme with no cap passes; age filters out applicants at or above the cap; GPA is entered on a 4.0 scale and each programme's minimum is normalised to 4.0 before comparison.
- `professorHelps` matches `professor.useful` in `low | medium | high`; `hiddenGemOnly` matches the curated flag.
- `includeWatchlist` defaults to **on**, so nothing is hidden by surprise.

Sorting: deadline (soonest open first, then expired, then undated), hidden gems first, stipend high to low, or name A–Z.

`summariseQuery(results, total, now)` returns `shown`, `total`, counts for every route and every fee state (zeros included) and the nearest open deadline. `App` uses `shown` and `nearestDeadline` in the results bar and the rest goes into the Excel `Query summary` sheet. Route and fee are also shown on every card, and they are filter sections in the sidebar.

### 4.3 What the UI shows about freshness

The UI deliberately shows dates, not check machinery:

- The intro shows the programme count, the active and watchlist counts and the dataset's last-updated time.
- Every card's source line reads `Facts checked <date> · official source`, using the human `verifiedOn` date.
- The footer repeats the last-updated time and the FX table date.

The technical check state (`verification`, `SourceHealth`, HTTP codes, robots decisions, parser evidence and the manual-attention list) stays in the dataset for maintainers and the CLI. It is not rendered.

### 4.4 Saved searches and export

A saved search stores the filter state, a name (generated from the filters unless the user gives one), a timestamp and the result count at the time of saving. Everything lives in `localStorage` only: there are no accounts and no syncing. `SavedSearchesPanel` saves, loads, deletes and exports saved searches.

Workbooks are built in the browser with `write-excel-file/browser`:

- **Current results:** a `Results` sheet (one row per programme, 54 columns covering funding, deadline, eligibility, route, fee, professor leverage, labs and links) and a `Query summary` sheet.
- **Saved searches:** a `Saved searches` overview sheet and one results sheet per selected search.

Sheet names are sanitised for Excel (31 characters, no `[]:*?/\`, unique). The header row is frozen and auto-filter ranges are passed explicitly (`{ from, to }`), because `autoFilter: true` cannot infer the column count when `columns` only carries widths. Results are recomputed against the current dataset at export time.

### 4.5 Theme

The app follows the system light or dark preference by default and remembers an explicit choice. `index.html` sets `data-theme` on `<html>` before the app loads, `App.tsx` keeps the favicon in step with the theme, and the logo swaps between `logo.svg` and `logo-dark.svg`.

---

## 5. Tests and quality gates

| Test file | Covers |
| --- | --- |
| `packages/schema/test/helpers.test.ts` | Stipend conversion, date arithmetic, labels and flags; validates every curated record in `data/curated/programmes.yaml` and the built `data/scholarships.json` against their schemas. |
| `packages/scrapers/test/adapters.test.ts` | Each adapter against saved HTML fixtures, including the `ParseError` path. |
| `packages/scrapers/test/merge.test.ts` | Merge precedence, deadline drift, programmes with no check results, HTTP classification and date parsing. |
| `packages/web/test/filters.test.ts` | Filter semantics against the real dataset, sorting, `summariseQuery` always reporting every route and fee state, saved-search sanitisation. |
| `packages/web/test/export.test.ts` | The column contract, row counts and labels, sheet names and the auto-filter range. |

`npm run check` runs the typecheck and all tests across the workspaces. The refresh workflow runs it before updating the dataset, so run it locally before pushing UI or scraper changes. Because the schema tests read the real data files, a bad curated edit fails the tests before it reaches the site.

---

## 6. CI/CD and hosting

**`.github/workflows/refresh.yml`** runs every Monday at 04:17 UTC and on manual dispatch. It installs dependencies with `npm ci` on Node 24, runs `npm run check`, then `npm run refresh:update`, and commits `data/scholarships.json` and non-destructively synced updates to `data/curated/programmes.yaml` on `main` if either changed. The workflow clones the repository with plain `git` instead of `actions/checkout`, because this repository uses the SHA-256 object format, which `actions/checkout` does not support yet. The weekly commit also keeps scheduled workflows from being disabled by GitHub's 60-day inactivity rule.

**Hosting** is Cloudflare Workers serving static assets from the free tier, through Workers Builds connected to the GitHub repository. On every push to `main` (including the weekly dataset commit) Cloudflare runs `npm run build` and deploys `packages/web/dist` with `npx wrangler deploy`, using the settings in `wrangler.jsonc` (Worker name `arachni-web`). No Cloudflare API tokens are stored in GitHub, and there are no runtime bindings or paid services.

---

## 7. Design decisions

- **Static-first.** I did not want to pay for, or babysit, a live scraper API. A static site costs nothing, has no outage surface, and the dataset is auditable in git. The trade-off is weekly rather than real-time freshness, which is why every card shows when its facts were last checked.
- **Curated facts plus signals.** Scrapers are brittle and misread pages. I keep the facts human-owned and let the machines supply evidence and flag drift, rather than letting a parser overwrite a deadline.
- **Robots-aware, not robot-wall-paranoid.** I prefer `robots.txt`-allowed URLs and never impersonate a browser, but I allow one low-volume verification read when `robots.txt` refuses access or disallows a page, since Arachni only checks official pages and does not redirect their traffic.
- **No backend, no accounts.** Saved searches live in the browser, and the Excel export is the way to move them between devices.
- **Master's only, Nigeria-eligible, engineering and technology focus.** That is the scope of the first dataset. PhD records are not included.
- **Left for later:** shareable filter URLs, `.ics` deadline export, email or Telegram digests, per-country or per-field pages, and any form of application intermediation.

---

## 8. How to extend

- **New programme:** add a record to `data/curated/programmes.yaml` that satisfies `CuratedProgrammeSchema`, add a source to `data/sources.yaml` (at least `adapter: link-only`), run `npm run refresh:offline` to validate, then `npm run refresh` for a live check.
- **New parser:** implement an adapter in `packages/scrapers/src/adapters/` and export it from `adapters/index.ts`, add an HTML fixture and a test in `packages/scrapers/test/`, and point a source at it. An adapter should prefer pages that `robots.txt` allows (the runner handles equivalent/fallback/verification reads) and must throw `ParseError` when its expected text is absent.
- **New filter:** add the key to `FilterState`, `DEFAULT_FILTERS`, `activeFilterCount` and `matchesFilters` in `packages/web/src/filters.ts` (and to `sanitizeFilters` if it should survive storage), wire the control in `FilterSidebar.tsx` and cover it in `packages/web/test/filters.test.ts`. Add a chip in `active-filter-chips.ts` if it should be removable.
- **New export column:** add an entry to `RESULT_COLUMNS` in `packages/web/src/export-xlsx.ts`; the results sheets pick it up automatically.
