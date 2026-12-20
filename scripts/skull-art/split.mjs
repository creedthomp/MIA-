// Splits the skull avatar sheet (one fused compound <path>) into individual
// skulls and emits them as path data the app renders with react-native-svg.
//
//   node scripts/skull-art/split.mjs           # writes assets/characters/skulls.ts
//   node scripts/skull-art/split.mjs --sheet   # + docs/art-ref/skulls-*.png contact sheets
//
// How: every absolute `M` starts a subpath. Each subpath gets a bounding box,
// boxes that touch (within GAP sheet units) are unioned into one skull, and
// each skull is re-based onto its own square viewBox.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.join(ROOT, "scripts/skull-art/skulls-sheet.svg");
const OUT_TS = path.join(ROOT, "assets/characters/skulls.ts");
const REF = path.join(ROOT, "docs/art-ref");

const GAP = 20; // sheet units — detached hat/bone bits closer than this join the skull; rows are ~120 apart
const PAD = 0.06; // breathing room inside each skull's viewBox

// ── Path parsing ──────────────────────────────────────────────────────────

function tokenize(d) {
  return d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
}

/** Split a path into subpaths (each beginning with an absolute M). */
function splitSubpaths(d) {
  const parts = d.split(/(?=M)/g).map((s) => s.trim()).filter(Boolean);
  return parts.map((sub) => ({ d: sub, bbox: bboxOf(sub) }));
}

/** Bounding box over every endpoint and control point in the subpath. */
function bboxOf(d) {
  const t = tokenize(d);
  let x = 0, y = 0, sx = 0, sy = 0, cmd = "";
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const hit = (px, py) => {
    box.minX = Math.min(box.minX, px); box.maxX = Math.max(box.maxX, px);
    box.minY = Math.min(box.minY, py); box.maxY = Math.max(box.maxY, py);
  };
  const ARGC = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  let i = 0;
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
    const up = cmd.toUpperCase();
    const rel = cmd !== up;
    const n = ARGC[up];
    if (n === undefined) throw new Error(`unsupported path command ${cmd}`);
    if (up === "Z") { x = sx; y = sy; continue; }
    const a = t.slice(i, i + n).map(Number);
    i += n;
    const rx = rel ? x : 0, ry = rel ? y : 0;
    switch (up) {
      case "M": x = rx + a[0]; y = ry + a[1]; sx = x; sy = y; hit(x, y); cmd = rel ? "l" : "L"; break;
      case "L": case "T": x = rx + a[0]; y = ry + a[1]; hit(x, y); break;
      case "H": x = rx + a[0]; hit(x, y); break;
      case "V": y = ry + a[0]; hit(x, y); break;
      case "C": hit(rx + a[0], ry + a[1]); hit(rx + a[2], ry + a[3]); x = rx + a[4]; y = ry + a[5]; hit(x, y); break;
      case "S": case "Q": hit(rx + a[0], ry + a[1]); x = rx + a[2]; y = ry + a[3]; hit(x, y); break;
      case "A": x = rx + a[5]; y = ry + a[6]; hit(x, y); break;
    }
  }
  return box;
}

// ── Clustering ────────────────────────────────────────────────────────────

const near = (a, b) =>
  a.minX - GAP <= b.maxX && b.minX - GAP <= a.maxX &&
  a.minY - GAP <= b.maxY && b.minY - GAP <= a.maxY;

const union = (a, b) => ({
  minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY),
});

function cluster(subpaths) {
  const groups = [];
  for (const sp of subpaths) {
    const touching = groups.filter((g) => near(g.bbox, sp.bbox));
    if (!touching.length) { groups.push({ bbox: sp.bbox, parts: [sp] }); continue; }
    // Merge every touching group plus this subpath into one
    const merged = touching.reduce(
      (acc, g) => ({ bbox: union(acc.bbox, g.bbox), parts: acc.parts.concat(g.parts) }),
      { bbox: sp.bbox, parts: [sp] },
    );
    for (const g of touching) groups.splice(groups.indexOf(g), 1);
    groups.push(merged);
  }
  return groups;
}

