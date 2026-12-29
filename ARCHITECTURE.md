# Arachni — Architecture

Arachni is a **static-first, zero-running-cost** scholarship radar. There is no server, no database and no per-request cost: a scheduled GitHub Actions job refreshes a JSON file, commits it, and a static frontend (Vite + React) does all filtering, summarising and Excel export in the visitor's browser.

```text
                     weekly GitHub Action (or npm run refresh)
                                     │
   data/curated/programmes.yaml ─────┤ curated facts (humans only)
   data/sources.yaml ────────────────┤ robots-aware auto-check + adapters
                                     ▼
                         data/scholarships.json  (committed, versioned)
                                     │
                     Vite build (static assets, no server code)
                                     ▼
                  Cloudflare Workers ──►  browser: filters, query summary,
                                         saved searches (localStorage),
                                         .xlsx export (write-excel-file)
```

Nothing in the auto-check path can rewrite curated facts. Signals and conflicts are stored alongside the curated record; conflicts surface as **"needs review"**.

---

## 1. Workspaces

npm workspaces monorepo, TypeScript end-to-end.

| Package | Responsibility |
| --- | --- |
| `@arachni/schema` (`packages/schema`) | zod schemas and inferred types for curated programmes, the generated dataset, the source registry and source health; enum label maps; helpers (`stipendToUsdMonthly`, `daysUntil`, `formatMoney`, `countryLabel`, `countryFlags`). Single source of truth for data shape and display labels. |
| `@arachni/scrapers` (`packages/scrapers`) | Source registry loader, robots-aware fetcher, adapters, merge step, offline support, CLI (`npm run refresh`). Produces `data/scholarships.json`. |
| `@arachni/web` (`packages/web`) | Static SPA (Vite 7, React 19, TypeScript). Imports `../../../data/scholarships.json` at build time, validates it with `DatasetSchema`, and ships it as part of the bundle. |

Shared compiler settings live in `tsconfig.base.json`; `npm run check` runs typecheck + tests across all workspaces.

---

## 2. Data layers

### 2.1 Curated layer — `data/curated/programmes.yaml`

Hand-verified facts for each programme, one YAML list item per record (`id`, `name`, `host`, `funder`, `funderType`, `countries`, `fields`, `funding`, `programmeType`, `durationMonths`, `deadline`, `mechanics`, `eligibility`, `professor`, `hiddenGem`, `competition`, `status`, `links`, `notes`, `tags`, `verifiedOn`).

Conventions worth knowing:

- `countries` are **where you study** (ISO-3166 alpha-2, arrays for joint programmes, e.g. JEMARO `[FR, IT, PL, JP]`).
- `fields` may include `any`, meaning a scheme-wide programme that matches every field filter.
- Coverage flags `housing`, `flights`, `insurance`, `researchGrant`, `laptop` use `yes | partial | no | unknown`; `tuition` uses `full | partial | none | unknown`. A cash stipend is **not** counted as housing unless housing is explicitly covered.
- Stipends carry the stated `amount`, `currency`, `period` and a `note`; `usdMonthlyApprox` is computed at merge time from a fixed, dated FX table (`FX_AS_OF` in the schema package) so the approximate figure is transparent and reproducible.
- `status` is `active` or `watchlist` (watchlist = kept for the next cycle but not currently open; hidden behind an "include watchlist" toggle that defaults on, marked visually).
- `mechanics` holds `route` (`central | professor_dependent | institution_nomination | mixed`), `routeNote`, `separateForm`, `applicationFee` (`free | paid | varies | unknown`, amount/currency, note), `intake`, `rounds` (`fixed | rolling | varies | unknown`) and `mode` (`on_campus | online | hybrid | unknown`).
- `eligibility` covers Nigerian and African eligibility, developing-country-only rules, minimum GPA (value + scale), English test, GRE, work experience, age cap, language of instruction, free-text notes.
- `professor` holds `useful` (`not_needed | not_useful | low | medium | high`), `note`, and `labs[]` (`name`, optional `url`, optional `note`) so the user can go straight to a target lab.
- `links.official` is the primary source; `links.apply` is an optional direct application URL. `verifiedOn` is the human verification date shown on cards. Alternative/fallback URLs for manual opening live on the source registry entry (`fallbackUrl`).
- Dates are quoted ISO strings (`YYYY-MM-DD`). A `null` closes date means rolling / TBA.

### 2.2 Source registry — `data/sources.yaml`

One entry per primary page Arachni watches. Top-level settings: `userAgent`, `requestTimeoutMs`, `minDelayMsBetweenRequests`; then `sources[]` with `id`, `programmeId`, `url`, `adapter`, optional `fallbackUrl`, `note`, `enabled`.

