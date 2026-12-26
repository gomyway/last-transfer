import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { glob, headerRules } from "../../scripts/serve.mjs";

const read = f => readFileSync(new URL("../../" + f, import.meta.url), "utf8"), rules = headerRules(read("customHttp.yml"));
test("the policy header equals the policy in the page, plus frame-ancestors", () => {
  const header = rules[0].headers.find(h => h[0] === "Content-Security-Policy")[1], meta = read("vite.config.ts").match(/const csp = "([^"]+)"/)[1];
  assert.equal(header, meta + "; frame-ancestors 'none'");
});
test("only files with a hash in their name are cached for good", () => {
  const cache = path => rules.filter(r => glob(r.pattern).test(path)).flatMap(r => r.headers).filter(h => h[0] === "Cache-Control").map(h => h[1]);
  assert.deepEqual(cache("/"), []);
  assert.deepEqual(cache("/404.html"), []);
  assert.match(cache("/assets/index-abc.js")[0], /immutable/);
  assert.equal(cache("/data/bart-v72.json")[0], "public, max-age=3600");
});
test("unknown addresses get the error page", () => {
  assert.deepEqual(JSON.parse(read("redirects.json")), [{ source: "/<*>", target: "/404.html", status: "404" }]);
  assert.ok(read("404.html").includes(JSON.parse(read("tests/hosting/main-path.json")).not_found_text));
});
