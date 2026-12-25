// Draws every card twice (light + dark) into profile/cards/ and writes README.md.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { MODES, ramp, lerpHex } from "./lib/palette.mjs";
import { Card, CW } from "./lib/svg.mjs";
import { iconMarkup } from "./lib/icons.mjs";
import { layoutText } from "./lib/pixelfont.mjs";
import { portraitCells, shadeIndex } from "./lib/photo.mjs";
import { sampleData } from "./lib/sample.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const cfg = JSON.parse(await readFile(path.join(here, "config.json"), "utf8"));
const dataFile = path.join(here, "data", "github.json");
const data = existsSync(dataFile) ? JSON.parse(await readFile(dataFile, "utf8")) : sampleData();
const isSample = !!data.sample;
console.log(isSample ? "render: no fetched data, using SAMPLE data (cards will say so)." : `render: using fetched data from ${data.fetchedAt}.`);

const photoCells = await portraitCells(path.resolve(root, cfg.photo), cfg.photoCrop);

// ---------- tiny helpers ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso) => { const d = new Date(iso + "T00:00:00Z"); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
const fmtDateY = (iso) => `${fmtDate(iso)}, ${iso.slice(0, 4)}`;
const fmtNum = (n) => (n >= 10000 ? (n / 1000).toFixed(0) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
const shortHash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 7);
const sampleTag = (c, w) => { if (isSample) c.text(w - 30, 44, "Sample data", { size: 14, fill: c.mode.muted, anchor: "end", kind: "fade", delay: 0.2 }); };
const label = (c, str) => {
  for (let i = 0; i < 3; i++) c.rect(34 + i * 14, 33, 10, 10, { fill: c.mode.sq[[1, 2, 4][i]], rx: 2.4, kind: "pop", delay: 0.1 + i * 0.1 });
  c.text(86, 43, str, { size: 16, fill: c.mode.muted, kind: "fade", delay: 0.4 });
};

const cards = []; // { id, w, h, alt, build(mode, modeName) -> Card }
const def = (id, w, h, alt, build) => cards.push({ id, w, h, alt, build });