`refresh` validates the registry before touching the network: duplicate ids, unknown `programmeId`, unknown `adapter`, and curated programmes without any source entry are hard errors.

### 2.3 Adapters — `packages/scrapers/src/adapters/`

Each parsing adapter receives fetched HTML (and a small context object) and returns **signals** — parsed date ranges, simple facts (e.g. `applicationsOpen: false`), and an `evidence` snippet quoted from the page — or throws `ParseError` if the expected text is absent.

Current parsers:

| Adapter | Programme | What it extracts |
| --- | --- | --- |
| `unoosa-pnst` | PNST Fellowship (Kyutech) | Application-open banner and "accepted until" close date. |
| `kaist-timeline` | KAIST Scholarship | Next "Fall YYYY Entry: opens – closes" range on the graduate admissions timeline. |
| `acu-qecs` | Queen Elizabeth Commonwealth Scholarships | "Applications open/close" paragraph for the current cycle. |
| `kth-scholarship` | KTH Scholarship | Opens/closes/results list and nomination statistic. |
| `skoltech-admissions` | Skoltech | Application period status and next-start year hint (currently closed; check in autumn). |
| `link-only` | Remaining sources | No parser. The runner only confirms reachability; the UI labels the source as "link OK — read the page to confirm". |

Adapter presence does not guarantee parsing success on any given week: a site may block robots, change markup, or be unreachable. That is recorded honestly as a health status rather than a failure. (In the current snapshot, `pnst` and `qecs` are robots/HTTP-blocked, so only KAIST, KTH and Skoltech actually parse.)

Date parsing in `adapters/dates.ts` handles day-first formats (e.g. "31 January 2027"), month-first formats, and ranges.

### 2.4 Fetcher and robots policy — `packages/scrapers/src/fetch.ts`

- `robots.txt` is fetched and cached per origin with a timeout. Outcomes:
  - `2xx` → rules applied via `robots-parser`.
  - `404` / `410` → allowed (no robots file).
  - `401` / `403` → **keep-out** (blocked).
  - unreachable / `5xx` → **fail closed** (blocked).
- Requests use an honest, identifying `User-Agent` (`ArachniBot/0.1 (+https://github.com/Kingston-smj/Arachni; scholarship data freshness checker)`), one request at a time with `minDelayMsBetweenRequests` spacing, 20 s timeout, one polite retry on transient network failure, and a 3 MB HTML cap.
- No browser impersonation, no headless browser, no cookies/logins, no CAPTCHA/bot-protection bypass, no proxies.
- Non-2xx responses are classified by `classifyHttp`: `401/403/429` → `blocked`; `404/410` → `broken`; `5xx` → `error` (retryable); network/timeout → `error`.
- Link-only sources that respond 2xx become `manual`; parsing adapters that respond 2xx but fail to find the expected markup become `manual` with the parser error in the notes (the link is alive, a human should read it).

### 2.5 Source health and statuses — `packages/schema`, `runner.ts`

Each `SourceHealth` record in the dataset stores: `sourceId`, `programmeId`, `programmeName`, `url`, optional `fallbackUrl`, `mode` (`parse | link-only`), `adapter`, `status`, `httpStatus`, `finalUrl`, `linkAlive`, `robotsAllowed`, `checkedAt`, `durationMs`, `notes`, `signals`, `deadlineDrift`.

| Status | Meaning | UI treatment |
| --- | --- | --- |
| `ok` | Fetched, parsed, expected signals found. | Green "auto-checked" + evidence snippet. |
| `manual` | Link reachable, but no parser or parser found nothing. | Neutral "reachable — read page to confirm". |
| `blocked` | robots.txt refused, or HTTP 401/403/429. | Amber/red alert + **Open manually** link. |
| `broken` | HTTP 404/410. | Alert + link to official/alternative page. |
| `error` | Network failure, timeout, 5xx after retry. | Alert + link. |
| `skipped` | Disabled, `--only=` excluded, or offline with no previous result. | Alert / "not checked". |

`NEEDS_MANUAL_ATTENTION = ['blocked', 'broken', 'error', 'skipped']` drives the banner count, the health panel list and the `autoCheck: 'needs_manual'` filter.

### 2.6 Merge and offline mode — `merge.ts`, `refresh.ts`

`mergeDataset(curated, checks, { now })` produces the final dataset:

- Curated facts are copied through untouched.
- Per programme, `verification` is composed from its sources: best status by rank (`ok < manual < error < broken < blocked < skipped`), `lastChecked`, `linkAlive`, `deadlineDrift`, `sourceIds`.
- **Deadline drift**: if an `ok` source's parsed `opens`/`closes` disagrees with the curated date, the check and programme are flagged `deadlineDrift` ("needs review") and counted in `meta.reviewCount`; the curated date is **not** overwritten.
- `meta` holds `generatedAt`, `schemaVersion`, `recordCount`, `sourceCount`, `sourcesAutoParsed`, `sourcesLinkOk`, `sourcesNeedManual`, `reviewCount`, `fxAsOf`.

