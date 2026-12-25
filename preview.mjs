// Builds profile/preview.html (light + dark panels at GitHub's README width) and serves it locally.
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readme = await readFile(path.join(root, "README.md"), "utf8");
const flat = (mode) => readme.replace(/<picture>[\s\S]*?<\/picture>/g, (m) => {
  const src = m.match(/srcset="([^"]+)"/)[1], light = m.match(/<img src="([^"]+)"/)[1];
  return m.replace(/<img src="[^"]+"/, `<img src="${mode === "dark" ? src : light}"`).replace(/<picture>|<\/picture>|<source[^>]*>/g, "");
});
const panel = (mode, bg, fg) => `<section style="background:${bg};color:${fg}"><h2>${mode} mode · 880px README width</h2><div class="readme">${flat(mode)}</div></section>`;
const html = `<!doctype html><meta charset="utf-8"><title>Profile preview</title>
<style>body{margin:0;font:14px system-ui}section{padding:24px 0}h2{margin:0 0 16px 24px;font:600 14px ui-monospace,monospace;opacity:.7}
.readme{width:880px;margin:0 auto}.readme img{vertical-align:top}.readme a{text-decoration:none}</style>
${panel("light", "#ffffff", "#1f2328")}${panel("dark", "#0d1117", "#e6edf3")}`;
await writeFile(path.join(root, "preview.html"), html);

const port = Number(process.env.PORT || 4173);
const types = { ".html": "text/html", ".svg": "image/svg+xml" };
createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(root, p === "/" ? "preview.html" : p);
    if (!file.startsWith(root)) throw new Error("no");
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end("not found"); }
}).listen(port, () => console.log(`preview: http://localhost:${port}/`));
