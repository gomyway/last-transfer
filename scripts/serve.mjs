// node scripts/serve.mjs FOLDER [PORT]: serves an unpacked zip as Amplify Hosting is documented to.
// Headers come from FOLDER/customHttp.yml, redirects from redirects.json. It is our model of the rules, not Amazon's server.
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".md": "text/markdown; charset=utf-8", ".yml": "text/yaml; charset=utf-8" };

/** Reads only the shape customHttp.yml uses and stops at any other line. */
export function headerRules(text) {
  const rules = [], value = s => { const m = s.match(/^'([^']*)'$|^"([^"\\]*)"$/); if (!m) throw Error("customHttp.yml: quote this value: " + s); return m[1] ?? m[2]; };
  for (const [n, line] of text.split("\n").entries()) {
    let m;
    if (!line.trim() || line.startsWith("#") || line === "customHeaders:" || line === "    headers:") continue;
    if ((m = line.match(/^  - pattern: (.+)$/))) rules.push({ pattern: value(m[1]), headers: [] });
    else if ((m = line.match(/^      - key: (.+)$/))) rules.at(-1).headers.push([value(m[1]), null]);
    else if ((m = line.match(/^        value: (.+)$/))) rules.at(-1).headers.at(-1)[1] = value(m[1]);
    else throw Error(`customHttp.yml line ${n + 1} is not understood: ${line}`);
  }
  if (!rules.length || rules.some(r => !r.headers.length || r.headers.some(h => h[1] === null))) throw Error("customHttp.yml: a rule has no headers");
  return rules;
}
const escape = s => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
export const glob = p => p === "**/*" ? /^\// : new RegExp("^" + escape(p).replaceAll("*", ".*") + "$");
const source = s => new RegExp("^" + escape(s).replaceAll("<*>", ".*") + "$");

export function serve(folder, port, redirects) {
  const rules = headerRules(readFileSync(join(folder, "customHttp.yml"), "utf8")).map(r => ({ ...r, match: glob(r.pattern) }));
  const read = path => { const f = join(folder, normalize(path)); try { return f.startsWith(folder) && statSync(f).isFile() ? readFileSync(f) : null; } catch { return null; } };
  const server = createServer((req, res) => {
    let path; try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return res.writeHead(400).end(); }
    let status = 200, file = path.endsWith("/") ? path + "index.html" : path, body = read(file);
    if (!body) {
      const rule = redirects.find(r => source(r.source).test(path));
      if (!rule) return res.writeHead(404).end();
      if (!rule.status.startsWith("404")) throw Error("only 404 rules are modelled");
      status = 404; file = rule.target; body = read(file);
    }
    const headers = { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "content-length": body.length };
    // AWS: "Amplify only applies Cache-Control custom headers for successful responses with a 200 OK status code."
    for (const r of rules) if (r.match.test(path)) for (const [k, v] of r.headers) if (status === 200 || k.toLowerCase() !== "cache-control") headers[k] = v;
    res.writeHead(status, headers).end(req.method === "HEAD" ? undefined : body);
  });
  return new Promise(done => server.listen(port, () => done(server)));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2], port = +(process.argv[3] ?? 4400);
  await serve(folder, port, JSON.parse(readFileSync(new URL("../redirects.json", import.meta.url), "utf8")));
  console.log(`http://localhost:${port}/`);
}