// =====================================================================
// 1. HEADER 1280x420
// =====================================================================
{
  const W = 1280, H = 420;
  const name = layoutText(cfg.name);
  def("header", W, H, `${cfg.name}: ${cfg.role}. ${cfg.location}.`, (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 14, title: `${cfg.name}, profile header`, desc: `${cfg.role}. ${cfg.location}.` });
    // portrait: 40x40 rounded squares in 7 shades, plain background stays empty
    const shades = ramp(mode, 7), p = 9.25, s = 7.6, px = 44, py = 24;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const lum = photoCells[y][x];
      const delay = 0.2 + ((x + y) / 78) * 2.4;
      if (lum == null) c.rect(px + x * p, py + y * p, s, s, { fill: mode.sq[0], rx: 2, op: 0.55, kind: "pop", delay });
      else c.rect(px + x * p, py + y * p, s, s, { fill: shades[shadeIndex(lum, mn)], rx: 2, kind: "pop", delay });
    }
    // name grid: random contribution graph, then the name lights up left to right.
    // Long names are split over two lines so the letters stay readable (config.nameBreak, e.g. "SANGAMI|THIRAI").
    const up = cfg.name.toUpperCase();
    const lines = (cfg.nameBreak ?? (up.length > 8 ? `${up.slice(0, Math.ceil(up.length / 2))}|${up.slice(Math.ceil(up.length / 2))}` : up)).split("|");
    const lay = lines.map(layoutText);
    const widest = Math.max(...lay.map((l) => l.cols));
    const gx = 468, cols = widest + 4, rowsN = lines.length === 1 ? 11 : 2 + lines.length * 8 - 1 + 2;
    const pitch = Math.min(13, (W - 44 - gx) / cols), sz = pitch * 0.82;
    const gy = lines.length === 1 ? Math.round((H - (rowsN * pitch + 114)) / 2) : 34; // one line: centre the block vertically
    const rnd = mulberry32(7);
    const litCells = [];
    lay.forEach((l, li) => {
      const offC = Math.floor((cols - l.cols) / 2), offR = lines.length === 1 ? 2 : 2 + li * 8;
      for (const [cc, rr] of l.cells) litCells.push({ col: cc + offC, row: rr + offR, cc: cc + offC, li });
    });
    const lit = new Set(litCells.map((q) => `${q.col},${q.row}`));
    for (let col = 0; col < cols; col++) for (let row = 0; row < rowsN; row++) {
      if (lit.has(`${col},${row}`)) continue; // drawn by the name layer below
      const r = rnd(), lvl = r < 0.68 ? 0 : r < 0.92 ? 1 : 2;
      c.rect(gx + col * pitch, gy + row * pitch, sz, sz, { fill: mode.sq[lvl], rx: 1.8, kind: "pop", delay: 0.3 + col * 0.03 });
    }
    for (const q of litCells) c.rect(gx + q.col * pitch, gy + q.row * pitch, sz, sz, { fill: mode.sq[4], rx: 1.8, kind: "pop", delay: 3.0 + q.cc * 0.07 + q.li * 0.25 });
    // soft light sweeping across the grid
    const gw = cols * pitch, gh = rowsN * pitch;
    const sweepCol = mn === "light" ? "#FFFFFF" : "#BFE0FF";
    c.extraCss += `@keyframes sweep{0%,46%{transform:translateX(-200px);opacity:0}48%{opacity:1}64%{transform:translateX(${Math.round(gw + 60)}px);opacity:1}66%,100%{transform:translateX(${Math.round(gw + 60)}px);opacity:0}}.sweep{animation:sweep 14s linear infinite;transform-box:view-box}`;
    c.add(`<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="${sweepCol}" stop-opacity="0"/><stop offset=".5" stop-color="${sweepCol}" stop-opacity="${mn === "light" ? 0.55 : 0.4}"/><stop offset="1" stop-color="${sweepCol}" stop-opacity="0"/></linearGradient><clipPath id="gc"><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}"/></clipPath></defs>`);
    c.add(`<g clip-path="url(#gc)"><rect class="sweep" x="${gx}" y="${gy}" width="180" height="${gh}" fill="url(#sw)" opacity="0"/></g>`);
    const ty = gy + gh + 46, avail = W - 44 - gx;
    const rs = Math.min(28, Math.floor(avail / (cfg.role.length * CW)));
    c.text(gx, ty, cfg.role, { size: rs, weight: 700, kind: "type", delay: 5.6 });
    c.text(gx, ty + 36, cfg.location, { size: 21, fill: mode.muted, kind: "type", delay: 6.0 });
    c.text(gx, ty + 68, `github.com/${cfg.username}`, { size: 17, fill: mode.sq[3], kind: "type", delay: 6.4 });
    return c;
  });
}

