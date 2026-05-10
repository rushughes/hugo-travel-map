# hugo-travel-map

Interactive travel map as a **Hugo module**: visited countries (Natural Earth polygons), optional place markers, and post links, rendered with **MapLibre GL JS**. By default the map draws **water plus country polygons** only — **zero external tile requests**. Optional **Protomaps PMTiles** basemap when you set a CORS-enabled `basemapUrl`.

![Example site map](assets/screenshot.png)

---

## Table of contents

1. [Overview](#overview)
2. [Requirements](#requirements)
3. [Install the module](#install-the-module)
4. [Site layout checklist](#site-layout-checklist)
5. [How the build pipeline works](#how-the-build-pipeline-works)
6. [`data/visited.yaml`](#datavisitedyaml)
7. [`data/places.yaml`](#dataplacesyaml)
8. [Front matter: `locations` and resolver rules](#front-matter-locations-and-resolver-rules)
9. [`mapExclude` and `strict`](#mapexclude-and-strict)
10. [`[params.travelMap]`](#paramstravelmap)
11. [Embedding maps (shortcode and partial)](#embedding-maps-shortcode-and-partial)
12. [Emitted JSON and runtime behaviour](#emitted-json-and-runtime-behaviour)
13. [Theming (CSS variables)](#theming-css-variables)
14. [Country geometry: bundled vs `static/countries-50m.geojson`](#country-geometry-bundled-vs-staticcountries-50mgeojson)
15. [Basemap (Protomaps / PMTiles v4)](#basemap-protomaps--pmtiles-v4)
16. [Example site](#example-site)
17. [Troubleshooting](#troubleshooting)
18. [Developing the module](#developing-the-module)
19. [License and reference docs](#license-and-reference-docs)

---

## Overview

| Phase | Responsibility |
|--------|----------------|
| **Hugo build** (Extended) | Reads `data/visited.yaml`, optional `data/places.yaml`, and every **`RegularPages`** front matter whose `locations` field is present. Validates and resolves geography, then emits a JSON blob embedded in HTML. Bundles **`assets/js/travel-map.js`** with Hugo Pipes (`js.Build`). |
| **Browser** | Parses JSON, loads country GeoJSON (bundled asset URL or `static/countries-50m.geojson`), optionally registers the PMTiles protocol, initializes MapLibre, wires hovers/popups/cooperative gestures. **Requires WebGL.** |

Consumers do **not** run `npm install`. Maintainership of this repo uses Node only to vendor JS/CSS (see [Developing the module](#developing-the-module)).

---

## Requirements

| Requirement | Detail |
|-------------|--------|
| **Hugo Extended** | **≥ v0.156.0** (validated on **0.157.x**). Extended is mandatory because `js.Build` compiles `assets/js/travel-map.js`. |
| **Modules** | [Hugo Modules](https://gohugo.io/hugo-modules/) enabled; **`go`** installed (`hugo mod get` uses Go’s module tooling). |
| **Browser** | Modern browser with **WebGL** (`maplibregl`).

---

## Install the module

From your Hugo site repository (already a module or after `hugo mod init …`):

```bash
hugo mod get github.com/rushughes/hugo-travel-map
```

Configure the import (in `hugo.toml` or `config.toml`):

```toml
[module]
  [[module.imports]]
    path = "github.com/rushughes/hugo-travel-map"
```

Published sites pin a version suffix when tagging releases, for example `@v0.1.0`.

### Local development beside a clone (`replace`)

Example in this repo: [`exampleSite/go.mod`](exampleSite/go.mod) contains:

```go
replace github.com/rushughes/hugo-travel-map => ../
```

Use the same pattern in your consumer’s `go.mod` while developing against a neighbouring checkout instead of the module proxy.

---

## Site layout checklist

Paths are relative to your site project root (the directory you pass to `hugo`).

| Path | Required? | Role |
|------|-----------|------|
| `hugo.toml` / `config.toml` | Yes | Declares `module.imports` and optional `[params.travelMap]`. |
| `go.mod` | Yes (for modules) | `require` + optional `replace` for this module. |
| `data/visited.yaml` | Strongly recommended | Declares visited ISO-3 codes; merged with countries implied by posts. |
| `data/places.yaml` | Optional | Shared gazetteer for reusable city/venue slugs. |
| `static/countries-50m.geojson` | Only if `countriesDetail = "50m"` | Real file **or** **module mount** `target = "static/countries-50m.geojson"`; served at `/countries-50m.geojson`. The theme detects this with **`readFile`** (cached), **not `fileExists`**, so mounts work. |
| Markdown / content with `locations` | Optional | Any **`RegularPage`** with `locations` in front matter participates in map data (unless `mapExclude: true`). |
| Layouts or markdown | Optional | Call the shortcode or partial where the map should appear. |

**Important:** `locations` is read from **Hugo `RegularPages`** only (not list/taxonomy pages by default). If you need maps on non-regular pages, call the partial from a template that has an appropriate page context.

---

## How the build pipeline works

1. [`layouts/partials/travel-map-data.html`](layouts/partials/travel-map-data.html) loads the bundled gazetteer via [`layouts/partials/travel-map/load-countries.html`](layouts/partials/travel-map/load-countries.html) (ISO index + `NAME_LONG` → alias keys using Hugo `urlize`).
2. It reads `site.Data.places` (from `data/places.yaml`) and `site.Data.visited` (from `data/visited.yaml`).
3. It selects `where site.RegularPages "Params.locations" "ne" nil`, **sorts by `File.Path`**, and walks each page’s `locations` list in order.
4. For each token it calls [`layouts/partials/travel-map/resolve-one.html`](layouts/partials/travel-map/resolve-one.html). Parent chains use [`walk-parent.html`](layouts/partials/travel-map/walk-parent.html) (inline registrations before YAML for non-ISO parents).
5. It emits one JSON payload per map partial invocation as:

   ```html
   <script type="application/json" id="travel-map-data">…</script>
   ```

   nested under the map root `div` (see [Embedding](#embedding-maps-shortcode-and-partial)).

```mermaid
flowchart LR
  subgraph hugo_build [Hugo_build]
    V[data/visited.yaml]
    P[data/places.yaml]
    MD[RegularPage_front_matter]
    R[resolve-one_and_walk-parent]
    J[script_travel-map-data_JSON]
  end
  subgraph browser [Browser]
    ML[MapLibre_GL]
    J --> ML
  end
  V --> R
  P --> R
  MD --> R
  R --> J
```

---

## `data/visited.yaml`

Top-level key **`visited`**: array of **ISO-3166-1 alpha-3** strings (`THA`, `GBR`, …). Each must exist in the module’s bundled gazetteer (derived from Natural Earth). Under `strict: true`, unknown codes fail the build.

```yaml
visited:
  - THA
  - GBR
```

The **effective visited set** is the **union** of:

- every code in `data/visited.yaml`, and  
- every country implied by resolving `locations` on pages **without** `mapExclude: true`.

---

## `data/places.yaml`

Optional. Top-level key **`places`**: list of objects:

| Field | Type | Required | Notes |
|-------|------|----------|--------|
| `slug` | string | Yes | Pattern `^[a-z0-9][a-z0-9-]*$` (lowercase). |
| `name` | string | Yes | Display name. |
| `coords` | `[lat, lng]` | Yes | **Latitude first**, decimal degrees. Emitted as GeoJSON `[lng, lat]`. |
| `parent` | string | Yes | Either **ISO-3** (`THA`) or another place **`slug`**. Must resolve to a country; cycles are errors. |
| `type` | string | No | `country`, `city`, or `venue`. Default **`venue`**. `country`-typed rows collapse to country resolution when referenced. |

Resolution of `parent` for places uses **inline registry before YAML** for non-ISO slugs so post-defined places win over YAML stubs when chaining parents.

Example:

```yaml
places:
  - slug: phuket
    name: "Phuket"
    type: city
    coords: [7.8804, 98.3923]
    parent: THA

  - slug: tiger-gym
    name: "Example gym"
    type: venue
    coords: [7.9285, 98.2941]
    parent: phuket
```

Full normative schemas: [`SPEC.md`](SPEC.md) §5.

---

## Front matter: `locations` and `resolver rules`

Any participating page may include:

```yaml
locations:
  - THA                               # ISO-3 string (uppercase)
  - united-kingdom                    # Country alias string (NAME_LONG-derived)
  - phuket                            # Place slug resolved after aliases / inline registry
  - slug: popup-venue
    name: "One-off venue"
    type: venue
    coords: [7.9285, 98.2941]
    parent: phuket                     # ISO-3 or place slug

mapExclude: false   # optional; default false
```

### Item shapes

1. **`string` matching `^[A-Z]{3}$`** — ISO-3166-1 alpha-3 lookup in bundled gazetteer.
2. **Other `string`** — Resolved in order (see below).
3. **`map` (inline object)** — Same keys as `places.yaml` rows. Validates immediately and registers slugs into the inline registry used by subsequent list items **on the same page** and merged across pages sorted by **`File.Path`**.

### String resolution order (after handling inline-object items on earlier lines first)

Given a **`string`** token:

1. If it matches **`^[A-Z]{3}$`**, treat as ISO-3 **only** (not an alias lookup).
2. Else try **`NAME_LONG`**-derived aliases (Hugo **`urlize`** on Natural Earth names), e.g. `united-kingdom`, `denmark`.
3. Else try **inline-registered places** from:
   - any **earlier regular page** in **lexicographic `File.Path` order**, merged so far into the inline registry;
   - **earlier entries** on the **same page**’s `locations` list.
4. Else try **`data/places.yaml`**.
5. If still unresolved:
   - `strict: true` → **`errorf`** (typically with `[hugo-travel-map]` prefix and optional “did you mean …”).
   - `strict: false` → **`warnf`** and skip that token.

### Same-page ordering caveat

A **string** line that appears **above** an inline object defining the **same slug** resolves **without** that object. To override a conflicting `places.yaml` row from one post, place the **`map` inline object before the string**.

### Country vs marker

Country references (ISO strings, aliases, YAML row with effective `country`/`type`) add shading and **`postsByCountry`**. **`city`** and **`venue`** places additionally emit GeoJSON markers. See runtime section for popups.

---

## `mapExclude` and `strict`

| Flag | Behaviour |
|------|-----------|
| **`mapExclude: true`** | Front matter validates as usual (`locations` resolved), **but this page does not contribute** markers, **`postsByCountry`**, nor countries inferred from posts into the emitted visited union driven by posts. Useful for drafts or diary pages referencing countries without listing them globally. |
| **`strict`** (`params.travelMap.strict`, default **`true`**) | Unresolved slug, malformed inline object, bad ISO codes, cyclic parent chains, missing `countries-50m.geojson` when `countriesDetail="50m"`, … → **`errorf`**. If set **`false`**, many issues degrade to **`warnf`** with the offending data skipped — use only deliberately. Defaults live in [`hugo.toml`](hugo.toml). |

---

## `[params.travelMap]`

Override under `[params.travelMap]` (module defaults declared in [`hugo.toml`](hugo.toml)).

| Key | Type | Module default | Description |
|-----|------|----------------|-------------|
| `basemapUrl` | string | `""` | Empty → no tiles. Otherwise a **URL string** (typically `https://…` to a `.pmtiles` file or vendor JSON tile endpoint). The JS registers the `pmtiles` protocol and passes `pmtiles://${config.basemapUrl}` to MapLibre — do **not** prefix your config value with `pmtiles://`. |
| `basemapStyle` | string | `light` | `light`, `dark`, `white`, `grayscale`, `black` — forwarded to **`protomaps-themes-base`** layers when basemap enabled. Ignored without `basemapUrl`. |
| `strict` | bool | `true` | Strict vs permissive resolver behaviour (`errorf` vs `warnf`). |
| `fitBoundsPadding` | int | `40` | MapLibre `fitBounds` padding (pixels) framing visited ISO features. |
| `attribution` | string | `""` | Extra attribution string appended in the MapLibre **custom attribution** control (Natural Earth baseline always present; Protomaps text added internally when basemap on). |
| `countriesDetail` | string | `110m` | **`110m`** → module **bundled** `assets/data/countries.geojson` (Natural Earth 50 m-derived). **`50m`** → **`static/countries-50m.geojson`** in **your site** (`hugo.toml` resolves via `relURL`). File must exist or build errors. |

Colours under **`[params.travelMap.colors]`**:

| Key | Default | Role |
|-----|---------|------|
| `visited` | `#e07a5f` | Visited fill. |
| `unvisited` | `#eef2f6` | Basemap mode edge cases / hover scaffolding; translucent polygons when basemap on. |
| `border` | `#dbe0e8` | Country outlines. |
| `marker` | `#e07a5f` | Place marker dots. |
| `hover` | `#cfa898` | Desktop hovered country fill (`--travel-map-hover`). |
| `water` | `#b8cfde` | Ocean fill when basemap disabled. |
| `land` | `#eef2f6` | Unvisited interior when basemap disabled (`--travel-map-land`; defaults inherit from `--travel-map-unvisited`). |

Colours are propagated two ways:

1. **CSS variables on the `.travel-map` element** assembled in [`layouts/partials/travel-map.html`](layouts/partials/travel-map.html) (`--travel-map-visited`, …).
2. **JSON numeric fallback strings** emitted into `config.*Color` keys in [`travel-map-data.html`](layouts/partials/travel-map-data.html) for sampling in JS (`readColors`). Authoritative runtime colours come from **computed CSS** when available.

---

## Embedding maps (shortcode and partial)

### Shortcode

```markdown
{{< travel-map height="600px" class="travel-map-card" id="my-map-1" showStats="true" >}}
```

Supported named arguments mirror the partial dict keys:

| Attribute | Meaning |
|-----------|---------|
| `height` | Sets `--travel-map-height` (default **`500px`** if omitted). |
| `class` | Extra CSS class on the `.travel-map` wrapper. |
| `id` | Wrapper element `id` (recommended when multiple maps or tests need deterministic selectors). If omitted Hugo generates **`travel-map-0`**, `travel-map-1`, … per page `.Scratch`. |
| `showStats` | **`"true"`** (string) enables the counts strip atop the card. |

### Partial (layouts, partials)

**Required:** Pass the **current page context** as **`ctx`** (the render context from your template is usually `.`).

```go-html-template
{{ partial "travel-map" (dict "ctx" . "height" "440px" "class" "" "id" "map-main" "showStats" true) }}
```

[`layouts/partials/travel-map.html`](layouts/partials/travel-map.html):

- Applies **per-page `.Scratch`** to avoid injecting CSS/JS more than once for the hosting page (`travel-map-assets-v1` key).
- Creates the wrapper **`div`** with **`data-travel-map`**, renders stats + hint HTML, invokes `travel-map-data`.
- Imports MapLibre + module CSS fingerprints once.

### Multiple maps per page

Fully supported (`about-map-a` / `-b` demo in `exampleSite`). Each `.travel-map` root queries its own **`script`** child.

**HTML validity caveat:** Scripts still reuse `id="travel-map-data"` (duplicate IDs across the document). Practical behaviour is OK in evergreen browsers (`querySelector` is scoped inside each wrapper), but HTML validators complain. Prefer unique wrapper `id` attributes only on the **`div`** for CSS/testing.

---

## Emitted JSON and runtime behaviour

The JSON **`version`** is **`"0.1"`**.

Top-level highlights:

| Field | Meaning |
|-------|---------|
| `visited` | ISO-3 codes (sorted dedup union). |
| `places` | Feature list (points) including `posts` unions for matching slugs. |
| `postsByCountry` | Map ISO → `{ title, url, date }`. |
| `countryNames` | ISO → display strings. |
| `stats.countryCount`, `stats.placeCount` | Used when `showStats` enabled. |
| `config` | Colours sampled + `countriesGeojsonUrl`, `basemapUrl`, paddings, `attribution`. |

Runtime (`assets/js/travel-map.js`):

- Loads country polygons from `config.countriesGeojsonUrl`; promotes **`promoteId: "ISO_A3"`**.
- Shades visited vs unvisited, treats **`ATA`** (Antarctica) as visually transparent (`rgba(0,0,0,0)` in fill expression).
- **Cooperative gestures** enabled: scroll-zoom requires interacting with map; pan on touch uses two fingers with localized blocker messaging.
- **Desktop hover** adjusts fill via feature-state (`hover`).
- **Clicks**: visited polygons show popup (posts links or “Visited”), unvisited polygons ignore taps.

---

## Theming (CSS variables)

Declare overrides on `:root` or narrowly on `.travel-map`. Defaults originate in [`assets/css/travel-map.css`](assets/css/travel-map.css):

```text
--travel-map-height          (default inline from partial)
--travel-map-visited          #e07a5f
--travel-map-unvisited        #eef2f6
--travel-map-border           #dbe0e8
--travel-map-hover            #cfa898
--travel-map-marker           inherits visited
--travel-map-water            #b8cfde
--travel-map-land             var(--travel-map-unvisited)
--travel-map-radius           14px
--travel-map-card-border      rgba(...)
--travel-map-card-shadow      …
--travel-map-hint-bg / -fg    …
--travel-map-popup-bg / -fg   …
--travel-map-stats-fg / -value
--travel-map-link             #c2410c
```

Example override block:

```css
:root {
  --travel-map-visited: #2a6f4f;
  --travel-map-unvisited: #f1f5f9;
}
```

---

## Country geometry: bundled vs `static/countries-50m.geojson`

| `countriesDetail` | Source served to JS |
|-------------------|---------------------|
| **`110m`** *(historic key)* | Module mount `assets/data/countries.geojson` (**Natural Earth 50 m admin-0 simplified** pipeline). Zero extra files on your site. |
| **`50m`** *(also historic naming)* | **Your site** must expose **`static/countries-50m.geojson`** (committed file **or** a **[module mount](https://gohugo.io/hugo-modules/configuration/#imports)** that maps something into `static/countries-50m.geojson`). The probe uses **`readFile`** (cached) so mounts are visible — plain **`fileExists` does not**. Use this mode for **higher-resolution** geometries (your own extractor, 10 m subsets, customised boundaries). GeoJSON features need **`ISO_A3`** suitable for MapLibre `promoteId`. |

The **example site** mounts the dependency’s **`assets/data/countries.geojson`** to **`static/countries-50m.geojson`** in [`exampleSite/hugo.toml`](exampleSite/hugo.toml). That matches the bundled `110m` geometry **without** checking in a second copy; **`hugo mod get` / CI** resolves the module the same way. **Important:** declaring **`[[module.imports.mounts]]`** on an import **replaces that module’s default mounts** — repeat **`layouts`** and **`assets`** mounts (as in the example) or shortcodes/templates will disappear.

---

## Basemap (Protomaps / PMTiles v4)

**Default:** `basemapUrl` empty — no third-party tiles, no API keys, no CORS exposure.

**Opt-in:** set `basemapUrl` to a **CORS-enabled** PMTiles **v4** endpoint (self-hosted `pmtiles extract` output on R2/S3 with `Access-Control-Allow-Origin`, or `https://api.protomaps.com/tiles/v4.json?key=…`).

**Version lockstep:** Vendor layer JSON comes from **`protomaps-themes-base` v4** in [`package.json`](package.json). Tile features must expose property **`kind`** (not legacy `pmap:kind`). Mismatch yields silently empty vector layers.

Glyphs/sprites URLs are wired inside `travel-map.js` when a basemap is enabled; country polygons remain your GeoJSON (`countriesGeojsonUrl`).

**Self-hosted PMTiles (personal sites):**

1. Download or build tiles: daily builds live at `https://build.protomaps.com/<YYYYMMDD>.pmtiles` (world file is very large — use extracts):
   ```bash
   pmtiles extract https://build.protomaps.com/20260510.pmtiles \
     world-z6.pmtiles --maxzoom=6
   ```
   A z0–z6 extract is typically tens of megabytes — enough for a global overview embed.
2. Upload to HTTPS storage that supports **`Range` requests** (e.g. Cloudflare R2, S3) and returns **`Access-Control-Allow-Origin`** allowing your site origin or `*` for testing.
3. Set `basemapUrl` to the **public HTTPS URL** of the `.pmtiles` object (no `pmtiles://` prefix in TOML; see table above).

**Hosted API:**

Sign up at [protomaps.com](https://protomaps.com) and set:

```toml
[params.travelMap]
  basemapUrl = "https://api.protomaps.com/tiles/v4.json?key=YOUR_API_KEY"
  basemapStyle = "light"
```

CORS is handled by Protomaps for that endpoint.

> **Tiles must be PMTiles v4** alongside vendored **`protomaps-themes-base` v4**.

---

## Example site

```bash
git clone https://github.com/rushughes/hugo-travel-map.git
cd hugo-travel-map
hugo server --source exampleSite
```

Open `/` **for the scenario table**, `/about/` for dual shortcodes, `/partial-demo/` for layout partial embedding, `/posts/` for individual posts illustrating resolver edge cases.

`exampleSite/hugo.toml` sets `countriesDetail = "50m"` plus `fitBoundsPadding`, `attribution`.

---

## Troubleshooting

| Symptom | Likely cause |
|---------|---------------|
| `errorf "[hugo-travel-map] … did not resolve"` | Missing slug / typo / resolver order misunderstanding. Inspect message for “Did you mean …”. |
| `unknown ISO code … visited set` | `data/visited.yaml` contains a code absent from gazetteer. |
| `[hugo-travel-map] countriesDetail is "50m" but …` | No readable **`static/countries-50m.geojson`** (add **`static/countries-50m.geojson`** or **`[[module.imports.mounts]]`** with **`target = "static/countries-50m.geojson"`**). Remember: extra mounts on an import require re-listing **`layouts`** and **`assets`** from that module. |
| Basemap silently blank tiles | Wrong PMTiles schema vs vendored **`protomaps-themes-base` v4** (property rename). Confirm `basemapUrl` points to v4. |
| CORS errors loading tiles | Hosted bucket missing `Access-Control-Allow-Origin` or wrong host. Proxy or use vendor API endpoint. |
| Map never scroll-zooms inside article | Cooperative gestures intentional — click map first (desktop); mobile expects two fingers to pan. |
| Duplicate `id="travel-map-data"` validator warnings | Multiple embeds; safe in practice but HTML invalid IDs — mitigation is awareness / future uniqueness if required. |

---

## Developing the module

Node toolchain is **maintainer-only** for vendoring & country rebuild:

```bash
npm install        # triggers postinstall: scripts/vendor-js.mjs

npm run build:countries   # regenerate assets/data/countries.geojson (curl + mapshaper)
```

Upstream dependency pins: **`maplibre-gl`**, **`pmtiles`**, **`protomaps-themes-base`**, **`esbuild`** (`package.json`). After **`npm run build:countries`** in the module repo, sites that **`hugo mod get`** pick up new geometry automatically; **`exampleSite`** uses a module **mount**, so bumping/re-getting reflects the refreshed file **without** a manual copy.

---

## License and reference docs

- MIT — [`LICENSE`](LICENSE).
- Behavioural bible: **[`SPEC.md`](SPEC.md)** (schemas, pseudocode pipeline, acceptance tests).
- Design discussion: **`hugo-travel-map-brainstorm.md`**.
- Resolver / pipeline changes: **`CHANGELOG.md`**.
