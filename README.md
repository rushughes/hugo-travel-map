# hugo-travel-map

Interactive travel map as a **Hugo module**: visited countries (Natural Earth polygons), optional place markers, and post links — powered by **MapLibre GL JS**. By default, renders a clean water + country-shading map with **zero external tile fetches**; opt into a **Protomaps PMTiles** basemap when you want roads and labels behind the shading.

![Example site map](assets/screenshot.png)

---

## Features

- Declare visited countries in `data/visited.yaml` as ISO-3166-1 alpha-3 codes (`THA`, `GBR`, …).
- Optional `data/places.yaml` for cities and venues (`slug`, `name`, `coords` as `[lat, lng]`, `parent`).
- Tag any page with `locations:` in front matter—string slugs, ISO codes, country-name aliases, or inline place objects.
- Strict mode (`strict: true` by default) fails the build on bad slugs with file path + best-effort “did you mean …” from known slugs.
- `mapExclude: true` omits a page from emitted map data while still validating its locations.
- MapLibre map with two rendering modes: **default** (no tiles, water + country shading) or **PMTiles basemap** (set `basemapUrl` to opt in). Borders on all countries, hover tint on desktop, optional place markers.
- Country clicks: popup with posts, or “Visited” badge when there are no posts; unvisited countries ignore clicks.
- Cooperative gestures: click-to-enable scroll zoom; mobile two-finger pan; localized blocker messages.
- Theming via CSS custom properties and `params.travelMap.colors` defaults.
- Embeddable via `{{< travel-map >}}` or `{{ partial "travel-map" . }}`.

---

## Requirements

