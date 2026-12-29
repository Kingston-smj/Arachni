# Arachni

**A zero-cost radar for fully funded master's programmes that Nigerians (and other international / developing-country applicants) can actually apply to — with the application route and the application fee in plain sight.**

Arachni is a static, read-only opportunity finder. It combines a hand-checked dataset of 33 curated master's opportunities with a weekly automated freshness check, then lets you filter, read a plain-language summary of what your query really means, save searches in your browser, and export results to Excel.

> **Arachni is not an intermediary and does not help you apply.** It links to official primary sources. Always confirm every fact on the official page before you spend time or money.

---

## What you get

- **33 curated opportunities** across engineering, technology, computing and related fields — all open to or realistically usable by Nigeria-eligible academics.
- **Rich filters**: country, field, funding type, eight coverage checks (tuition, stipend, housing, flights, insurance, research grant, laptop, stipend minimum in approximate USD/month), funder type, research vs taught, length, deadline window, eligibility (Nigerian, developing-country, no GRE, flexible English test, no work experience, your age and GPA, language of instruction), route, application fee, intake mode, rolling vs fixed rounds, professor-leverage, hidden gems, and auto-check status.
- **A plain-language response to every query** — not just a list. A summary strip breaks down how the matching programmes are applied to (central portal vs professor/lab dependent vs institution nomination vs mixed) and what applying costs (free / paid / varies / not verified).
- **Honest auto-check reporting.** When a site blocks automated access, times out, or refuses robots, Arachni says so, tells you how many sources are affected, and gives you a working link to open the page manually. It never pretends a blocked page was checked.
- **Saved searches** stored in your browser (`localStorage`), and **Excel `.xlsx` export** of either the current results or several saved searches at once (multi-sheet, with a query summary sheet showing the route and fee breakdown).
- **Zero running cost.** No backend, no database, no per-request billing: a static site plus a weekly GitHub Actions job that commits updated `data/scholarships.json`.

---

## Quick start

Requires Node 22 or newer (developed and tested on Node 24, npm 11).

```bash
git clone git@github.com:Kingston-smj/Arachni.git
cd Arachni
npm install

npm run dev        # local dev server (Vite) at http://localhost:5173
npm test           # schema + scrapers + web tests
npm run typecheck  # TypeScript across all workspaces
npm run check      # both of the above

npm run build      # build the static site to packages/web/dist
npm run preview    # serve the production build at http://localhost:4173
```

### Refreshing the dataset

```bash
npm run refresh           # live check of every source (takes ~1–2 minutes)
npm run refresh:offline   # rebuild data/scholarships.json from the curated layer + last known health, no network
```

Live refresh outcomes vary by which sites are reachable or blocking bots that day. `refresh:offline` keeps the previous health results for sources it cannot check and never invents a success.

---

## How the data works

Two human-owned files feed everything:

| File | What it is |
| --- | --- |
| `data/curated/programmes.yaml` | Hand-verified facts for each programme (funding, deadlines, eligibility, route, fee, professor-leverage, lab links, sources). **Only a human edits this.** |
| `data/sources.yaml` | Which official page Arachni watches for each programme, and which parser (if any) reads it. |
| `data/scholarships.json` | Generated output: curated facts + latest auto-check signals + per-source health. Served to the site. **Do not hand-edit.** |

The weekly auto-check **never overwrites curated facts**. It records *signals* (dates it saw, facts it parsed, a short evidence snippet) and flags a conflict as `deadlineDrift` ("needs review") so a human can fix the curated record. Headline counts appear on the page hero and in the "Manual-check list" panel.

To add or change an opportunity:

1. Add/edit the record in `data/curated/programmes.yaml` (validated by zod — the refresh command will reject schema errors).
2. Add a matching entry in `data/sources.yaml` (at minimum `adapter: link-only`).
3. Run `npm run refresh` (or `npm run refresh:offline` to validate without network), then `npm run check`.

---

## Auto-check policy (robots, bots and honesty)

