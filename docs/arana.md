# Araña — groundwork

> Status: design notes only, nothing implemented. Shelved for now.
> Araña (Spanish for "spider") is Arachni's external-opportunity finder and source verifier.
> Local working notes live in the untracked `features.txt` on `main`.

## Scope

Araña is deliberately **not** a natural-language layer over `data/scholarships.json`;
the existing filters already handle the checked dataset. Araña has two jobs:

1. **Find** — search the web for opportunities not currently on the page
   (e.g. "more fully funded master's in Norway") and return structured mini cards.
2. **Verify** — take an opportunity URL or text the user supplies (possibly a
   low-traffic or unfamiliar source), fetch the source, extract the relevant
   details, quote the evidence and return a verdict.

Araña is additive: search, filters, saved searches and Excel export stay as they are.

## Hard rules

- **Not verified by Arachni's team.** Every Araña response and card carries a fixed
  disclaimer, e.g. *"Not verified by Arachni's team — confirm on the official page."*
  A fetched page is not a human-checked record.
- **Evidence, not recall.** Every claim (deadline, fee, funding, eligibility) must
  carry: the source URL fetched, a short quoted snippet, and the date it was fetched.
  If the page does not state a field, say "not stated on source" — never fill it in.
- **Explicit failure.** If a source is unreadable (JS-only, PDF, blocked), say so and
  link it; do not guess.
- **Client-side history.** Chats saved in the browser (`localStorage`/IndexedDB).
  No analytics; Worker proxy must not log request bodies. Keys are Worker secrets.

## Verification workarounds

Real sources fail in a few predictable ways. The Worker should run a small fetch
pipeline and report which path was used, with an honest confidence/status per source.

### 1. JS-rendered pages

A plain `fetch()` returns an empty shell. Options, cheapest first:

- **Plain fetch + text extraction** — try first; many university sites still render
  server-side. Strip scripts/styles, use a Readability-style extraction.
- **Embedded data** — look for Next.js `__NEXT_DATA__`, JSON-LD (`schema.org/JobPosting`
  or `Event`), `<meta>` tags, sitemap/API endpoints. Often where the rendered text lives.
- **Cloudflare Browser Rendering** — a Worker binding (`env.BROWSER`) or REST endpoint
  that loads the page in headless Chromium and can return rendered HTML, Markdown,
  screenshot or PDF. Natural fit since we already deploy on Cloudflare. Watch the
  free/paid limits and timeouts.
- **Alternate readers** — e.g. `r.jina.ai` or similar reader services, or Wayback
  Machine snapshots. Useful fallbacks, but are third parties: treat their output as
  untrusted and still link the original source.
- **User fallback** — "couldn't read this page automatically; paste the relevant text
  or upload the PDF." Keeps verification possible when everything else fails.

### 2. PDFs (prospectuses, fee tables, deadline lists)

- Detect PDF via `Content-Type` or magic bytes, download as `ArrayBuffer`.
- Extract text server-side: a pdf.js-based library such as `unpdf` (Workers-friendly),
  or Cloudflare's document conversion (`toMarkdown` in Workers AI) when available.
- Cap file size and page count; keep page numbers so quotes can cite "p. 4".
- Scanned/image-only PDFs need OCR — acceptable to report "no extractable text" first
  and add OCR only if real queries demand it.
- Sources often link a PDF from an HTML page: fetch the page first, then follow the
  fee/deadline PDF link and attach both as evidence.

### 3. Geo-blocked / bot-blocked pages

- Bot walls are more common than true geo-blocks: send realistic headers, follow
  redirects, accept cookies where needed, and use Browser Rendering for challenge pages.
- Worker `fetch` egress comes from Cloudflare's network near the colo, not the user's
  country; that can dodge some geo-blocks and trip others.
- Fallbacks in order: search-engine/social snippets (still cite the source), Wayback
  Machine snapshots (note snapshot date), alternative official domain (e.g. global vs
  regional site), then user-pasted text.
- Optional paid fetch/proxy provider (ScraperAPI/Zyte/etc.) behind the same interface
  only if measurements show failures are common. Not a day-one dependency.
- Always record status code, final URL, redirects, retrieval timestamp and extractor
  used on the card so the user sees how the evidence was obtained.

### Verification result states

`read` (extracted from source) → card with quotes and dates; `partial` (some fields
found / snapshot or snippet used) → card says which; `unreadable` (blocked/JS/PDF/OCR)
→ link + reason + ask for pasted text. Never collapse these into one "verified" state.

## Keeping "good" opportunities