`--offline` reuses the previous `data/scholarships.json` source health entries (preserving known truth) and marks never-checked sources `skipped`. It requires no network and is useful for validating curated/schema edits. Live refresh takes ~1–2 minutes due to polite delays and timeouts.

CLI flags (`packages/scrapers/src/index.ts`): `--offline`, `--only=id1,id2`, `--quiet`. On live refresh the CLI prints the attention list and any drift conflicts.

---

## 3. Dataset — `data/scholarships.json`

Shape: `{ meta, programmes, sources }`, validated on both write (merge) and read (web `data.ts` via `DatasetSchema`). Committed to git so the site builds deterministically and the weekly workflow has a durable diff. If a live refresh fails at the network level, the previous health results for unreachable sources are still available via offline rebuild; the dataset file is never left partially written.

---

## 4. Frontend — `packages/web`

React 19 SPA built by Vite (`base: './'` so it works from any static path). No router and no runtime fetch: the dataset is bundled.

### 4.1 Modules

| File | Role |
| --- | --- |
| `src/data.ts` | Imports and validates `data/scholarships.json`; exports typed `dataset`. |
| `src/filters.ts` | `FilterState`, defaults, sort options, `matchesFilters`, `filterProgrammes`, `sortProgrammes`, `summariseQuery` (route + fee breakdowns, nearest deadline), `describeSearch`, `activeFilterCount`, `toggleInList`, `countBy`. Pure functions, fully unit-tested. |
| `src/display.ts` | Presentation helpers: deadline tone/text, funding/auto-check tones, field short labels, timestamps. |
| `src/saved-searches.ts` | `SavedSearch` model, `localStorage` persistence (`arachni.saved-searches.v1`), `sanitizeFilters` for untrusted stored JSON, `makeSavedSearch`, `addSavedSearch` (replaces same name, cap 40). |
| `src/export-xlsx.ts` | `RESULT_COLUMNS` (~58), `buildResultRows`, `excelSheetName` (31-char sanitise + dedupe), `buildCurrentResultsWorkbook`, `buildSavedSearchesWorkbook`, browser download functions. |
| `src/App.tsx` | State, derived results/summary/health, layout, modals, toasts. |
| `src/components/*` | `FilterSidebar`, `ResultCard`, `HealthPanel`, `SavedSearchesPanel`, `Glossary`, `Modal`. |
| `src/styles.css` | Warm-paper design system, responsive layout, no external fonts or requests. |

### 4.2 Filtering and the "response to your query"

