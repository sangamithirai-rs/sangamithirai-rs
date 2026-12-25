// Card engine: collects shapes + text, writes CSS keyframes (no JS, no hover, no outside files),
// embeds a subset of JetBrains Mono as base64, and returns one self-contained SVG string.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import subsetFont from "subset-font";

const require = createRequire(import.meta.url);
export const CW = 0.6; // monospace advance (em)
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r1 = (n) => Math.round(n * 10) / 10;

async function fontBuffer(weight) {
  const p = require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff2`);
  return readFile(p);
}
const fontCache = {};

// each animation kind: how it starts (0%..start) and how it lands
const KINDS = {
  pop:  { dur: 0.5, from: "opacity:0;transform:scale(.2)", mid: "opacity:1;transform:scale(1.18)", to: "opacity:1;transform:scale(1)", origin: "center" },
  fade: { dur: 0.6, from: "opacity:0", mid: null, to: "opacity:1", origin: "center" },
  drop: { dur: 0.45, from: "opacity:0;transform:translateY(-34px)", mid: "opacity:1;transform:translateY(3px)", to: "opacity:1;transform:translateY(0)", origin: "center" },
  flip: { dur: 0.6, from: "opacity:0;transform:scaleX(0)", mid: "opacity:1;transform:scaleX(1.08)", to: "opacity:1;transform:scaleX(1)", origin: "center" },
  grow: { dur: 1.0, from: "transform:scaleY(0)", mid: null, to: "transform:scaleY(1)", origin: "50% 0%" },
  bar:  { dur: 0.5, from: "opacity:0;transform:scaleX(0)", mid: null, to: "opacity:1;transform:scaleX(1)", origin: "0% 50%" },
  type: { dur: 0.5, from: "opacity:0;transform:translateX(-10px)", mid: null, to: "opacity:1;transform:translateX(0)", origin: "center" },
};

export class Card {
  constructor({ w, h, mode, modeName, cycle = 12, title, desc, rx = 18 }) {
    Object.assign(this, { w, h, mode, modeName, cycle, title, desc, rx });
    this.parts = [];
    this.used = new Map(); // "kind:bucket" -> {kind, start}
    this.chars = { 400: new Set(), 700: new Set() };
    this.extraCss = "";
  }
  cls(kind, delay) {
    const start = Math.max(0, Math.round(delay * 10) / 10);
    const key = `${kind}${Math.round(start * 10)}`;
    this.used.set(key, { kind, start });
    return key;
  }
  // raw markup, optionally animated: the animated element must not carry its own transform attribute
  add(markup) { this.parts.push(markup); return this; }
  rect(x, y, w, h, { fill, rx = 0, stroke, sw = 1, kind, delay = 0, cls = "", op } = {}) {
    const c = [cls, kind ? this.cls(kind, delay) : ""].filter(Boolean).join(" ");
    return this.add(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"${rx ? ` rx="${rx}"` : ""}${fill ? ` fill="${fill}"` : ""}${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ""}${op != null ? ` opacity="${op}"` : ""}${c ? ` class="${c}"` : ""}/>`);
  }
  text(x, y, str, { size = 20, weight = 400, fill, anchor = "start", kind, delay = 0, cls = "", op } = {}) {
    str = String(str);
    for (const ch of str) this.chars[weight].add(ch);
    const c = [cls, kind ? this.cls(kind, delay) : ""].filter(Boolean).join(" ");
    return this.add(`<text x="${r1(x)}" y="${r1(y)}" font-size="${size}" font-weight="${weight}" fill="${fill ?? this.mode.text}"${anchor !== "start" ? ` text-anchor="${anchor}"` : ""}${op != null ? ` opacity="${op}"` : ""}${c ? ` class="${c}"` : ""}>${esc(str)}</text>`);
  }
  // wrap `str` into lines of at most maxChars characters
  static wrap(str, maxChars, maxLines = 99) {
    const words = String(str).split(/\s+/); const lines = []; let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > maxChars) { if (cur) lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/.{1,2}$/, "") + "…"; }
    return lines;
  }
  group(inner, { kind, delay = 0, cls = "" } = {}) {
    const c = [cls, kind ? this.cls(kind, delay) : ""].filter(Boolean).join(" ");
    return this.add(`<g${c ? ` class="${c}"` : ""}>${inner}</g>`);
  }

  async finish() {
    // ---- font (only the characters this card uses) ----
    let faces = "";
    for (const wt of [400, 700]) {
      const text = [...this.chars[wt]].join("");
      if (!text) continue;
      fontCache[wt] ??= await fontBuffer(wt);
      const out = await subsetFont(fontCache[wt], text, { targetFormat: "woff2" });
      const isWoff2 = out.subarray(0, 4).toString() === "wOF2";
      faces += `@font-face{font-family:JB;font-weight:${wt};src:url(data:font/${isWoff2 ? "woff2" : "woff"};base64,${Buffer.from(out).toString("base64")}) format("${isWoff2 ? "woff2" : "woff"}")}`;
    }
    // ---- keyframes: each element has its own start time inside one shared loop ----
    const T = this.cycle;
    let kf = "", rules = "";
    for (const [key, { kind, start }] of this.used) {
      const k = KINDS[kind];
      const a = (start / T) * 100, d = (k.dur / T) * 100;
      const f = (v) => v.toFixed(2) + "%";
      const frames = k.mid
        ? `0%,${f(a)}{${k.from}}${f(a + d * 0.6)}{${k.mid}}${f(a + d)},100%{${k.to}}`
        : `0%,${f(a)}{${k.from}}${f(a + d)},100%{${k.to}}`;
      kf += `@keyframes ${key}{${frames}}`;
      rules += `.${key}{animation:${key} ${T}s linear infinite;transform-origin:${k.origin}}`;
    }
    const clear = `@keyframes clr{0%,86%{opacity:1}91%,99.8%{opacity:0}100%{opacity:1}}.clr{animation:clr ${T}s linear infinite}`;
    const css = `${faces}text{font-family:JB,'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace}` +
      `[class]{transform-box:fill-box}${rules}${kf}${clear}${this.extraCss}` +
      `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
    const { w, h, mode, rx } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="t d">` +
      `<title id="t">${esc(this.title)}</title><desc id="d">${esc(this.desc)}</desc><style>${css}</style>` +
      `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${rx}" fill="${mode.card}" stroke="${mode.border}" stroke-width="2"/>` +
      `<g class="clr">${this.parts.join("")}</g></svg>`;
  }
}
