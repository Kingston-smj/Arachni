// Builds the three hand-drawn v1 vector logo concepts for Arachni.
// Run: node logos/build-logos.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const f = (n) => Number(n.toFixed(1));
const rad = (d) => (d * Math.PI) / 180;
const pt = (cx, cy, r, a) => [f(cx + r * Math.cos(rad(a))), f(cy + r * Math.sin(rad(a)))];

const C = {
  navy: "#102A4C",
  navyDeep: "#081B33",
  navyMid: "#1B426E",
  navySoft: "#2F5B86",
  white: "#FFFFFF",
  mist: "#F2F7FB",
  mistLight: "#F9FBFD",
  sky: "#3FB8EE",
  skyDark: "#1B86BE",
  skyDeep: "#14658F",
  skyLight: "#9FDBF6",
  skyPale: "#CDEAF8",
  skyMist: "#E6F3FA",
  skyMid: "#78C8EC",
};

/* ------------------------------------------------------------------ */
/* Shared primitives                                                   */
/* ------------------------------------------------------------------ */

function web({
  cx, cy, r, spokes = 12, rings = [1, 0.8, 0.6, 0.42, 0.25],
  offset = -90, sag = 0.07, stroke, width = 5, opacity = 1, outerWidth,
}) {
  const step = 360 / spokes;
  let s = `<g fill="none" stroke="${stroke}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}">`;
  for (let i = 0; i < spokes; i++) {
    const [x, y] = pt(cx, cy, r, offset + i * step);
    s += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke-width="${width}"/>`;
  }
  for (const rr of rings) {
    if (rr >= 0.999) continue;
    const R = r * rr;
    let d = "";
    for (let i = 0; i < spokes; i++) {
      const a1 = offset + i * step;
      const a2 = a1 + step;
      const p1 = pt(cx, cy, R, a1);
      const p2 = pt(cx, cy, R, a2);
      const c = pt(cx, cy, R * (1 - sag), a1 + step / 2);
      if (i === 0) d += `M ${p1[0]} ${p1[1]} `;
      d += `Q ${c[0]} ${c[1]} ${p2[0]} ${p2[1]} `;
    }
    s += `<path d="${d.trim()}" stroke-width="${width}"/>`;
  }
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" stroke-width="${outerWidth ?? width}"/>`;
  return s + `</g>`;
}

function letterA({ cx, cy, h = 94, w = 86, stroke, strokeW = 18, cap = "round" }) {
  const top = [cx, f(cy - h / 2)];
  const bl = [f(cx - w / 2), f(cy + h / 2)];
  const br = [f(cx + w / 2), f(cy + h / 2)];
  const barY = f(cy + h * 0.14);
  const bw = f(w * 0.27);
  return `<g fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="${cap}" stroke-linejoin="round"><path d="M ${bl[0]} ${bl[1]} L ${top[0]} ${top[1]} L ${br[0]} ${br[1]}"/><line x1="${f(cx - bw)}" y1="${barY}" x2="${f(cx + bw)}" y2="${barY}"/></g>`;
}

function book({
  cx, cy, scale = 1, cover, page, line, stroke, coverStroke, coverW = 7,
  pageW = 5, ribbon = null, lineW = 4, lineOpacity = 0.45,
}) {
  const coverPath = "M 0 -40 C -38 -58 -72 -56 -94 -44 L -94 46 C -72 34 -38 34 0 54 C 38 34 72 34 94 46 L 94 -44 C 72 -56 38 -58 0 -40 Z";
  const pagePath = "M 0 -31 C -34 -47 -64 -45 -84 -35 L -84 35 C -64 25 -34 25 0 43 C 34 25 64 25 84 35 L 84 -35 C 64 -45 34 -47 0 -31 Z";
  const lines = [
    "M -69 -18 C -53 -24 -36 -24 -16 -15",
    "M -69 -3 C -53 -9 -36 -9 -16 0",
    "M -69 12 C -53 6 -36 6 -16 15",
    "M 16 -15 C 36 -24 53 -24 69 -18",
    "M 16 0 C 36 -9 53 -9 69 -3",
    "M 16 15 C 36 6 53 6 69 12",
  ].join(" ");
  return `<g transform="translate(${cx} ${cy}) scale(${scale})">
    <path d="${coverPath}" fill="${cover}" stroke="${coverStroke}" stroke-width="${coverW}" stroke-linejoin="round"/>
    ${ribbon ? `<path d="M -10 42 L 10 42 L 10 72 L 0 62 L -10 72 Z" fill="${ribbon}"/>` : ""}
    <path d="${pagePath}" fill="${page}" stroke="${stroke}" stroke-width="${pageW}" stroke-linejoin="round"/>
    <path d="M 0 -31 L 0 43" fill="none" stroke="${stroke}" stroke-width="${pageW}" stroke-linecap="round"/>
    <path d="${lines}" fill="none" stroke="${line}" stroke-width="${lineW}" stroke-linecap="round" opacity="${lineOpacity}"/>
  </g>`;
}

function v1Legs({ color, under, width = 20, underWidth = 32 }) {
  const right = [
    // front pair — curve down and inward to grip the book
    "M 556 552 C 616 568 644 626 612 684",
    // second pair
    "M 564 536 C 650 552 716 606 722 678",
    // third pair
    "M 568 516 C 672 502 764 530 794 598",
    // rear pair
    "M 564 492 C 664 430 756 412 806 462",
  ];
  const render = (paths) => paths.map((d) => `<path d="${d}"/>`).join("");
  const wrap = (inner) => `<g>${inner}</g><g transform="translate(1024 0) scale(-1 1)">${inner}</g>`;
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${under ? `<g stroke="${under}" stroke-width="${underWidth}">${wrap(render(right))}</g>` : ""}
    <g stroke="${color}" stroke-width="${width}">${wrap(render(right))}</g>
  </g>`;
}

function v1Grips({ color, r = 10, cx = 512, cy = 688 }) {
  return `<g fill="${color}"><circle cx="${cx + 94}" cy="${cy}" r="${r}"/><circle cx="${cx - 94}" cy="${cy}" r="${r}"/></g>`;
}

const paperGrain = (id, opacity = 0.28) => `
  <filter id="${id}" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" seed="11" stitchTiles="stitch" result="noise"/>
    <feColorMatrix in="noise" type="saturate" values="0" result="mono"/>
    <feComponentTransfer in="mono">
      <feFuncR type="linear" slope="0" intercept="0.04"/>
      <feFuncG type="linear" slope="0" intercept="0.08"/>
      <feFuncB type="linear" slope="0" intercept="0.14"/>
      <feFuncA type="table" tableValues="0 0.55"/>
    </feComponentTransfer>
  </filter>
  <rect width="1024" height="1024" filter="url(#${id})" opacity="${opacity}"/>`;

/* ------------------------------------------------------------------ */
/* V1 — top-down spider, "A" on abdomen, open book between front legs  */
/* ------------------------------------------------------------------ */

function v1a() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${C.white}"/>
  <circle cx="512" cy="500" r="444" fill="${C.navy}"/>
  <circle cx="512" cy="500" r="430" fill="none" stroke="${C.sky}" stroke-width="4"/>
  <circle cx="512" cy="500" r="414" fill="none" stroke="${C.white}" stroke-width="2" opacity="0.4"/>
  ${web({ cx: 512, cy: 500, r: 390, spokes: 16, rings: [1, 0.8, 0.6, 0.42, 0.25], stroke: C.white, width: 4.5, opacity: 0.7 })}
  ${v1Legs({ color: C.sky, under: C.navyDeep, width: 20, underWidth: 32 })}
  <ellipse cx="512" cy="402" rx="112" ry="122" fill="${C.sky}" stroke="${C.navyDeep}" stroke-width="7"/>
  <ellipse cx="512" cy="532" rx="68" ry="62" fill="${C.sky}" stroke="${C.navyDeep}" stroke-width="7"/>
  ${letterA({ cx: 512, cy: 404, h: 96, w: 86, stroke: C.navy, strokeW: 18 })}
  <circle cx="492" cy="570" r="7.5" fill="${C.navy}"/>
  <circle cx="532" cy="570" r="7.5" fill="${C.navy}"/>
  ${book({ cx: 512, cy: 700, scale: 0.95, cover: C.skyPale, page: C.white, line: C.navy, stroke: C.navy, coverStroke: C.navy, coverW: 7, pageW: 5, lineW: 4, lineOpacity: 0.45 })}
  ${v1Grips({ color: C.sky, r: 10.5, cx: 512, cy: 688 })}
</svg>`;
}

function v1b() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <clipPath id="sealClip"><circle cx="512" cy="500" r="416"/></clipPath>
  </defs>
  <rect width="1024" height="1024" fill="${C.mist}"/>
  <circle cx="512" cy="500" r="440" fill="none" stroke="${C.navy}" stroke-width="10"/>
  <circle cx="512" cy="500" r="422" fill="none" stroke="${C.skyDark}" stroke-width="4"/>
  <circle cx="512" cy="500" r="410" fill="none" stroke="${C.skyDark}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="0.1 16"/>
  <g clip-path="url(#sealClip)">
    <circle cx="512" cy="500" r="416" fill="${C.mistLight}"/>
    ${web({ cx: 512, cy: 500, r: 386, spokes: 14, rings: [1, 0.82, 0.64, 0.46, 0.28], offset: -90, stroke: C.navy, width: 5.5, opacity: 0.86 })}
  </g>
  ${v1Legs({ color: C.navyMid, under: C.mistLight, width: 18, underWidth: 30 })}
  <ellipse cx="512" cy="402" rx="110" ry="121" fill="${C.navyMid}" stroke="${C.navyDeep}" stroke-width="6"/>
  <path d="M 432 362 C 456 318 520 296 570 314" fill="none" stroke="${C.sky}" stroke-width="6" stroke-linecap="round" opacity="0.9"/>
  <ellipse cx="512" cy="532" rx="67" ry="61" fill="${C.navyMid}" stroke="${C.navyDeep}" stroke-width="6"/>
  <path d="M 458 510 C 476 486 516 478 545 489" fill="none" stroke="${C.sky}" stroke-width="5" stroke-linecap="round" opacity="0.9"/>
  ${letterA({ cx: 512, cy: 405, h: 96, w: 86, stroke: C.white, strokeW: 18 })}
  <circle cx="491" cy="569" r="8" fill="${C.sky}"/><circle cx="533" cy="569" r="8" fill="${C.sky}"/>
  <circle cx="493" cy="571" r="3.2" fill="${C.navyDeep}"/><circle cx="535" cy="571" r="3.2" fill="${C.navyDeep}"/>
  ${book({ cx: 512, cy: 700, scale: 0.95, cover: C.sky, page: C.white, line: C.navy, stroke: C.navy, coverStroke: C.navy, coverW: 7, pageW: 5, lineW: 4, lineOpacity: 0.5 })}
  ${v1Grips({ color: C.navyMid, r: 10.5, cx: 512, cy: 688 })}
  ${paperGrain("grain-v1b", 0.32)}
</svg>`;
}

function v1c() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${C.navyDeep}"/>
  <circle cx="512" cy="500" r="456" fill="#0D2542"/>
  ${web({ cx: 512, cy: 500, r: 398, spokes: 12, rings: [1, 0.78, 0.56, 0.34], offset: -90, sag: 0.08, stroke: C.white, width: 7, opacity: 0.95, outerWidth: 8 })}
  ${v1Legs({ color: C.white, under: "#0D2542", width: 18, underWidth: 34 })}
  <ellipse cx="512" cy="402" rx="120" ry="126" fill="${C.white}"/>
  <ellipse cx="512" cy="535" rx="74" ry="68" fill="${C.white}"/>
  ${letterA({ cx: 512, cy: 405, h: 98, w: 88, stroke: C.navyDeep, strokeW: 21 })}
  <circle cx="491" cy="572" r="8" fill="${C.navyDeep}"/>
  <circle cx="533" cy="572" r="8" fill="${C.navyDeep}"/>
  ${book({ cx: 512, cy: 700, scale: 0.98, cover: C.sky, page: C.white, line: C.navy, stroke: C.navyDeep, coverStroke: C.navyDeep, coverW: 7, pageW: 6, lineW: 4.5, lineOpacity: 0.5, ribbon: C.skyMid })}
  ${v1Grips({ color: C.sky, r: 11, cx: 512, cy: 688 })}
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Write files                                                         */
/* ------------------------------------------------------------------ */

const files = {
  "v1-a-flat-badge.svg": v1a(),
  "v1-b-academic-crest.svg": v1b(),
  "v1-c-mono-app-icon.svg": v1c(),
};

mkdirSync(DIR, { recursive: true });
for (const [name, svg] of Object.entries(files)) {
  writeFileSync(join(DIR, name), svg.trim() + "\n");
}
console.log(`Wrote ${Object.keys(files).length} SVGs to ${DIR}`);
