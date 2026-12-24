#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
assert.equal(pkg.logseq.id, "slashtype-logseq");
assert.equal(pkg.main, "dist/index.html");
assert(fs.existsSync(path.join(here, "icon.png")), "icon.png missing");
assert(fs.existsSync(path.join(here, "dist/index.html")), "dist/index.html missing");
assert(fs.existsSync(path.join(here, "dist/index.js")), "dist/index.js missing");

const core = await import(path.join(here, "dist/core.mjs"));

// 1. Boundary + URL safety
assert.deepEqual(core.parseTrailingKeyword("- /meeting "), { keyword: "/meeting", start: 2, end: 10 });
assert.equal(core.parseTrailingKeyword("https://slashtype.co/meeting"), null);
assert.equal(core.parseTrailingKeyword("src/pages/meeting"), null);

// 2. Expansion with placeholders & CRLF normalization
const res = core.expandBlockKeyword(
  "Notes for /meeting",
  [{ keyword: "/meeting", name: "Meeting", text: "Page: {page}\r\nDate: {date}\r\nClip: {clipboard}{cursor}" }],
  { page: "Q4 Review", date: "2026-12-24", clipboard: "A\r\nB" }
);
assert(res);
assert.equal(res.expanded, "Notes for Page: Q4 Review\nDate: 2026-12-24\nClip: A\nB");
console.log("PASS Logseq core parsing, URL safety & expansion");

// 3. Loopback /api/v1/snippets GET & POST contract test
const VALID_KEY = "sla_" + "b".repeat(43);
const store = [{ keyword: "/daily", name: "Daily", text: "Plan for {date}" }];
const server = http.createServer(async (req, res) => {
  if (req.headers.authorization !== `Bearer ${VALID_KEY}`) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Invalid key" }));
    return;
  }
  if (req.method === "GET" && req.url === "/api/v1/snippets") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ version: 1, snippets: store }));
    return;
  }
  if (req.method === "POST" && req.url === "/api/v1/snippets") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    assert(typeof body.keyword === "string" && typeof body.name === "string" && typeof body.text === "string");
    store.push(body);
    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ added: body }));
    return;
  }
  res.writeHead(404);
  res.end();
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;
try {
  const bad = await core.fetchCloudSnippets(base, "sla_wrong");
  assert.equal(bad.ok, false);

  const ok = await core.fetchCloudSnippets(base, VALID_KEY);
  assert.equal(ok.ok, true);
  assert.equal(ok.snippets.length, 1);
  assert.equal(ok.snippets[0].name, "Daily");

  const pushed = await core.pushCloudSnippet(base, VALID_KEY, {
    keyword: "/sig",
    name: "Sig",
    text: "Best,\r\nAlex",
  });
  assert.equal(pushed.ok, true);
  assert(store.some((s) => s.keyword === "/sig" && s.text === "Best,\nAlex"));
  console.log("PASS Logseq cloud /api/v1/snippets GET & POST contract");
  console.log("ALL LOGSEQ PLUGIN TESTS PASSED");
} finally {
  server.close();
}
