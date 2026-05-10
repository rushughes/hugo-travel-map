/**
 * Bundles MapLibre + PMTiles (and deps) into assets/js/vendor/*.bundle.js
 * and copies protomaps-themes-base + MapLibre CSS for adopters without npm.
 */
import * as esbuild from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const vendor = join(root, "assets", "js", "vendor");
const nm = join(root, "node_modules");

mkdirSync(vendor, { recursive: true });
mkdirSync(join(root, "assets", "css"), { recursive: true });

function exists(p) {
  return statSync(p, { throwIfNoEntry: false });
}

copyFileSync(join(nm, "maplibre-gl", "dist", "maplibre-gl.css"), join(root, "assets", "css", "maplibre-gl.css"));

const pPath = join(nm, "pmtiles", "package.json");
const pj = JSON.parse(readFileSync(pPath, "utf8"));
const pmtilesCandidates = [
  join(nm, "pmtiles", pj.module || ""),
  join(nm, "pmtiles", "dist", "esm", "index.js"),
  join(nm, "pmtiles", "dist", "index.js"),
];
const pmtilesEntry = pmtilesCandidates.find((p) => exists(p));
if (!pmtilesEntry) throw new Error("Could not find pmtiles entry");

await esbuild.build({
  entryPoints: [pmtilesEntry],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: join(vendor, "pmtiles.bundle.js"),
});

await esbuild.build({
  entryPoints: [join(nm, "maplibre-gl", "dist", "maplibre-gl.js")],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: join(vendor, "maplibre-gl.bundle.js"),
});

const tmPath = join(nm, "protomaps-themes-base", "package.json");
const tmj = JSON.parse(readFileSync(tmPath, "utf8"));
const tmCandidates = [
  join(nm, "protomaps-themes-base", tmj.module || ""),
  join(nm, "protomaps-themes-base", tmj.main || ""),
  join(nm, "protomaps-themes-base", "dist", "index.js"),
  join(nm, "protomaps-themes-base", "dist", "index.mjs"),
];
const tmEntry = tmCandidates.find((p) => exists(p));
if (!tmEntry) throw new Error("Could not find protomaps-themes-base entry");

copyFileSync(tmEntry, join(vendor, "protomaps-themes-base.js"));

console.log("vendor-js: built pmtiles.bundle.js, maplibre-gl.bundle.js; copied protomaps-themes-base + maplibre-gl.css");
