/**
 * Downloads Natural Earth 50m admin-0 countries, emits assets/data/countries.geojson
 * with properties { ISO_A3, NAME, NAME_LONG }. Optional light simplify if file too large.
 * Requires: curl, unzip, npx (mapshaper).
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const outPath = join(root, "assets", "data", "countries.geojson");
const work = join(tmpdir(), `ne-countries-${Date.now()}`);
mkdirSync(work, { recursive: true });
mkdirSync(join(root, "assets", "data"), { recursive: true });

const zipUrl =
  "https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip";
const zipPath = join(work, "ne.zip");

execSync(`curl -fsSL "${zipUrl}" -o "${zipPath}"`, { stdio: "inherit" });
execSync(`unzip -o -q "${zipPath}" -d "${work}"`, { stdio: "inherit" });

const shp = join(work, "ne_50m_admin_0_countries.shp");
const jsonTmp = join(work, "out.geojson");

// Light Visvalingam simplification + ~10 cm rounding (precision is in degrees).
// The earlier `precision=6` rounded coords to nearest 6° and silently nulled most
// small countries' geometries — yielding the "blocky squares" rendering bug.
execSync(
  `npx --yes mapshaper "${shp}" -proj wgs84 -simplify 15% keep-shapes weighted -o format=geojson precision=0.000001 "${jsonTmp}"`,
  { stdio: "inherit", cwd: work }
);

const fc = JSON.parse(readFileSync(jsonTmp, "utf8"));
const features = fc.features.map((f) => {
  const p = f.properties || {};
  const iso = String(p.ADM0_A3 || p.ISO_A3 || "").trim();
  return {
    type: "Feature",
    properties: {
      ISO_A3: iso || "-99",
      NAME: p.NAME || "",
      NAME_LONG: p.NAME_LONG || p.NAME || "",
    },
    geometry: f.geometry,
  };
});

const out = { type: "FeatureCollection", features };
writeFileSync(outPath, JSON.stringify(out));
const kb = Math.round(readFileSync(outPath).length / 1024);
console.log(`build-countries: wrote ${outPath} (${kb} KB), ${features.length} features`);
