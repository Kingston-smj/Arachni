# Arachni

**A free radar for fully funded master's programmes open to Nigerian, and other developing-country, applicants — with the application route and the application fee spelled out on every listing.**

Arachni is a static website: no account, no server, no ads. It holds a hand-checked set of master's opportunities in engineering, computing and related fields (33 programmes in 26 countries at the time of writing, mostly for 2027 entry), re-checks their official pages every week, and lets you filter them, read a plain-language summary of any search, save searches in your browser and export results to Excel.

> **Arachni is a signpost, not an intermediary.** Every listing links to the official page, and Arachni plays no part in your application. Confirm every deadline, fee and eligibility rule on that page before you spend time or money.

## Using Arachni

### What every programme tells you

- **Funding, itemised.** Tuition, stipend (amount, currency and pay period as stated), housing, flights, insurance, research grant and laptop are each marked yes, partial, no or unknown, so you can see what "fully funded" actually covers.
- **How you apply.** Each programme is labelled as a central application, a professor-dependent route, an institution nomination or a mix, with a short explanation of what that route means for you.
- **What applying costs.** The application fee is marked free, paid, varies or unknown, with the amount and currency when they are known.
- **Professor contact.** Whether emailing a professor helps (high, medium, low, not useful or not needed), why, and, where it matters, the target labs and their links.
- **Eligibility.** Nigerian eligibility, developing-country rules, minimum GPA, English test, GRE, work experience, age cap and language of instruction, with the fine print from the official page.
- **Deadlines with a confidence label.** Confirmed, reported or to be announced, so you know which dates are solid.
- **Freshness.** Every card shows `Facts checked <date> · official source`: the day a person last verified the record against the official page.
- **Curator's hints.** A hidden-gem flag for less-crowded opportunities, a competition rating, and a watchlist of programmes kept for the next intake (drawn with a dashed outline and shown by default, so nothing is hidden from you).

### Filters

Filters cover country, field, funding type, what is covered (tuition, stipend, housing, flights, insurance, research grant, laptop, and a minimum stipend in approximate USD per month), funder type, research versus taught, programme length, how soon the deadline falls, eligibility (Nigerian, developing-country, no GRE, flexible English test, no work experience, your age, your GPA, language of instruction), application route, application fee, study mode, fixed or rolling rounds, professor leverage and hidden gems.

Filters combine, and each active filter appears as a removable chip above the results, so you always see what is narrowing your list. The results bar counts your matches and describes the search in plain words, and it offers a shortcut to the nearest open deadline. Sort by deadline (soonest first), hidden gems first, stipend (highest first) or name.

A glossary, "How to read Arachni", explains every badge and label, including what a hidden gem is and is not.

### Saved searches and Excel export

- **Save searches.** Name any search and keep it in the Saved searches panel. Searches are stored only in your browser (`localStorage`, up to 40 of them). Saving again under an existing name replaces the old entry.
- **Export results.** `Export .xlsx` downloads the current results as `arachni-results-YYYY-MM-DD.xlsx`; a slug of your search text is added to the file name when the search box is in use. The `Results` sheet has more than 50 columns per programme, and the `Query summary` sheet records the search, the how-you-apply and application-fee breakdowns, the nearest deadline and the dataset's freshness.
- **Export saved searches.** Export one or several saved searches at once as `arachni-saved-searches-YYYY-MM-DD.xlsx`, with an overview sheet and one results sheet per search. Sheet names are trimmed to Excel's 31-character limit and de-duplicated.