/** Row-major order (top row left→right, then the next row). */
function sortRowMajor(groups) {
  const rowH = Math.max(...groups.map((g) => g.bbox.maxY - g.bbox.minY)) * 0.6;
  return groups
    .map((g) => ({ ...g, cy: (g.bbox.minY + g.bbox.maxY) / 2, cx: (g.bbox.minX + g.bbox.maxX) / 2 }))
    .sort((a, b) => (Math.abs(a.cy - b.cy) > rowH ? a.cy - b.cy : a.cx - b.cx));
}

// ── Output ────────────────────────────────────────────────────────────────

function squareViewBox({ minX, minY, maxX, maxY }) {
  const side = Math.max(maxX - minX, maxY - minY) * (1 + PAD * 2);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const r = (v) => Math.round(v * 10) / 10;
  return `${r(cx - side / 2)} ${r(cy - side / 2)} ${r(side)} ${r(side)}`;
}

function standaloneSvg(skull, px, fill) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${skull.viewBox}"><path fill="${fill}" fill-rule="evenodd" d="${skull.d}"/></svg>`;
}

async function contactSheet(skulls, px, cols = 5) {
  await mkdir(REF, { recursive: true });
  const cell = px + 16;
  const rows = Math.ceil(skulls.length / cols);
  const tiles = await Promise.all(
    skulls.map(async (s, i) => ({
      input: await sharp(Buffer.from(standaloneSvg(s, px, "#f5f2ee"))).png().toBuffer(),
      left: (i % cols) * cell + 8,
      top: Math.floor(i / cols) * cell + 8,
    })),
  );
  const out = path.join(REF, `skulls-${px}px.png`);
  await sharp({
    create: { width: cols * cell, height: rows * cell, channels: 4, background: { r: 27, g: 26, b: 26, alpha: 1 } },
  })
    .composite(tiles)
    .png()
    .toFile(out);
  console.log(`sheet: docs/art-ref/${path.basename(out)}`);
}

const svg = await readFile(SRC, "utf8");
const d = svg.match(/<path[^>]*\sd="([^"]+)"/s)?.[1]?.replace(/\s+/g, " ");
if (!d) throw new Error("no <path d=…> in sheet");

const groups = sortRowMajor(cluster(splitSubpaths(d)));
const skulls = groups.map((g, i) => ({
  id: `skull-${String(i + 1).padStart(2, "0")}`,
  viewBox: squareViewBox(g.bbox),
  d: g.parts.map((p) => p.d).join(" "),
}));

const ts = `// GENERATED by scripts/skull-art/split.mjs from scripts/skull-art/skulls-sheet.svg.
// Do not edit by hand — re-run the script after changing the sheet.
//
// Each skull is monochrome path data on its own square viewBox, rendered by
// components/SkullAvatar.tsx and tinted at render time.

export interface SkullArt {
  id: SkullId;
  viewBox: string;
  d: string;
}

export const SKULL_IDS = [
${skulls.map((s) => `  "${s.id}",`).join("\n")}
] as const;

export type SkullId = (typeof SKULL_IDS)[number];

export const SKULLS: Record<SkullId, SkullArt> = {
${skulls.map((s) => `  "${s.id}": {\n    id: "${s.id}",\n    viewBox: "${s.viewBox}",\n    d: "${s.d}",\n  },`).join("\n")}
};
`;
await mkdir(path.dirname(OUT_TS), { recursive: true });
await writeFile(OUT_TS, ts);
console.log(`${skulls.length} skulls → assets/characters/skulls.ts`);
for (const g of groups) {
  const b = g.bbox;
  console.log(`  ${Math.round(b.minX)},${Math.round(b.minY)} ${Math.round(b.maxX - b.minX)}x${Math.round(b.maxY - b.minY)}  parts=${g.parts.length}`);
}

if (process.argv.includes("--sheet")) {
  await contactSheet(skulls, 48);
  await contactSheet(skulls, 128);
}