// =====================================================================
// 2. ABOUT: git log --graph
// =====================================================================
{
  const W = 1280, rowH = 68, top = 112, n = cfg.about.length, H = top + (n - 1) * rowH + 70;
  def("about", W, H, "About, as a git log: " + cfg.about.map((a) => `${a.message} (${a.date})`).join("; "), (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 12, title: "About", desc: "About me as git commits, newest first." });
    label(c, "git log --graph --decorate");
    const gxl = 70;
    c.extraCss += `@keyframes growl{0%,3%{transform:scaleY(0)}${(3 + (n * 0.6 / 12) * 100).toFixed(1)}%,100%{transform:scaleY(1)}}.growl{animation:growl 12s linear infinite;transform-origin:50% 0%}`;
    c.rect(gxl - 3, top - 4, 6, (n - 1) * rowH + 8, { fill: mode.sq[2], cls: "growl" });
    cfg.about.forEach((a, i) => {
      const y = top + i * rowH, d = 0.5 + i * 0.6;
      c.rect(gxl - 11, y - 11, 22, 22, { fill: i === 0 ? mode.sq[4] : mode.sq[3], rx: 5, kind: "pop", delay: d });
      const hash = shortHash(a.message);
      let x = 118;
      c.text(x, y + 7, hash, { size: 22, weight: 700, fill: mode.sq[3], kind: "type", delay: d + 0.1 });
      x += hash.length * 22 * CW + 18;
      if (i === 0) { const tag = "(HEAD -> main)"; c.text(x, y + 7, tag, { size: 22, weight: 700, fill: mode.sq[2], kind: "type", delay: d + 0.2 }); x += tag.length * 22 * CW + 18; }
      const maxMsg = Math.floor((W - 44 - 120 - x) / (22 * CW));
      const msg = a.message.length > maxMsg ? a.message.slice(0, maxMsg - 1) + "…" : a.message;
      c.text(x, y + 7, msg, { size: 22, kind: "type", delay: d + 0.3 });
      c.text(W - 44, y + 7, a.date, { size: 18, fill: mode.muted, anchor: "end", kind: "type", delay: d + 0.3 });
    });
    return c;
  });
}

// =====================================================================
// 3. STACK: 8 tiles per row, flipping in
// =====================================================================
{
  const W = 1280, per = 8, gap = 14, tw = Math.floor((W - 80 - gap * (per - 1)) / per), th = 148;
  const rows = Math.ceil(cfg.stack.length / per), H = 84 + rows * (th + gap) + 20;
  def("stack", W, H, "Stack: " + cfg.stack.map((s) => s.name).join(", "), (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 12, title: "Stack", desc: "Tools I use." });
    label(c, "stack");
    cfg.stack.forEach((s, i) => {
      const x = 40 + (i % per) * (tw + gap), y = 70 + Math.floor(i / per) * (th + gap);
      let g = `<rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="14" fill="${mode.sq[0]}" stroke="${mode.border}" stroke-width="1.5"/>`;
      g += iconMarkup(s.icon, x + tw / 2 - 24, y + 28, 48, mode.sq[3]);
      for (const ch of s.name) c.chars[700].add(ch);
      g += `<text x="${(x + tw / 2).toFixed(1)}" y="${y + 114}" font-size="18" font-weight="700" fill="${mode.text}" text-anchor="middle">${s.name.replace(/&/g, "&amp;")}</text>`;
      c.group(g, { kind: "flip", delay: 0.4 + i * 0.13 });
    });
    return c;
  });
}

// =====================================================================
// 4. STATS (half width): towers of blocks, log scale
// =====================================================================
{
  const W = 630, H = 420;
  def("stats", W, H, "Stats: " + Object.entries(data.totals).map(([k, v]) => `${v} ${k}`).join(", ") + (isSample ? " (sample data)" : ""), (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 11, title: "Stats", desc: "Commits, pull requests, issues, stars and repositories as towers of blocks, log scale." });
    label(c, "stats --log");
    sampleTag(c, W);
    const items = [["commits", data.totals.commits], ["PRs", data.totals.pullRequests], ["issues", data.totals.issues], ["stars", data.totals.stars], ["repos", data.totals.repos]];
    const maxB = 12, bh = 20, bg = 4, base = 346, tw = 70, pitch = (W - 80) / 5, shades = ramp(mode, maxB);
    items.forEach(([name, v], i) => {
      const x = 40 + i * pitch + (pitch - tw) / 2, t0 = 0.4 + i * 0.4;
      const nb = v <= 0 ? 0 : Math.max(1, Math.round((Math.log10(v + 1) / Math.log10(10001)) * maxB));
      if (nb === 0) c.rect(x, base - bh, tw, bh, { fill: mode.sq[0], rx: 4 });
      for (let j = 0; j < nb; j++) c.rect(x, base - (j + 1) * (bh + bg) + bg, tw, bh, { fill: shades[j], rx: 4, kind: "drop", delay: t0 + j * 0.09 });
      const topY = base - Math.max(1, nb) * (bh + bg) + bg - 14;
      c.text(x + tw / 2, topY, fmtNum(v), { size: 24, weight: 700, anchor: "middle", kind: "fade", delay: t0 + nb * 0.09 + 0.3 });
      c.text(x + tw / 2, base + 34, name, { size: 17, fill: mode.muted, anchor: "middle", kind: "fade", delay: t0 });
    });
    c.rect(34, base + 4, W - 68, 3, { fill: mode.border, rx: 1.5 });
    return c;
  });
}