`matchesFilters` is AND across dimensions, OR within list dimensions (except `fields`, where a programme's `any` matches any selected field). Highlights:

- Text `q` splits into tokens; every token must appear in the programme's searchable text (name, host, funder, fields, notes, tags, lab names, route/fee notes).
- Coverage filters treat **partial as covered** for housing/flights/insurance/research grant/laptop, and `tuitionCovered` requires `full` or `partial`; unknown never counts as covered.
- `stipendMinUsd` compares against approximate USD/month and excludes one-off or non-monthly amounts.
- `deadlineWithin` looks only at open, dated deadlines (`0..N` days from "now"); `hideExpired` hides dated records whose close date has passed.
- Age/GPA inputs are applied only when filled in; a programme with no cap passes. Age filters out applicants at or above the cap (`age >= cap`); GPA is entered on a 4.0 scale and each programme's minimum is normalised to 4.0 before comparison.
- `autoCheck: 'needs_manual'` matches `NEEDS_MANUAL_ATTENTION`; `professorHelps` matches `professor.useful` in `low | medium | high`; `hiddenGemOnly` matches the curated flag.
- `includeWatchlist` defaults to **on** so nothing is hidden by surprise; the card marks watchlist items with a dashed style/pill.

`summariseQuery(results, total, now)` returns `shown`, per-route counts for all four routes, per-fee-state counts for all four fee states (zeros included), and the nearest open deadline. `App` renders this as the **"Response to your query"** strip: headline, query sentence, nearest deadline, clickable route chips and fee chips (clicking toggles the matching filter), plus generated sentences explaining the dominant route and fee profile. Route and fee also appear on every card as callouts and as filter sections. The same breakdown is written into the Excel `Query summary` sheet and the saved-search overview sheet.

Sorting options: deadline (upcoming soonest first, then expired, then undated/rolling), hidden gems first, stipend high→low, and programme name A–Z.

### 4.3 Manual-check honesty in the UI

- Hero stats show curated count, auto-parsed count, link-OK count, manual-attention count, review count and latest verification date.
- A dismissible **health banner** appears whenever `sourcesNeedManual > 0`, with the count and buttons to open the manual-check list or filter results to them.
- `HealthPanel` (modal) lists manual-attention sources with status/HTTP/notes, evidence snippet and parsed facts, plus **Open page ↗** (`url`) and **Alternative page ↗** (`fallbackUrl`) links; below it lists parser-checked and link-OK sources. This is the page's explicit "we could not check these automatically — go here yourself" contract.
- Every card's verification block shows last auto-check time, link-alive status, drift alert if any, an "open manually" alert with links for non-ok sources, and the evidence snippet when a parser succeeded.
- `Glossary` ("How to read this page") explains hidden gem, professor-contact levels, target labs, routes, fee states, auto-check statuses, confirmed/reported/TBA deadlines, watchlist, coverage glyphs and USD approximations. A footer summary repeats the key explanations.

### 4.4 Saved searches + export

Saved searches store the filter state, generated name, timestamp and result count in `localStorage` only (no accounts, no sync, no shareable URLs in v1). `SavedSearchesPanel` lets the user save the current search, select saved searches, load or delete them, and export selected ones. Exported workbooks are built in-browser from current dataset records (results are recomputed against today's data, so counts can change since saving).

`write-excel-file/browser` v4 returns a writer whose `.toFile(name)` triggers a download. Auto-filter ranges are passed explicitly (`{ from, to }`) because `autoFilter: true` cannot infer column count when `columns` only supplies widths.

---

## 5. Tests and quality gates

- `packages/schema/test/helpers.test.ts` — stipend conversion, date maths, labels/flags.
- `packages/scrapers/test/adapters.test.ts` (HTML fixtures), `test/merge.test.ts` — adapters, date parsing (incl. day-first), drift detection, merge precedence, offline reuse.
- `packages/web/test/filters.test.ts` — filter semantics against the real dataset, sorting order, `summariseQuery` always reporting all routes/fees, saved-search sanitisation.
- `packages/web/test/export.test.ts` — column contract (route/fee/professor/hidden-gem columns present), row counts and labels, workbook sheet names, summary sheet content, sheet-name sanitisation, auto-filter range.

`npm run check` = typecheck all workspaces + all tests. The refresh workflow runs it before updating the dataset; run it locally before pushing UI or scraper changes.

---

## 6. CI/CD and hosting

- **`.github/workflows/refresh.yml`** — weekly cron (Mondays) + `workflow_dispatch`. `npm ci`, `npm run refresh`, and if `data/scholarships.json` changed, commits it back to `main` (also keeps scheduled workflows enabled past GitHub's 60-day inactivity rule).
- **Hosting:** Cloudflare Workers (static assets) free tier via Workers Builds connected to the GitHub repo. Cloudflare builds (`npm run build`, output `packages/web/dist`) and deploys with `npx wrangler deploy` using `wrangler.jsonc` on every push to `main`, including the weekly dataset commit. No Cloudflare API tokens in GitHub, no runtime bindings, no paid services.

---

## 7. Design decisions and boundaries

- **Static-first** beats a live scraper API: zero cost, fast, no outage surface, and the dataset is auditable in git. The trade-off is weekly rather than real-time freshness, which is honest because every card shows verification dates and auto-check status.
- **Curated + signals** rather than auto-overwrite: scrapers are brittle and can misread pages; humans own facts, machines provide evidence and flag drift.
- **Fail-closed robots** and honest failure states; we do not fight bot protection. Some sources will always be manual — the product treats that as a first-class state, not an error to hide.
- **No backend / no accounts** in v1. Saved searches are local; Excel export is the portability mechanism.
- **Master's-only, Nigeria-eligible, engineering/technology focus** for v1. PhD records are not included.
- **Deliberately future** (not built): shareable filter URLs, `.ics` deadline export, email/Telegram digests, per-country/field SEO pages, and any form of application intermediation.

---

## 8. How to extend

- **New programme**: add a record to `data/curated/programmes.yaml` matching `CuratedProgrammeSchema`, add a source in `data/sources.yaml` (at least `link-only`), run `npm run refresh:offline` to validate, then `npm run refresh` to get live health.
- **New parser**: implement an adapter in `packages/scrapers/src/adapters/`, export it from `adapters/index.ts`, register its id type in the schema if needed, add a fixture test in `packages/scrapers/test/`, and point a source at it. Adapters must only read pages robots.txt allows and must throw `ParseError` when expected text is absent.
- **New filter**: add to `FilterState` + `DEFAULT_FILTERS` + `activeFilterCount` + `matchesFilters` (and `sanitizeFilters` keys) in `packages/web/src/filters.ts`, then wire controls in `FilterSidebar.tsx` and tests. Exports pick up new columns via `RESULT_COLUMNS`.
