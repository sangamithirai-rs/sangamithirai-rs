// Photo -> 40x40 grid. Returns { cells: [[lum 0..1 | null] x 40] x 40 } where null = plain background.
import sharp from "sharp";
import { existsSync } from "node:fs";

const N = 40;

async function placeholder() {
  // neutral head-and-shoulders silhouette, only used until photo.jpg exists
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#f4f4f4"/>
    <ellipse cx="200" cy="420" rx="170" ry="130" fill="#3a3a3a"/><rect x="170" y="230" width="60" height="70" fill="#5a5a5a"/>
    <ellipse cx="200" cy="170" rx="82" ry="98" fill="#7a7a7a"/><path d="M110 150 Q200 40 290 150 Q290 70 200 62 Q110 70 110 150Z" fill="#1c1c1c"/></svg>`;
  return Buffer.from(svg);
}

export async function portraitCells(file, crop) {
  const have = file && existsSync(file);
  if (!have) console.warn(`render: ${file} not found, using a placeholder silhouette. Add your photo there and render again.`);
  let img = sharp(have ? file : await placeholder()).rotate();
  if (crop) img = img.extract(crop);
  const base = img.resize(N, N, { fit: "cover", position: "attention", kernel: "lanczos3" });
  const { data } = await base.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true }); // RGB, 40x40
  const rgb = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const lumOf = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  // Background = everything reachable from the picture's edge through SMOOTH colour changes.
  // (Studio backdrops are gradients, so a single "background colour" does not work.)
  // Done at 4x resolution so hair edges stay sharp, then reduced to the 40x40 grid.
  const S = N * 4;
  const big = await img.clone().resize(S, S, { fit: "cover", position: "attention", kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
  const at = (i) => [big[i * 3], big[i * 3 + 1], big[i * 3 + 2]];
  const step = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const STEP = 4; // max colour jump between neighbours; the backdrop is smooth, hair and clothes edges are not
  const MIN_LUM = 42; // the backdrop is never as dark as black clothes
  const isBg = new Uint8Array(S * S), stack = [];
  const seed = (x, y) => { const i = y * S + x; if (!isBg[i] && at(i)[1] >= MIN_LUM) { isBg[i] = 1; stack.push(i); } };
  for (let k = 0; k < S; k++) { seed(k, 0); seed(0, k); seed(S - 1, k); }
  while (stack.length) {
    const i = stack.pop(), x = i % S, y = (i / S) | 0, p = at(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
      const j = ny * S + nx;
      if (!isBg[j] && step(p, at(j)) < STEP && at(j)[1] >= MIN_LUM) { isBg[j] = 1; stack.push(j); }
    }
  }
  const bgCell = (x, y) => { let n = 0; for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) n += isBg[(y * 4 + dy) * S + x * 4 + dx]; return n > 9; };

  // brightness: local contrast first (CLAHE) so eyes, lips and nose survive at 40x40, then shrink
  const g = await img.clone().resize(S, S, { fit: "cover", position: "attention", kernel: "lanczos3" }).greyscale()
    .clahe({ width: 24, height: 24, maxSlope: 9 }).resize(N, N, { kernel: "lanczos3" }).raw().toBuffer();
  const lums = [];
  for (let i = 0; i < N * N; i++) lums.push(g[i] / 255);
  const fg = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!bgCell(x, y)) fg.push(lums[y * N + x]);
  fg.sort((a, b) => a - b);
  const lo = fg[Math.floor(fg.length * 0.05)] ?? 0, hi = fg[Math.floor(fg.length * 0.95)] ?? 1;

  const cells = [];
  for (let y = 0; y < N; y++) {
    const row = [];
    for (let x = 0; x < N; x++) {
      if (bgCell(x, y)) { row.push(null); continue; }
      const l = Math.min(1, Math.max(0, (lums[y * N + x] - lo) / Math.max(0.0001, hi - lo)));
      row.push(Math.pow(l, 0.8));
    }
    cells.push(row);
  }
  return cells;
}

// luminance -> shade index 0..6. Light mode: dark pixels are the strongest squares. Dark mode: bright pixels are.
export const shadeIndex = (lum, modeName) => Math.max(0, Math.min(6, Math.round((modeName === "light" ? 1 - lum : lum) * 6)));