Arachni stays within legal and ethical bounds and avoids acting like a browser or getting around access controls:

- Identifies itself honestly in its `User-Agent`.
- Checks `robots.txt` first. `2xx` rules are obeyed; `401`/`403` on robots is treated as keep-out; unreachable robots fails closed. Only a clear `404`/`410` means "allowed".
- Never bypasses bot protection, paywalls, logins or CAPTCHAs, and never uses residential proxies.
- Prefers official primary pages; does not scrape aggregators that forbid it.
- When a page cannot be read automatically, records `blocked` / `broken` / `error` / `skipped` and shows an **"Open manually"** link (with an alternative URL where available) instead of guessing.

If you maintain one of these scholarship pages and have concerns, please open an issue.

---

## Excel export

Exports use [`write-excel-file`](https://www.npmjs.com/package/write-excel-file) entirely in the browser.

- **Current results** → `arachni-results-YYYY-MM-DD.xlsx` with two sheets: `Results` (one row per programme, ~58 columns including route, route explanation, fee state, fee amount, fee note, eligibility details, professor verdict, target labs, hidden-gem flag, auto-check status) and `Query summary` (route breakdown, fee breakdown, dataset freshness, active filters JSON).
- **Saved searches** → `arachni-saved-searches-YYYY-MM-DD.xlsx` with a `Saved searches` overview sheet plus one results sheet per selected search, sheet names sanitised to Excel's 31-character limit and de-duplicated.

Saved searches live only in this browser's `localStorage`; exporting them is how you move them between devices.

---

## Deploying (maintainers)

Hosted free on **Cloudflare Workers** (static assets) via Cloudflare Workers Builds connected to this GitHub repo.

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy` (default)
- **Static assets directory:** `packages/web/dist` (configured in `wrangler.jsonc`)
- **Worker name:** `arachni-web` (configured in `wrangler.jsonc`, must match the Worker in Cloudflare)
- **Node version:** detected as Node 24; `NODE_VERSION` can be set in build settings if needed

Every push to `main` triggers Cloudflare to build and deploy automatically; no Cloudflare API tokens or GitHub repository secrets are required.

`.github/workflows/refresh.yml` runs the live auto-check weekly (Mondays, plus manual dispatch) and commits `data/scholarships.json` if anything changed. That weekly commit also keeps scheduled workflows alive under GitHub's 60-day inactivity rule.

No environment variables or secrets are needed at runtime; the site is fully static.

---

## Repository layout

```
Arachni/
├─ packages/
│  ├─ schema/      # zod schemas, enums, labels, shared helpers (+ tests)
│  ├─ scrapers/    # robots-aware fetcher, source adapters, merge + refresh CLI (+ tests)
│  └─ web/         # Vite + React 19 + TypeScript static frontend (+ tests)
├─ data/
│  ├─ curated/programmes.yaml   # human-verified facts
│  ├─ sources.yaml              # source registry + adapters
│  └─ scholarships.json         # generated dataset served by the site
├─ .github/workflows/           # weekly refresh + Pages deploy
├─ ARCHITECTURE.md              # how the pieces fit together
└─ LICENSE                      # MIT
```

---

## Scope, limits and non-goals

- **v1 covers master's programmes only**, engineering/technology-focused (including computing and related applied fields), and aims at Nigeria-eligible applicants. PhD opportunities are out of scope for now.
- Stipend conversions to USD/month are rough approximations (fixed reference table, date shown in the UI and export) — the currency and amount as stated always win.
- Deadlines and eligibility change; the dataset is a snapshot plus weekly signals, not a guarantee. "Verified on" dates tell you how fresh each curated record is.
- Some sources will be permanently manual-only because they refuse automated checks — the page tells you which ones and links you straight there.
- Deliberately **not** built in v1: shareable filter URLs, `.ics` deadline export, email/Telegram digests, and per-country/per-field SEO pages.

## License

MIT © Kingston-smj. See [LICENSE](./LICENSE).
