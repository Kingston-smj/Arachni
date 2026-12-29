# Arachni — v1 Logo Concepts

Three hand-built vector logo concepts for the v1 brief: a circular web with a top-down spider facing south, a single capital `A` on its abdomen, and an open book held between its two front legs. Every file is a square `1024 × 1024` SVG with a matching PNG render. See `contact-sheet.png` for all three side by side.

## Palette — Navy · Sky · White

| Token | Hex | Use |
| --- | --- | --- |
| Navy | `#102A4C` | Primary badge / ink / dark surfaces |
| Deep Navy | `#081B33` | Outlines, dark icon background |
| Sky | `#3FB8EE` | Accent / spider / book cover / highlights |
| Deep Sky | `#1B86BE` | Secondary detail / outer ring |
| Sky Mid | `#78C8EC` | Ribbon / soft accent |
| Pale Sky | `#CDEAF8` | Book cover / soft fills |
| Mist | `#F2F7FB` | Light background |
| White | `#FFFFFF` | Light / web / reverse type |

## Files

| Version | Name | Style | SVG | PNG |
| --- | --- | --- | --- | --- |
| v1 | A — Flat Badge | Modern flat badge; navy disc, sky spider, pale-sky book | `v1-a-flat-badge.svg` | `v1-a-flat-badge.png` |
| v1 | B — Academic Crest | Scholarly seal; light disc, navy web, blue spider, sky book | `v1-b-academic-crest.svg` | `v1-b-academic-crest.png` |
| v1 | C — Dark App Icon | Bold rounded monoline; deep navy, white spider, sky book | `v1-c-mono-app-icon.svg` | `v1-c-mono-app-icon.png` |

## Rebuilding

```bash
node logos/build-logos.mjs
```

That regenerates the three SVGs. PNGs are then rendered from the SVGs with headless Chrome at `1024 × 1024`; `contact-sheet.png` is rendered from `contact-sheet.html` at `1600 × 760`.