Exports are built in your browser by [`write-excel-file`](https://www.npmjs.com/package/write-excel-file); nothing is uploaded. Results are recomputed against the current dataset when you export, so counts can differ from when you saved.

### Before you apply

- The `Facts checked` date is real: a person verified the record against the official page on that day. The weekly check looks for dates that have changed and flags them for review, but it never edits the human-verified facts.
- USD figures are approximations from a fixed exchange-rate table dated 2026-12-01 (the date is shown on the page and in exports). The amount in its own currency is always the authoritative one.
- Deadlines and eligibility rules change. Treat the dataset as a snapshot plus weekly signals, not a guarantee, and check the official page before acting.
- There is no tracking: the page loads no analytics and no external fonts.

## Run it locally

The site runs entirely in the browser. You only need a local copy if you want to change the data or work on the code. Requires Node.js 22 or newer (CI uses Node 24).

```bash
git clone git@github.com:Kingston-smj/Arachni.git
cd Arachni
npm install

npm run dev        # dev server (Vite) at http://localhost:5173
npm run build      # static site in packages/web/dist
npm run preview    # serve the build at http://localhost:4173

npm test           # schema + scraper + web tests
npm run typecheck  # TypeScript across all workspaces
npm run check      # typecheck + tests
```

## Refresh the dataset

```bash
npm run refresh           # check every official page (about 1–2 minutes)
npm run refresh:update    # same, and sync verified adapter signals into curated YAML
npm run refresh:offline   # rebuild data/scholarships.json without touching the network
```

`refresh` validates the data files, checks each source in turn and writes `data/scholarships.json`. `refresh:update` also updates matching fields in `data/curated/programmes.yaml` from successful adapter signals — for KTH that includes opens/closes dates, results-announced date, nomination statistics, labels, notes and `verifiedOn`. It only edits existing fields in place, validates the result against the schema and aborts if any entry would be deleted or reordered. `refresh:offline` rebuilds the dataset from the curated facts and the last known check results without touching the network.

A GitHub Action (`.github/workflows/refresh.yml`) runs `npm run refresh:update` every Monday at 04:17 UTC and on manual request, and commits `data/scholarships.json` and `data/curated/programmes.yaml` if either changed. That commit triggers a rebuild and redeploy of the site. It also keeps the scheduled workflow from being disabled under GitHub's 60-day inactivity rule.

## Data files

| File | What it holds | Who edits it |
| --- | --- | --- |
| `data/curated/programmes.yaml` | The hand-verified facts for each programme: funding, deadlines, eligibility, route, fee, professor leverage, lab links and sources. | People, plus non-destructive weekly signal sync for parser-backed dates/stats. |
| `data/sources.yaml` | The official page watched for each programme, and the parser (if any) that reads it. | People, when a source is added or changes. |
| `data/scholarships.json` | The generated dataset: curated facts plus the latest check results, served to the site. | Nobody. Always regenerate it. |

## Add or edit a programme

1. Add or edit the record in `data/curated/programmes.yaml`. A zod schema validates the file, and `npm run refresh` refuses to run if the record does not match.
2. Add a matching entry in `data/sources.yaml`. `adapter: link-only` is enough for a page that only needs to stay reachable.
3. Run `npm run refresh:offline` to validate without the network, then `npm run refresh` for a live check, then `npm run check`.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the record format, the check statuses and how to write a page parser.

## Weekly check policy

The weekly check is polite on purpose. It would rather report "couldn't verify" than hammer a university server or get around a bot wall.

- **It says who it is.** Every request carries the User-Agent `ArachniBot/0.1 (+https://github.com/Kingston-smj/Arachni; scholarship data freshness checker)`.
- **It reads `robots.txt` first, but treats it as advisory for link checks.** It prefers a `robots.txt`-allowed URL (or an equivalent variant/fallback), then makes one low-volume verification read if the rules refuse access or cannot be reached, recording `robotsAllowed: false` and explaining it in the notes. It does not crawl the site or copy its content elsewhere.
- **It goes slowly.** One page at a time, at least 600 ms apart, with a 20-second timeout per request and a single retry for transient failures.
- **It does not impersonate a browser or use proxies** to get around bot protection, paywalls, logins or CAPTCHAs, and it sticks to official programme pages rather than aggregators.
- **It records failures.** When a page cannot be checked, the dataset stores the reason (`blocked`, `broken`, `error` or `skipped`) and the refresh command lists the source so a maintainer can open it by hand. Nothing is invented to fill the gap.

## Deployment (maintainers)

Hosted on Cloudflare Workers (static assets, free tier). Cloudflare Workers Builds is connected to this repository and builds and deploys on every push to `main`, including the weekly dataset commit.

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` (default) |
| Static assets directory | `packages/web/dist` (from `wrangler.jsonc`) |
| Worker name | `arachni-web` (from `wrangler.jsonc`) |
| Node version | Node 24 (override with `NODE_VERSION` in the build settings) |

No Cloudflare API token or GitHub secret is needed for deploys, and the deployed site needs no environment variables.

## Project layout

```text
Arachni/
├─ packages/
│  ├─ schema/      # zod schemas, enums, labels, shared helpers (+ tests)
│  ├─ scrapers/    # robots-aware fetcher, source adapters, merge + refresh CLI (+ tests)
│  └─ web/         # Vite + React 19 + TypeScript static frontend (+ tests)
├─ data/
│  ├─ curated/programmes.yaml   # hand-verified facts
│  ├─ sources.yaml              # source registry + adapters
│  └─ scholarships.json         # generated dataset served by the site
├─ logos/                       # logo concepts + the script that generates them
├─ .github/workflows/           # weekly dataset refresh
├─ ARCHITECTURE.md              # how the pieces fit together
├─ wrangler.jsonc               # Cloudflare Workers static-asset config
└─ LICENSE                      # MIT
```

## Scope and limits

- **Master's only, for now.** The dataset covers engineering, technology and computing-related master's programmes and is built for Nigeria-eligible applicants. PhD opportunities are not included.
- **Approximate conversions.** Stipend conversions to USD per month use a fixed reference table; the amount in its own currency is always authoritative.
- **A snapshot, not a guarantee.** Deadlines and eligibility change; the `Facts checked` date tells you how fresh each record is.
- **Local saved searches.** Saved searches live in one browser; the Excel export is how you move them between devices.
- **Not built yet:** shareable filter links, calendar (`.ics`) export of deadlines, email or Telegram digests, and per-country or per-field pages.

## Feedback

If you maintain one of the scholarship pages Arachni checks and would rather it did not, or if a listing is out of date, please open an issue on GitHub.

## License

MIT © Kingston-smj. See [LICENSE](./LICENSE).
