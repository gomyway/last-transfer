import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// The same policy is a response header in customHttp.yml. The meta tag keeps it when a host drops that header.
const csp = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://api.bart.gov https://api-v3.mbta.com; base-uri 'none'; form-action 'none'";

export default defineConfig({
  build: { target: "es2022", modulePreload: false, assetsInlineLimit: 0, sourcemap: false, rollupOptions: { input: ["index.html", "404.html"] } },
  worker: { format: "es" },
  plugins: [{
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: csp }, injectTo: "head-prepend" }],
  }, {
    // A zip uploaded to Amplify Hosting must hold customHttp.yml at its top level.
    name: "hosting-headers",
    apply: "build",
    generateBundle() { this.emitFile({ type: "asset", fileName: "customHttp.yml", source: readFileSync("customHttp.yml", "utf8") }); },
  }],
});