// =====================================================================
// 5. LANGUAGES (half width): 10x10, each square 1%
// =====================================================================
{
  const W = 630, H = 420;
  const langs = data.languages.slice(0, 5), total = data.languages.reduce((a, l) => a + l.size, 0) || 1;
  const rawP = [...langs.map((l) => (l.size / total) * 100), 100 - langs.reduce((a, l) => a + (l.size / total) * 100, 0)];
  const floors = rawP.map(Math.floor); let left = 100 - floors.reduce((a, b) => a + b, 0);
  rawP.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { floors[i]++; left--; } });
  const entries = [...langs.map((l, i) => [l.name, floors[i]]), ["Other", floors[5]]].filter(([, p]) => p > 0);
  def("languages", W, H, "Languages: " + entries.map(([n, p]) => `${n} ${p}%`).join(", ") + (isSample ? " (sample data)" : ""), (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 12, title: "Languages", desc: "Share of code by language, each square is 1%." });
    label(c, "languages --by-size");
    sampleTag(c, W);
    const gx = 40, gy = 86, pitch = 31, sz = 26, cols = ramp(mode, 5).reverse(), other = lerpHex(mode.sq[1], mode.muted, 0.35);
    const colorOf = (i, name) => (name === "Other" ? other : cols[i]);
    for (let k = 0; k < 100; k++) c.rect(gx + (k % 10) * pitch, gy + Math.floor(k / 10) * pitch, sz, sz, { fill: mode.sq[0], rx: 5 });
    let k = 0;
    entries.forEach(([name, p], i) => { for (let j = 0; j < p; j++, k++) c.rect(gx + (k % 10) * pitch, gy + Math.floor(k / 10) * pitch, sz, sz, { fill: colorOf(i, name), rx: 5, kind: "pop", delay: 0.4 + k * 0.03 }); });
    entries.forEach(([name, p], i) => {
      const y = 112 + i * 46, d = 0.8 + i * 0.5;
      c.rect(372, y - 16, 22, 22, { fill: colorOf(i, name), rx: 5, kind: "pop", delay: d });
      c.text(406, y + 2, name.length > 11 ? name.slice(0, 10) + "…" : name, { size: 21, kind: "type", delay: d });
      c.text(W - 36, y + 2, `${p}%`, { size: 21, weight: 700, anchor: "end", kind: "fade", delay: d + 0.2 });
    });
    return c;
  });
}

