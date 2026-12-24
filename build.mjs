#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(here, "dist");
fs.mkdirSync(distDir, { recursive: true });
fs.copyFileSync(path.join(here, "src/index.html"), path.join(distDir, "index.html"));

execFileSync(
  "npx",
  [
    "--yes",
    "esbuild@0.25.0",
    path.join(here, "src/index.ts"),
    "--bundle",
    "--platform=browser",
    "--format=esm",
    "--target=es2020",
    `--outfile=${path.join(distDir, "index.js")}`,
  ],
  { stdio: "inherit" }
);
execFileSync(
  "npx",
  [
    "--yes",
    "esbuild@0.25.0",
    path.join(here, "src/core.ts"),
    "--bundle",
    "--platform=neutral",
    "--format=esm",
    "--target=es2020",
    `--outfile=${path.join(distDir, "core.mjs")}`,
  ],
  { stdio: "inherit" }
);
const pkg = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
const zipName = `slashtype-logseq-${pkg.version}.zip`;
if (fs.existsSync(path.join(here, zipName))) fs.unlinkSync(path.join(here, zipName));
execFileSync("zip", ["-q", "-X", zipName, "package.json", "dist/index.html", "dist/index.js", "icon.png", "README.md", "LICENSE"], { cwd: here });
console.log(`Built ${zipName}`);