- **Hugo Extended** ≥ v0.156.0 (tested on 0.157.x).
- [Hugo Modules](https://gohugo.io/hugo-modules/) enabled (Go installed for `hugo mod get`).
- A modern browser with **WebGL**.

---

## Installation

```bash
hugo mod init github.com/you/your-blog
hugo mod get github.com/rushughes/hugo-travel-map
```

In your site’s `hugo.toml` (or `config.toml`):

```toml
[module]
  [[module.imports]]
    path = "github.com/rushughes/hugo-travel-map"
```

No `npm install` is required for site builds—the module vendors MapLibre, PMTiles, and `protomaps-themes-base` under `assets/js/vendor/`.

---

## Quick start

1. Create `data/visited.yaml`:

   ```yaml
   visited:
     - THA
     - GBR
   ```

2. On any page or in markdown:

   ```markdown
   {{< travel-map >}}
   ```

   Or in a layout:

   ```go-html-template
   {{ partial "travel-map" . }}
   ```

3. Run `hugo server` and open the page.

---

## Data files

### `data/visited.yaml`

Flat list of **ISO-3** codes. Every code must exist in the module’s bundled `countries.geojson` gazetteer, or the build fails when `strict` is true.

```yaml
visited:
  - THA
  - ESP
```

### `data/places.yaml`

Optional gazetteer of places:

```yaml
places:
  - slug: phuket
    name: "Phuket"
    type: city
    coords: [7.8804, 98.3923]
    parent: THA
```

- `slug`: lowercase, digits, hyphens; must match `^[a-z0-9][a-z0-9-]*$`.
- `parent`: either an ISO-3 country code or another place `slug` (chain must resolve to a country; cycles are errors).
- `type`: `country`, `city`, or `venue` (default `venue`).
- `coords`: `[lat, lng]` (converted to GeoJSON `[lng, lat]` in the payload).

Full schemas are defined in [SPEC.md](SPEC.md) §5.

---

## Front matter

```yaml
title: "Trip report"
date: 2025-03-12
locations:
  - thailand      # resolved via NAME_LONG → slug alias
  - phuket        # from places.yaml
  - slug: popup-venue
    name: "One-off venue"
    type: venue
    coords: [1.234, 100.5]
    parent: phuket
mapExclude: false
```

- **String** entries: resolve in order: **inline map object** (if that list item is an object) → **ISO-3** → bundled **country name aliases** → **inline-registered places** (from earlier content paths, sorted alphabetically, plus earlier list items on the same page) → **`data/places.yaml`**. Inline definitions let a post override a shared `places.yaml` slug when the string is resolved after that inline entry exists.
- **Same page:** a string line that appears *above* an inline object for the same slug still resolves without that object. Put the inline object **first** in `locations:` when overriding YAML for a reused slug.
- **`mapExclude: true`**: still validates locations; does **not** add countries/markers/posts to the map JSON.

---

## Configuration

Defaults live in the module’s [hugo.toml](hugo.toml). Override under `[params.travelMap]`:

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `basemapUrl` | string | `""` (no basemap) | Empty = no tiles, water + country shading only. Set to a CORS-enabled PMTiles v4 URL to enable a Protomaps basemap (see [Self-hosting the basemap](#self-hosting-the-basemap)). |
| `basemapStyle` | string | `light` | `light`, `dark`, `white`, `grayscale`, `black`. Only applied when `basemapUrl` is set. |
| `strict` | bool | `true` | Fail build on unresolved slugs / bad data. |
| `fitBoundsPadding` | int | `40` | Padding (px) when fitting visited countries. |
| `attribution` | string | `""` | Extra attribution appended after Natural Earth (and OSM/Protomaps when basemap is enabled). |
| `countriesDetail` | string | `110m` | `110m` uses **bundled** `countries.geojson` (Natural Earth **50m** admin-0). `50m` uses **`static/countries-50m.geojson`** on your site (e.g. 10m or custom). |
| `colors.visited` | color | `#e07a5f` | Visited country fill. |
| `colors.unvisited` | color | `#eef2f6` | Unvisited country fill (when basemap enabled, this is used for hover/edge cases; unvisited stays transparent so basemap reads through). |
| `colors.border` | color | `#dbe0e8` | Country outlines. |
| `colors.marker` | color | `#e07a5f` | Marker dot. |
| `colors.hover` | color | `#cfa898` | Desktop hover fill (also `--travel-map-hover`). |
| `colors.water` | color | `#b8cfde` | Ocean fill in no-basemap mode. |
| `colors.land` | color | (= `unvisited`) | Land fill in no-basemap mode. |

Partial arguments (optional dict when calling `partial "travel-map"`): `height`, `class`, `id`, `showStats` (bool).

Shortcode `{{< travel-map >}}`: optional attributes `height`, `class`, `id`, and `showStats="true"` — same behaviour as passing those keys through the partial. `showStats="true"` adds the small stats strip (visited country count · place count).

---

## Theming

### Look and feel

The embed is styled as a **card** (radius, shadow, border). Optional **`{{< travel-map showStats="true" >}}`** shows a header with **country** and **place** counts (from the same data as the map).

Override CSS variables on `:root` or on `.travel-map`:

```css
:root {
  --travel-map-visited: #2a6f4f;
  --travel-map-unvisited: #f1f5f9;
  --travel-map-border: #cbd5e1;
  --travel-map-hover: #5c9e7a;
  --travel-map-marker: #2a6f4f;
  --travel-map-radius: 16px;
  --travel-map-card-shadow: 0 12px 48px rgba(15, 23, 42, 0.1);
  --travel-map-card-border: rgba(15, 23, 42, 0.08);
  --travel-map-popup-bg: #ffffff;
  --travel-map-popup-fg: #0f172a;
  --travel-map-stats-fg: #64748b;
  --travel-map-stats-value: #0f172a;
  --travel-map-link: #c2410c;
}
```

Map paint colors are sampled from computed styles at runtime so MapLibre expressions receive concrete color values.

### Country polygons

The module ships **Natural Earth 1:50m** boundaries in `assets/data/countries.geojson` (regenerate via `npm run build:countries`). For **even more detail** (e.g. 10m), add `static/countries-50m.geojson` to your site and set `params.travelMap.countriesDetail = "50m"` (see [SPEC.md](SPEC.md) §4.3).

---

## Self-hosting the basemap

The default is **no basemap** — the map renders water + country shading directly, with no external tile fetches. That's enough for most "where I've been" embeds and avoids the entire CORS / API-key surface area.

If you want roads, labels, terrain, etc. behind your country shading, opt into a Protomaps basemap. **Protomaps' direct buckets do not return `Access-Control-Allow-Origin`**, so you cannot point `basemapUrl` at them from a browser — you need a CORS-enabled URL. Two paths:

**Self-host a PMTiles file (recommended for personal sites).**

1. Grab a daily build: `https://build.protomaps.com/<YYYYMMDD>.pmtiles`. The full world is ~135 GB; for most embeds you only need a small extract:
   ```bash
   pmtiles extract https://build.protomaps.com/20260510.pmtiles \
     world-z6.pmtiles --maxzoom=6
   ```
   (typically 30–80 MB for z0–z6 — enough for a world overview embed).
2. Upload to Cloudflare R2 (or any HTTP Range-capable host) with `Access-Control-Allow-Origin: *`.
3. Set `params.travelMap.basemapUrl` to the public URL.

**Use Protomaps' hosted API.** Sign up for a free key at [protomaps.com](https://protomaps.com), then set:
```toml
basemapUrl = "https://api.protomaps.com/tiles/v4.json?key=YOUR_KEY"
```
CORS is handled by the API.

In either case the module switches into basemap mode automatically — country shading turns translucent so the basemap reads through. No other code changes required.

> **Note on PMTiles versions.** This module ships with `protomaps-themes-base` v4, which expects PMTiles **v4** schema (feature properties named `kind`, not `pmap:kind`). Make sure your `basemapUrl` points at a v4 build. Bumping one without the other yields silently empty basemap layers.

---

## Roadmap (v0.2)

- Taxonomy / archive pages (e.g. per-country map sections).
- Marker clustering (opt-in).
- Richer visit metadata and multi-visit aggregation on places.

---

## Example site

```bash
hugo server --source exampleSite
```

Then open `/about/` for a map demo covering the main data paths (see [SPEC.md](SPEC.md) §13).

---

## Contributing / developing the module

Maintainers need **Node.js** only to refresh vendored JS/CSS after dependency bumps:

```bash
npm install   # runs postinstall: scripts/vendor-js.mjs (esbuild bundles)
```

To regenerate `assets/data/countries.geojson` from Natural Earth **50m**:

```bash
npm run build:countries
```

(requires `curl`, `unzip`, and `npx mapshaper`.)

---

## License

MIT — see [LICENSE](LICENSE).

---

## Reference

Authoritative behaviour, JSON schema, and acceptance criteria: [SPEC.md](SPEC.md).  
Design notes and rejected alternatives: [hugo-travel-map-brainstorm.md](hugo-travel-map-brainstorm.md).

---

## Demo

A live install is planned for [rus.io](https://rus.io) once the module is tagged and wired into that site’s `hugo.toml` (see [SPEC.md](SPEC.md) §15).