// =====================================================================
// 6. STREAK: year graph, longest streak lights up day by day
// =====================================================================
{
  const W = 1280, H = 348;
  const days = data.contributions.days;
  const dow = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
  const first = dow(days[0].date);
  const weeks = Math.ceil((days.length + first) / 7);
  // streaks
  let best = { len: 0, s: 0, e: -1 }, run = 0, rs = 0;
  days.forEach((d, i) => { if (d.count > 0) { if (run === 0) rs = i; run++; if (run > best.len) best = { len: run, s: rs, e: i }; } else run = 0; });
  let ce = days.length - 1; if (days[ce].count === 0) ce--;
  let cs = ce; while (cs >= 0 && days[cs].count > 0) cs--; cs++;
  const cur = ce >= cs && ce >= 0 ? { len: ce - cs + 1, s: cs, e: ce } : { len: 0 };
  const maxC = Math.max(1, ...days.map((d) => d.count));
  const lvl = (n) => (n === 0 ? 0 : n <= maxC * 0.25 ? 1 : n <= maxC * 0.5 ? 2 : n <= maxC * 0.75 ? 3 : 4);
  def("streak", W, H, `Streak: ${data.contributions.total} contributions in the last year, current streak ${cur.len} days, longest streak ${best.len} days.` + (isSample ? " (sample data)" : ""), (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 14, title: "Streak", desc: "Contribution graph for the last year with the longest streak highlighted." });
    label(c, "contributions --year");
    sampleTag(c, W);
    const pitch = 15.4, sz = 12.4, gx = 44, gy = 108;
    let lastMonth = -1, lastLabelCol = -9;
    days.forEach((d, i) => {
      const col = Math.floor((i + first) / 7), row = (i + first) % 7;
      const m = Number(d.date.slice(5, 7));
      if (row === 0 && m !== lastMonth && col < weeks - 2) { lastMonth = m; if (col - lastLabelCol >= 3) { lastLabelCol = col; c.text(gx + col * pitch, gy - 14, MONTHS[m - 1], { size: 13, fill: mode.muted, kind: "fade", delay: 0.3 + col * 0.04 }); } }
      c.rect(gx + col * pitch, gy + row * pitch, sz, sz, { fill: mode.sq[lvl(d.count)], rx: 2.6, kind: "pop", delay: 0.3 + col * 0.04 });
    });
    if (best.len > 0) {
      const step = Math.min(0.1, 4.4 / best.len), lightC = mn === "light" ? "#061B4A" : "#D6EBFF";
      for (let i = best.s; i <= best.e; i++) {
        const col = Math.floor((i + first) / 7), row = (i + first) % 7;
        c.rect(gx + col * pitch - 1, gy + row * pitch - 1, sz + 2, sz + 2, { fill: lightC, rx: 3, stroke: mode.sq[3], sw: 1.5, kind: "pop", delay: 4.6 + (i - best.s) * step });
      }
    }
    const ly = gy + 7 * pitch + 30;
    c.text(gx, ly + 4, "Less", { size: 14, fill: mode.muted, kind: "fade", delay: 1 });
    for (let i = 0; i < 5; i++) c.rect(gx + 46 + i * 20, ly - 10, 14, 14, { fill: mode.sq[i], rx: 3, kind: "pop", delay: 1 + i * 0.1 });
    c.text(gx + 156, ly + 4, "More", { size: 14, fill: mode.muted, kind: "fade", delay: 1.5 });
    c.text(gx + 230, ly + 4, `${fmtDateY(days[0].date)} to ${fmtDateY(days[days.length - 1].date)}`, { size: 14, fill: mode.muted, kind: "fade", delay: 1.5 });
    // numbers beside the graph
    const sx = 940;
    const blocks = [
      [String(data.contributions.total), "contributions, last year", `${fmtDate(days[0].date)} to ${fmtDate(days[days.length - 1].date)}`],
      [`${cur.len} days`, "current streak", cur.len ? `${fmtDate(days[cur.s].date)} to ${fmtDate(days[cur.e].date)}` : "no active streak"],
      [`${best.len} days`, "longest streak", best.len ? `${fmtDate(days[best.s].date)} to ${fmtDate(days[best.e].date)}` : "none yet"],
    ];
    blocks.forEach(([big, lab, sub], i) => {
      const y = 100 + i * 94, d = 1.2 + i * 0.5;
      c.text(sx, y, big, { size: 38, weight: 700, fill: i === 2 ? mode.sq[3] : mode.text, kind: "type", delay: d });
      c.text(sx, y + 25, lab, { size: 16, fill: mode.muted, kind: "type", delay: d + 0.1 });
      c.text(sx, y + 46, sub, { size: 14, fill: mode.sq[3], kind: "type", delay: d + 0.2 });
    });
    return c;
  });
}