Araña will surface candidates that are not in `data/curated/programmes.yaml`. Three
levels of retention, from lightest to heaviest:

1. **Local saves (start here).** "Save" on an Araña card stores the record in the
   browser alongside saved searches. Export as a separate sheet/file (e.g.
   `arachni-arana-finds-YYYY-MM-DD.xlsx`) clearly marked unverified. Zero server
   storage, zero moderation, matches the static/no-tracking ethos.
2. **Suggest for review (owner workflow).** "Suggest to Arachni" creates a prefilled
   GitHub issue (or writes a draft YAML stub in the issue body) containing the
   structured record, source URL, quote and retrieved date. The owner hand-checks and
   adds it to `programmes.yaml`; it then enters the normal weekly check. Keeps the
   verified dataset human-curated and avoids a public write database.
3. **Shared pool (only if usage justifies it).** A Worker-side store (KV/D1/R2) of
   deduped Araña finds that users can browse. Needs: canonical-URL dedupe, TTL/expiry
   (deadlines go stale), spam/moderation, privacy note, and a clear "unverified" mark.
   Do not build until local saves + suggestions prove demand.

### Lifecycle proposal

`found` (ephemeral card) → `saved` (local) → `suggested` (GitHub issue/open) →
`in_review` (human checking) → `curated` (in `programmes.yaml`, now verified) or
`rejected` (with reason). Dedupe candidates against the curated set by normalised URL,
then university + programme name + country fuzzy match. Record provenance on promotion
so a curated programme can trace back to the Araña find that suggested it.

## Sketch: response contract (to refine)

Find and Verify should return records, not prose, so the UI can render cards and
export/save them.

```ts
type SourceEvidence = {
  url: string;
  finalUrl?: string;
  retrievedAt: string;      // ISO date
  extractor: "fetch" | "browser" | "pdf" | "snapshot" | "search-snippet" | "user-text";
  quote: string;            // supports the fields below
  page?: number;            // for PDFs
};

type AranaFind = {
  id: string;
  name: string;
  university?: string;
  country?: string;
  field?: string;
  funding?: string;         // as stated on source, or "not stated on source"
  deadline?: { text: string; confidence: "confirmed" | "reported" | "unknown" };
  fee?: string;
  officialUrl: string;
  evidence: SourceEvidence[];
  matchReason: string;
  verifiedByArachni: false; // always false until promoted
};

type AranaResult =
  | { mode: "find"; query: string; items: AranaFind[]; notes?: string[] }
  | { mode: "verify"; url?: string; verdict: "read" | "partial" | "unreadable";
      details: Partial<AranaFind>; evidence: SourceEvidence[]; notes: string[] };
```

## Architecture sketch

- Keep the static Vite/React SPA. Add a small script Worker (same `wrangler.jsonc`,
  static assets + `fetch` handler) for `POST /api/arana` (find/verify) and rate limiting.
- Provider key(s) as Worker secrets; model returns structured JSON validated before
  reaching the UI; notes on model/search provider choice and cost limits to be added.
- Client renders Araña cards with the unverified disclaimer, evidence links, and
  local save/export; chat history in IndexedDB/localStorage.
- Update README/ARCHITECTURE claims ("no server, nothing billed per request") when
  the Worker is actually added.

## Demo (local, on `Arana` branch)

- UI: "Ask Araña" in the masthead opens a modal with Find and Verify modes, unverified
  cards, evidence quotes, local chat history (`localStorage`) and local saved finds.
- API: Vite dev/preview middleware serves `GET /api/arana/status` and `POST /api/arana`
  (Node). Client never sees keys.
- Providers: Marin is the default for both Find (no live search) and Verify. Fallbacks
  are Gemini (Interactions API, `gemini-4-hydrogen`, with Google Search grounding for
  Find) then xAI Live Search (`search_parameters`) for Find; Verify falls back to
  Gemini then xAI. Keys live in `packages/web/.env.local`
  (gitignored; template in `packages/web/.env.example`).
- Verification pipeline in the demo: direct fetch → HTML text extraction, PDF text via
  `unpdf`, optional `r.jina.ai` reader fallback for JS/blocked pages, user-pasted text
  fallback. Cloudflare Browser Rendering is still a production follow-up.
- Not deployable yet: the static build has no Worker route; only `npm run dev` /
  `npm run preview` expose `/api/arana`.

## Still to decide

- Opportunity retention model (local-only vs suggest-to-review vs shared pool) and
  exact dedupe rules.
- Search provider and model/provider choices, budgets and rate limits.
- Exact card schema and disclaimer wording.
- Whether Verify also accepts pasted text/PDF upload from day one (recommended).