// =====================================================================
// 7. PROJECTS: heading + four half-width cards
// =====================================================================
{
  const W = 1280, H = 110;
  def("projects-head", W, H, `Projects: ${cfg.projects.length} repositories`, (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 10, title: "Projects", desc: "Selected projects." });
    for (let i = 0; i < 5; i++) c.rect(40 + i * 24, 40, 18, 18, { fill: mode.sq[Math.min(4, i)], rx: 4, kind: "pop", delay: 0.2 + i * 0.12 });
    c.text(176, 58, "ls projects/", { size: 34, weight: 700, kind: "type", delay: 0.6 });
    c.text(W - 40, 58, `${cfg.projects.length} repositories`, { size: 20, fill: mode.muted, anchor: "end", kind: "fade", delay: 1.0 });
    return c;
  });
  const pw = 630, ph = 236;
  cfg.projects.forEach((p, idx) => {
    const lang = (() => { const r = data.repos?.find((r) => p.repo && r.name.toLowerCase() === p.repo.toLowerCase()); return r?.language ?? p.language ?? null; })();
    def(`project-${idx}`, pw, ph, `${p.name}: ${p.description} ${[lang, ...p.tags].filter(Boolean).join(", ")}.`, (mode, mn) => {
      const c = new Card({ w: pw, h: ph, mode, modeName: mn, cycle: 10 + (idx % 3), title: p.name, desc: p.description });
      for (let i = 0; i < 4; i++) c.rect(34 + (i % 2) * 14, 34 + Math.floor(i / 2) * 14, 10, 10, { fill: mode.sq[[1, 3, 2, 4][i]], rx: 2.4, kind: "pop", delay: 0.1 + i * 0.1 });
      c.text(78, 58, p.name, { size: 30, weight: 700, kind: "type", delay: 0.4 });
      Card.wrap(p.description, Math.floor((pw - 72) / (19 * CW)), 3).forEach((ln, i) => c.text(36, 106 + i * 30, ln, { size: 19, fill: mode.muted, kind: "type", delay: 0.7 + i * 0.15 }));
      let x = 36; const y = ph - 54;
      if (lang) { c.rect(x, y - 15, 16, 16, { fill: mode.sq[3], rx: 4, kind: "pop", delay: 1.4 }); c.text(x + 26, y, lang, { size: 17, weight: 700, kind: "fade", delay: 1.5 }); x += 26 + lang.length * 17 * CW + 22; }
      p.tags.forEach((t, i) => {
        const w = t.length * 15 * CW + 24;
        if (x + w > pw - 30) return;
        c.rect(x, y - 21, w, 30, { fill: mode.sq[0], rx: 7, stroke: mode.border, sw: 1.5, kind: "pop", delay: 1.6 + i * 0.12 });
        c.text(x + w / 2, y - 1, t, { size: 15, fill: mode.muted, anchor: "middle", kind: "fade", delay: 1.7 + i * 0.12 });
        x += w + 10;
      });
      return c;
    });
  });
}

// =====================================================================
// 8. LINKS: four small buttons
// =====================================================================
cfg.links.forEach((l, i) => {
  const W = 320, H = 110;
  def(`link-${i}`, W, H, `${l.label}: ${l.text}`, (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 10 + i * 0.5, title: l.label, desc: l.url, rx: 16 });
    c.group(iconMarkup(l.icon, 28, 32, 44, mode.sq[3]), { kind: "pop", delay: 0.3 + i * 0.15 });
    c.text(90, 54, l.label, { size: 24, weight: 700, kind: "type", delay: 0.5 + i * 0.15 });
    c.text(90, 82, l.text.length > 20 ? l.text.slice(0, 19) + "…" : l.text, { size: 15, fill: mode.muted, kind: "type", delay: 0.7 + i * 0.15 });
    for (let k = 0; k < 4; k++) c.rect(W - 28 - (3 - k) * 11, 20, 8, 8, { fill: mode.sq[k + 1], rx: 2, kind: "pop", delay: 1 + k * 0.12 });
    return c;
  });
});

// =====================================================================
// 9. FOOTER: git push
// =====================================================================
{
  const W = 1280, H = 200;
  def("footer", W, H, `${cfg.footer.command}: ${cfg.footer.done}`, (mode, mn) => {
    const c = new Card({ w: W, h: H, mode, modeName: mn, cycle: 12, title: "Footer", desc: cfg.footer.command });
    c.text(40, 62, "$", { size: 26, weight: 700, fill: mode.sq[3], kind: "type", delay: 0.2 });
    c.text(72, 62, cfg.footer.command, { size: 26, weight: 700, kind: "type", delay: 0.5 });
    const n = 48, pitch = (W - 80) / n, sz = pitch * 0.78;
    for (let i = 0; i < n; i++) c.rect(40 + i * pitch, 92, sz, 26, { fill: mode.sq[0], rx: 4 });
    for (let i = 0; i < n; i++) c.rect(40 + i * pitch, 92, sz, 26, { fill: mode.sq[Math.min(4, 1 + Math.floor((i / n) * 4))], rx: 4, kind: "pop", delay: 1.3 + i * 0.07 });
    c.text(40, 158, `Writing objects: 100% (${n}/${n}), done.`, { size: 18, fill: mode.muted, kind: "type", delay: 4.9 });
    c.text(40 + 450, 158, cfg.footer.done, { size: 18, weight: 700, fill: mode.sq[3], kind: "type", delay: 5.4 });
    return c;
  });
}

// =====================================================================
// render everything
// =====================================================================
const outDir = path.join(here, "cards");
await mkdir(outDir, { recursive: true });
let count = 0;
for (const card of cards) for (const mn of ["light", "dark"]) {
  const c = card.build(MODES[mn], mn);
  const svg = await c.finish();
  await writeFile(path.join(outDir, `${card.id}-${mn}.svg`), svg);
  count++;
}
console.log(`render: wrote ${count} cards to profile/cards/`);

// ---------- README ----------
const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
const pic = (id, width, link) => {
  const c = byId[id], p = (m) => `profile/cards/${id}-${m}.svg`;
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="${p("dark")}"><img src="${p("light")}" width="${width}" alt="${c.alt.replace(/"/g, "&quot;")}"></picture>`;
  return link ? `<a href="${link}">${img}</a>` : img;
};
const L = [];
L.push(`<div align="center">`, pic("header", "100%"), `</div>`, ``);
L.push(`<div align="center">`, pic("about", "100%"), `</div>`, ``);
L.push(`<div align="center">`, pic("stack", "100%"), `</div>`, ``);
L.push(`<div align="center">`, pic("stats", "49%"), pic("languages", "49%"), `</div>`, ``);
L.push(`<div align="center">`, pic("streak", "100%"), `</div>`, ``);
L.push(`<div align="center">`, pic("projects-head", "100%"));
for (let i = 0; i < cfg.projects.length; i += 2) {
  L.push(`<br>`, pic(`project-${i}`, "49%", cfg.projects[i].url));
  if (cfg.projects[i + 1]) L.push(pic(`project-${i + 1}`, "49%", cfg.projects[i + 1].url));
}
L.push(`</div>`, ``);
L.push(`<div align="center">`, cfg.links.map((l, i) => pic(`link-${i}`, "23%", l.url)).join("\n"), `</div>`, ``);
L.push(`<div align="center">`, pic("footer", "100%"), `</div>`, ``);
await writeFile(path.join(root, "README.md"), L.join("\n"));
console.log("render: wrote README.md");
