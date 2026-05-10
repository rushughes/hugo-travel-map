# `hugo-travel-map` — v0.1 Specification

**Status:** Build-ready
**Module path:** `github.com/rushughes/hugo-travel-map`
**Initial release tag:** `v0.0.1` (will graduate to `v0.1.0` once stable)
**License:** MIT
**Audience:** the engineer (or LLM) implementing the module
**Companion document:** [`hugo-travel-map-brainstorm.md`](hugo-travel-map-brainstorm.md) — read for context and rejected alternatives; this spec is authoritative.
**Demo target:** [rus.io](https://rus.io) (`github.com/rushughes/rusio`, local at `/Users/rus/Documents/GitHub/rusio`)

---

## 0. How to use this spec

This spec is sized for direct execution. Each numbered section corresponds to a buildable unit. Read top-to-bottom once, then implement in order. Anywhere this spec contradicts the brainstorm, **the spec wins**. Anywhere this spec leaves a detail to "implementer's choice", that's intentional — pick the conventional Hugo-idiomatic approach.

Acceptance criteria are in §15. The module is "done" when those pass.

---

## 1. Locked decisions (do not relitigate)

| Decision | Value |
|---|---|
| Map library | MapLibre GL JS, bundled via Hugo Pipes |
| Tile format | Protomaps PMTiles (vector) |
| Default basemap style | `light` (from `protomaps-themes-base`) |
| Country polygons | Natural Earth Admin-0 1:110m, simplified, bundled (~100KB) |
| Country code format | ISO-3 (e.g. `THA`, `ESP`, `GBR`) |
| Coordinate order in YAML | `[lat, lng]` (converted to `[lng, lat]` at GeoJSON emission) |
| Validation | `strict: true` by default, fails build via `errorf` |
| Map embedding | Explicit only (partial or shortcode); never auto-injected |
| `mapExclude: true` | Excludes a page's locations from the **emitted** map data; slugs are still parsed and validated |
| Marker clustering | **Deferred to v0.2** |
| Archive / taxonomy pages | **Deferred to v0.2** |
| Hover effect (desktop) | Highlight country fill on hover; no tooltip |
| Mobile interactions | Tap-only |
| Scroll-zoom | Click-to-enable; mobile shows one-finger-drag hint |
| Click on visited country with no posts | Popup: country name + "Visited" badge |
| Click on unvisited country | Inert |
| JSON data delivery | Inline `<script type="application/json" id="travel-map-data">…</script>` |
| Hugo requirement | Extended, ≥ v0.156.0 |

---

## 2. Repository file tree

```
hugo-travel-map/
├── go.mod
├── hugo.toml                          # Module metadata (mounts, params)
├── LICENSE                            # MIT
├── README.md                          # Adopter-facing docs (see §14)
├── SPEC.md                            # This file
├── hugo-travel-map-brainstorm.md      # Design context
├── .gitignore
├── .editorconfig
├── package.json                       # For pulling MapLibre + protomaps-themes-base
├── package-lock.json
├── assets/
│   ├── js/
│   │   ├── travel-map.js              # Entry: setup, layer wiring, click handlers
│   │   └── vendor/
│   │       ├── maplibre-gl.js         # Pinned copy or symlink from node_modules
│   │       └── pmtiles.js             # Protocol shim for PMTiles in MapLibre
│   ├── css/
│   │   └── travel-map.css             # CSS vars + base styles
│   └── data/
│       └── countries.geojson          # Natural Earth Admin-0 1:110m, simplified
├── layouts/
│   ├── partials/
│   │   ├── travel-map.html            # Main embed partial
│   │   ├── travel-map-data.html       # Emits the JSON data blob
│   │   └── travel-map-popup.html      # Popup HTML template (for marker popups)
│   └── shortcodes/
│       └── travel-map.html            # Thin wrapper over the partial
└── exampleSite/
    ├── hugo.toml
    ├── go.mod                         # Imports the parent module
    ├── data/
    │   ├── visited.yaml
    │   └── places.yaml
    ├── content/
    │   ├── _index.md
    │   ├── about/index.md             # Embeds the global map
    │   └── posts/
    │       ├── two-weeks-at-tiger-muay-thai/index.md
    │       ├── copenhagen-weekend/index.md
    │       └── london-roundup/index.md
    └── layouts/
        ├── _default/single.html
        ├── _default/list.html
        └── index.html
```

Every file above is required for v0.1 unless explicitly marked optional in §13 (exampleSite).

---

## 3. Module manifest (`hugo.toml`)

```toml
# hugo-travel-map/hugo.toml
[module]
  [[module.mounts]]
    source = "assets"
    target = "assets"
  [[module.mounts]]
    source = "layouts"
    target = "layouts"

[params.travelMap]
  basemapUrl       = "https://demo-bucket.protomaps.com/v4.pmtiles"  # see §4.1
  basemapStyle     = "light"   # light | dark | white | grayscale | black
  strict           = true
  fitBoundsPadding = 40        # pixels around visited bbox on initial fit
  attribution      = ""        # optional extra attribution string
  countriesDetail  = "110m"    # 110m (default) | 50m (opt-in, requires user-supplied geojson)

  [params.travelMap.colors]
    # Used as CSS-var defaults; final values still controllable via :root vars
    visited   = "#e07a5f"
    unvisited = "#f1efe9"
    border    = "#d0cfc8"
    marker    = "#e07a5f"
```

`go.mod`:

```
module github.com/rushughes/hugo-travel-map

go 1.21
```

(No Go runtime dependencies — Hugo Modules use `go.mod` only for module graph metadata.)

---

## 4. External assets and bundling

### 4.1 Protomaps basemap

The default `basemapUrl` points to Protomaps' public demo PMTiles bucket. This is fine for development and low-traffic sites; the README must clearly state the upgrade path:

1. Build a regional/world `.pmtiles` file with [`go-pmtiles`](https://github.com/protomaps/go-pmtiles)
2. Upload to Cloudflare R2 (or any HTTP/Range-capable host)
3. Set `params.travelMap.basemapUrl` to the new URL

Style JSON is generated at runtime via the `protomaps-themes-base` package, parameterised by `basemapStyle`. The JS module (§9) imports it.

### 4.2 MapLibre GL JS

- Pulled via `npm install maplibre-gl pmtiles protomaps-themes-base` at the module repo
- Vendored copies committed under `assets/js/vendor/` so adopters don't need npm
- Bundled into the page via Hugo Pipes (`resources.Get` → `js.Build`) — see §8.1

### 4.3 Country polygons

`assets/data/countries.geojson` ships with the module:

- Source: Natural Earth Admin-0 Countries, scale 1:110m
- Simplified to Douglas-Peucker tolerance ~0.01 (or whatever yields ≤120KB)
- Each feature has properties `{ ISO_A3: string, NAME: string, NAME_LONG: string }`
- Antarctica included but rendered transparent by default (CSS-themable)

Adopters who want sharper polygons set `countriesDetail = "50m"` and place their own `static/countries-50m.geojson` — the partial picks it up via convention. (Implementation note: detect via `resources.GetMatch` first, fall back to bundled.)

---

## 5. Data schemas

### 5.1 `data/visited.yaml`

Flat list of ISO-3 country codes for countries the author has visited:

```yaml
# Top-level key: visited
visited:
  - THA
  - ESP
  - GBR
  - DNK
  - JPN
```

**Schema:**

```yaml
type: object
required: [visited]
properties:
  visited:
    type: array
    uniqueItems: true
    items:
      type: string
      pattern: "^[A-Z]{3}$"
```

Validation: every entry must be a recognised ISO-3 code present in the bundled `countries.geojson`. Unknown codes raise a build error under `strict: true`.

### 5.2 `data/places.yaml`

Optional. A flat list of personal city/venue/landmark definitions:

```yaml
places:
  - slug: phuket
    name: "Phuket"
    type: city
    coords: [7.8804, 98.3923]
    parent: THA

  - slug: copenhagen
    name: "Copenhagen"
    type: city
    coords: [55.6761, 12.5683]
    parent: DNK

  - slug: tiger-muay-thai
    name: "Tiger Muay Thai"
    type: venue
    coords: [7.9285, 98.2941]
    parent: phuket
```

**Schema:**

```yaml
type: object
required: [places]
properties:
  places:
    type: array
    items:
      type: object
      required: [slug, name, coords, parent]
      properties:
        slug:   { type: string, pattern: "^[a-z0-9][a-z0-9-]*$" }
        name:   { type: string, minLength: 1 }
        type:   { type: string, enum: [country, city, venue], default: venue }
        coords: # [lat, lng]
          type: array
          minItems: 2
          maxItems: 2
          items: { type: number }
        parent: # ISO-3 (string, 3 chars uppercase) OR a slug present elsewhere in places.yaml
          type: string
```

`parent` resolution rules:

- If the value matches `^[A-Z]{3}$` and exists in the bundled gazetteer → it's a country.
- Otherwise it must match a `slug` elsewhere in `places.yaml` (or in inline post front matter). The resolver walks the parent chain until it hits a country; that country becomes the place's effective country for shading.
- Cyclic parents are a build error.
- A place whose parent chain never resolves to a country is a build error.

### 5.3 Post front matter

Any Hugo page may declare `locations:` and (optionally) `mapExclude:`.

```yaml
# Example: minimal — references existing slugs
title: "Two weeks at Tiger Muay Thai"
date: 2025-03-12
locations:
  - thailand           # NOTE: see §5.4 for the country-name → ISO-3 alias rule
  - phuket             # resolved via places.yaml
  - tiger-muay-thai    # resolved via places.yaml
```

```yaml
# Example: inline definition for a one-off venue
title: "Copenhagen weekend"
date: 2024-11-02
locations:
  - DNK
  - copenhagen
  - slug: noma
    name: "Noma"
    type: venue
    coords: [55.6826, 12.6098]
    parent: copenhagen
```

```yaml
# Example: page mentions places but should NOT contribute to the global map
title: "Why I quit social media"
date: 2025-01-04
locations:
  - JPN
mapExclude: true
```

**Schema for each entry in `locations:`:**

- A **string** — interpreted as a slug (§5.4 resolver).
- An **object** — shape identical to a `places.yaml` entry (§5.2). Inline-defined places are first-class for the purposes of resolution and emission.

`mapExclude` is a top-level boolean on the page; default `false`.

### 5.4 Resolver order (build-time)

Given a token `T` from a page's `locations:`:

1. **Inline object?** Validate (§5.2 schema), register it as if it lived in `places.yaml`, and use it.
2. **String matching `^[A-Z]{3}$`?** Look up in bundled country gazetteer; error if not found.
3. **String slug otherwise?** Look up in this priority order:
   1. `data/places.yaml`
   2. The bundled country **name → ISO-3** alias table (so `thailand`, `united-kingdom` etc. work). Built from `NAME_LONG` lowercased + dashed at module-build time.
   3. Inline-registered places from any page processed earlier in the build (order is well-defined: alphabetical by page path).
4. **Not found?** Under `strict: true` → `errorf` (§7); under `strict: false` → `warnf` and skip.

### 5.5 Visited set (build-time)

```
visited_set =
    SET(data.visited.visited)
  ∪ SET(country(loc) for page in pages
                     for loc  in page.locations
                     if not page.mapExclude)
```

where `country(loc)` walks the parent chain of `loc` until it hits an ISO-3.

A page with `mapExclude: true` does **not** contribute to `visited_set`, does **not** contribute markers, and does **not** appear in `postsByCountry`. Its slugs are still validated.

---

## 6. Emitted JSON data blob

Built once per page that calls the partial. Embedded as:

```html
<script type="application/json" id="travel-map-data">
{ ...payload... }
</script>
```

Payload shape:

```ts
{
  "version": "0.1",
  "visited": ["THA", "ESP", "GBR"],          // ISO-3, sorted, deduped
  "places": [                                 // GeoJSON FeatureCollection-like
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [98.2941, 7.9285] },  // [lng, lat]
      "properties": {
        "slug":     "tiger-muay-thai",
        "name":     "Tiger Muay Thai",
        "type":     "venue",
        "parent":   "phuket",
        "country":  "THA",
        "posts":    [
          { "title": "Two weeks at Tiger Muay Thai",
            "url":   "/posts/two-weeks-at-tiger-muay-thai/",
            "date":  "2025-03-12" }
        ]
      }
    }
  ],
  "postsByCountry": {                         // ISO-3 → posts referencing that country
    "THA": [
      { "title": "Two weeks at Tiger Muay Thai",
        "url":   "/posts/two-weeks-at-tiger-muay-thai/",
        "date":  "2025-03-12" }
    ]
  },
  "config": {
    "basemapUrl":       "...",
    "basemapStyle":     "light",
    "fitBoundsPadding": 40
  }
}
```

Rules:

- `visited` is the full set (§5.5), even for ISO codes that have no posts.
- `places` includes every place referenced by any non-`mapExclude` page, deduped by slug. If the same slug is referenced by multiple posts, `properties.posts` is the union.
- Country-typed entries (a page tagged `THA` directly, no nested place) do **not** produce a marker; they only feed `visited` and `postsByCountry`.
- Every place in `places` must have `country` populated (the resolved ISO-3 of its chain).
- `posts[].date` is ISO-8601 (`YYYY-MM-DD`).

---

## 7. Build-time pipeline (Hugo / Go templates)

Pseudocode for `layouts/partials/travel-map-data.html`:

```
1. Load $config = site.Params.travelMap
2. Load $countries = resources.Get "data/countries.geojson" | resources.UnmarshalJSON
3. Build $countryByISO  = map[string]Country  from $countries
4. Build $countryByName = map[string]string   (NAME_LONG-slugified → ISO-3)
5. Load $placesYaml = site.Data.places.places (default [])
6. Build $placesBySlug = map[string]Place from $placesYaml
7. Initialise $inlinePlaces = {} (slug → Place), $postsByCountry = {}, $visitedFromPosts = set()
8. For $page in (where site.RegularPages "Params.locations" "ne" nil):
     If $page.Params.mapExclude → continue (still validate slugs in strict mode)
     For $loc in $page.Params.locations:
       Resolve $loc per §5.4 → $place (concrete object with slug/coords/parent/country)
       If $place.type ∈ {city, venue}:
         $inlinePlaces[$place.slug] ||= clone($place)
         Append { title, url, date } of $page to $inlinePlaces[$place.slug].posts
       $iso = $place.country
       Append { title, url, date } of $page to $postsByCountry[$iso]
       Add $iso to $visitedFromPosts
9. $visited = sort(unique( site.Data.visited.visited ∪ $visitedFromPosts ))
10. Validate every $iso in $visited exists in $countryByISO; errorf otherwise
11. Emit JSON blob per §6
```

Errors:

- Unresolved slug (strict): ``errorf "[hugo-travel-map] %s in %s did not resolve. Did you mean %s?"`` — include best-match suggestion via Hugo's `strings.LevenshteinDistance` or a hand-rolled prefix match.
- Missing `coords` on inline object: errorf with file path and offending entry.
- Unknown ISO-3 in `visited.yaml`: errorf with offending code.
- Cyclic `parent` chain: errorf with chain printed.

Under `strict: false` all of the above become `warnf` and the offending location is dropped from the build.

---

## 8. Partial and shortcode signatures

### 8.1 `partials/travel-map.html`

Usage:

```go-html-template
{{ partial "travel-map" . }}
{{ partial "travel-map" (dict "ctx" . "height" "640px" "class" "my-map") }}
```

Behaviour:

- Accepts either a Page (positional `.`) or a `dict` with at least `ctx` (the page) plus optional `height`, `class`, `id`.
- Renders the host element:
  ```html
  <div id="{{ $id }}"
       class="travel-map {{ $class }}"
       style="--travel-map-height: {{ $height | default "500px" }};"
       data-travel-map>
    <div class="travel-map__hint">Click to enable scroll zoom</div>
  </div>
  ```
- Calls `partial "travel-map-data"` to emit the JSON blob inside the host element.
- Pulls and bundles JS/CSS via Hugo Pipes once per site:
  ```go-html-template
  {{ $js  := resources.Get "js/travel-map.js" | js.Build (dict "minify" true "target" "es2020") | fingerprint }}
  {{ $css := resources.Get "css/travel-map.css" | minify | fingerprint }}
  ```
  Output `<link>` and `<script type="module" defer>` tags. Use `.Store` / `.Once` semantics so multiple partials on a page produce one bundle.
- Unknown keys in the dict are ignored (forward compat for v0.2 args like `scope="post"`).

### 8.2 `shortcodes/travel-map.html`

```go-html-template
{{ partial "travel-map" (dict "ctx" .Page
                              "height" (.Get "height")
                              "class"  (.Get "class")
                              "id"     (.Get "id")) }}
```

Usage in markdown:

```
{{< travel-map height="600px" class="full" >}}
```

---

## 9. Runtime JS — `assets/js/travel-map.js`

ES module, bundled by Hugo Pipes. Pseudocode:

```js
import maplibregl from "./vendor/maplibre-gl.js";
import { Protocol } from "./vendor/pmtiles.js";
import layers from "protomaps-themes-base";

const HOSTS = document.querySelectorAll("[data-travel-map]");
if (HOSTS.length) {
  maplibregl.addProtocol("pmtiles", new Protocol().tile);
  HOSTS.forEach(initMap);
}

function initMap(host) {
  const data = JSON.parse(host.querySelector("script#travel-map-data").textContent);
  const { visited, places, postsByCountry, config } = data;

  const map = new maplibregl.Map({
    container: host,
    style: buildStyle(config),
    attributionControl: { compact: true },
    cooperativeGestures: true,           // click-to-enable scroll-zoom; mobile two-finger drag
    fadeDuration: 0,
  });

  map.on("load", () => {
    addCountryLayers(map, visited, config);
    addPlaceMarkers(map, places, config);
    fitToVisited(map, visited, config);
    wireCountryClicks(map, postsByCountry);
    wireCountryHover(map);
    wirePlaceClicks(map);
  });
}

function buildStyle({ basemapUrl, basemapStyle }) {
  return {
    version: 8,
    glyphs: "https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf",
    sprite: "https://protomaps.github.io/basemaps-assets/sprites/v4/light",
    sources: {
      protomaps: { type: "vector", url: `pmtiles://${basemapUrl}`, attribution: "© OpenStreetMap, Protomaps" },
      countries: { type: "geojson", data: "/<bundled-countries.geojson-url>", promoteId: "ISO_A3" },
    },
    layers: [
      ...layers("protomaps", basemapStyle),
      {
        id: "country-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            "var(--travel-map-hover, #cfa898)",       // resolved at injection time, see CSS notes
            ["in", ["get", "ISO_A3"], ["literal", visitedList]],
            "var(--travel-map-visited, #e07a5f)",
            "var(--travel-map-unvisited, #f1efe9)",
          ],
          "fill-opacity": 0.85,
        },
      },
      { id: "country-line", type: "line", source: "countries",
        paint: { "line-color": "var(--travel-map-border, #d0cfc8)", "line-width": 0.5 } },
    ],
  };
}
```

Notes / required behaviour:

- **CSS variable indirection.** MapLibre paint expressions don't natively read CSS vars. At init time, read computed styles from `host`:
  ```js
  const cs = getComputedStyle(host);
  const visitedColor = cs.getPropertyValue("--travel-map-visited").trim() || "#e07a5f";
  ```
  and substitute concrete colours into the paint expressions. (Spec: do this for `visited`, `unvisited`, `border`, `hover`, `marker`.)
- **`addPlaceMarkers`**: iterate `places.features`, create `new maplibregl.Marker({ element })` where `element` is a small `<div class="travel-map__marker">` themed via CSS var `--travel-map-marker`. Bind a `Popup` per marker; popup HTML renders `name → parent → country` and a `<ul>` of post links (template described in §10).
- **`fitToVisited`**: build a bounding box from the union of geometries of visited countries (use the `countries` source data already in memory). Pad with `config.fitBoundsPadding`. If `visited` is empty, default to a world view (`[[-170, -55], [180, 75]]`).
- **`wireCountryClicks`**:
  - On `click` of `country-fill`, read `feature.properties.ISO_A3`.
  - If `ISO_A3 ∈ visited` and `postsByCountry[ISO_A3]` is non-empty → popup with country name + post list.
  - If `ISO_A3 ∈ visited` and no posts → popup with country name + "Visited" badge.
  - Else → no-op (inert).
- **`wireCountryHover`** (desktop only — gate on `matchMedia("(hover: hover)")`):
  - On `mousemove`, set feature-state `hover: true` for the hovered country and clear it for the previous.
  - On `mouseleave`, clear all hover state.
- **Mobile hint.** If `cooperativeGestures` is true, MapLibre handles the overlay copy itself, but we keep a fallback `.travel-map__hint` element that hides via CSS once the map has the focus class. Also add a one-line copy: "Use one finger to scroll, two fingers to pan the map" — implementation injects this into MapLibre's gesture overlay via the `locale` option:
  ```js
  locale: {
    "TouchPanBlocker.Message": "Use two fingers to move the map",
    "ScrollZoomBlocker.Message": "Use ⌘ + scroll to zoom the map",
  }
  ```

---

## 10. Popup templates

### 10.1 Country popup (built in JS — no Hugo template needed)

```html
<div class="travel-map-popup travel-map-popup--country">
  <h3 class="travel-map-popup__title">{{NAME}}</h3>
  {{#if visited && posts.length === 0}}
    <span class="travel-map-popup__badge">Visited</span>
  {{/if}}
  {{#if posts.length > 0}}
    <ul class="travel-map-popup__posts">
      {{#each posts}}
        <li><a href="{{url}}">{{title}}</a> <time>{{date}}</time></li>
      {{/each}}
    </ul>
  {{/if}}
</div>
```

### 10.2 Place popup — `layouts/partials/travel-map-popup.html`

Rendered server-side as part of the JSON blob payload (each place's `properties` may include a pre-rendered `popupHtml` field — implementer's choice; if omitted, build identical markup client-side):

```html
<div class="travel-map-popup travel-map-popup--place">
  <h3 class="travel-map-popup__title">{{ .name }}</h3>
  <p class="travel-map-popup__parent">
    {{ if .parentName }}{{ .parentName }} · {{ end }}{{ .countryName }}
  </p>
  {{ with .posts }}
    <ul class="travel-map-popup__posts">
      {{ range . }}
        <li><a href="{{ .url }}">{{ .title }}</a> <time>{{ .date }}</time></li>
      {{ end }}
    </ul>
  {{ end }}
</div>
```

Recommended approach: keep popup rendering **client-side** and small. The Hugo partial above is for adopters who want to override popup HTML in their own theme via Hugo's layout lookup order (place a file at `layouts/partials/travel-map-popup.html` to shadow ours).

---

## 11. CSS — `assets/css/travel-map.css`

Use CSS custom properties. Adopters override at `:root` or on `.travel-map`.

```css
.travel-map {
  --travel-map-height:   500px;
  --travel-map-visited:  #e07a5f;
  --travel-map-unvisited:#f1efe9;
  --travel-map-border:   #d0cfc8;
  --travel-map-hover:    #cfa898;
  --travel-map-marker:   var(--travel-map-visited);
  --travel-map-popup-bg: #ffffff;
  --travel-map-popup-fg: #1d1d1d;

  position: relative;
  width: 100%;
  height: var(--travel-map-height);
  overflow: hidden;
  border-radius: 6px;
}

.travel-map__marker {
  width: 10px; height: 10px; border-radius: 50%;
  background: var(--travel-map-marker);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.85);
}

.travel-map__hint { /* fallback hint — usually hidden once cooperativeGestures kicks in */ }

.travel-map-popup { font: 14px/1.4 system-ui, sans-serif; }
.travel-map-popup__title { margin: 0 0 .25rem; font-size: 1rem; }
.travel-map-popup__badge { display:inline-block; font-size:.75rem; padding:1px 6px;
                           border-radius: 999px; background: var(--travel-map-visited);
                           color: #fff; }
.travel-map-popup__posts { list-style: none; padding: 0; margin: .25rem 0 0; }
.travel-map-popup__posts li { margin: .15rem 0; }
.travel-map-popup__posts time { color: #888; font-size: .8em; margin-left: .35rem; }
```

Required: load this CSS via Hugo Pipes from the partial. Required: import MapLibre's own CSS (`maplibre-gl.css`) in the same bundle.

---

## 12. Configuration reference

All keys live under `params.travelMap` in the consumer's `hugo.toml`. Defaults are in §3.

| Key | Type | Default | Description |
|---|---|---|---|
| `basemapUrl` | string (URL) | Protomaps demo PMTiles | Vector tile source (PMTiles). |
| `basemapStyle` | enum | `"light"` | One of `light`, `dark`, `white`, `grayscale`, `black`. |
| `strict` | bool | `true` | Fail build on unresolved slugs. |
| `fitBoundsPadding` | int | `40` | Pixels around visited bbox. |
| `attribution` | string | `""` | Extra attribution string appended to OSM/Protomaps. |
| `countriesDetail` | enum | `"110m"` | `"110m"` or `"50m"` (50m requires user-supplied geojson at `static/countries-50m.geojson`). |
| `colors.visited` | CSS color | `#e07a5f` | Default visited fill. Overridable via CSS var. |
| `colors.unvisited` | CSS color | `#f1efe9` | Default unvisited fill. |
| `colors.border` | CSS color | `#d0cfc8` | Country border. |
| `colors.marker` | CSS color | `#e07a5f` | Marker dot. |

Per-call partial overrides: `height`, `class`, `id` (see §8.1).

---

## 13. `exampleSite/`

Must demonstrate every v0.1 feature.

### 13.1 `exampleSite/hugo.toml`

```toml
baseURL = "https://example.com/"
title   = "hugo-travel-map example"

[module]
  [[module.imports]]
    path = "github.com/rushughes/hugo-travel-map"

[params.travelMap]
  # (use defaults; show one override to prove it works)
  fitBoundsPadding = 60
```

### 13.2 `exampleSite/data/visited.yaml`

```yaml
visited:
  - THA
  - ESP
  - GBR
  - DNK
  - JPN
  - PRT
  - USA
```

### 13.3 `exampleSite/data/places.yaml`

```yaml
places:
  - { slug: phuket,     name: "Phuket",     type: city,  coords: [7.8804, 98.3923],  parent: THA }
  - { slug: copenhagen, name: "Copenhagen", type: city,  coords: [55.6761, 12.5683], parent: DNK }
  - { slug: london,     name: "London",     type: city,  coords: [51.5074, -0.1278], parent: GBR }
  - { slug: tiger-muay-thai, name: "Tiger Muay Thai", type: venue,
      coords: [7.9285, 98.2941], parent: phuket }
```

### 13.4 Posts (must exercise every code path)

| Path | What it proves |
|---|---|
| `posts/two-weeks-at-tiger-muay-thai/index.md` | Inline-style references to existing slugs across the parent chain |
| `posts/copenhagen-weekend/index.md` | Inline object definition for a one-off venue (`Noma`) |
| `posts/london-roundup/index.md` | Country-only tagging (`GBR`) — no marker, contributes only to `postsByCountry` |
| `posts/why-i-quit-social-media/index.md` *(optional)* | `mapExclude: true` page that still validates slugs |

### 13.5 `exampleSite/content/about/index.md`

```markdown
---
title: "About"
---

Here's where I've been:

{{< travel-map height="600px" >}}
```

### 13.6 Layouts

Minimal — single page renders content + frontmatter. List page lists all posts. Index page links to about and posts. No styling beyond what's necessary to prove the map renders.

---

## 14. README outline (`README.md`)

Required sections in this order:

1. **One-line description** + screenshot (PNG checked into repo at `assets/screenshot.png`, 1600×900-ish, captured from `exampleSite/about`)
2. **Features** — bullet list pulled from §9.1 of the brainstorm
3. **Requirements** — Hugo extended ≥ v0.156.0; modules enabled
4. **Installation** —
   ```
   hugo mod init github.com/you/your-blog
   hugo mod get github.com/rushughes/hugo-travel-map
   ```
   plus the `[[module.imports]]` snippet for `hugo.toml`
5. **Quick start** — create `data/visited.yaml`, drop `{{< travel-map >}}` on a page, run `hugo serve`
6. **Data files** — schemas for `data/visited.yaml` and `data/places.yaml` (link to §5 of this spec or inline the schemas)
7. **Front matter** — how to tag a page, including the inline-object form
8. **Configuration** — table from §12 of this spec
9. **Theming** — CSS variables list with copy-paste override block
10. **Self-hosting the basemap** — point to `go-pmtiles` and Cloudflare R2; concrete `basemapUrl` swap
11. **Roadmap** — short v0.2 bullet list (taxonomy archive pages, multi-visit tracking, mini-maps)
12. **License** — MIT

Length target: 250–400 lines. The screenshot does most of the selling work above the fold.

---

## 15. Acceptance criteria (v0.1 done)

The module is shippable when **every** item below is true:

1. `cd exampleSite && hugo server` boots clean with no errors and renders an interactive map at `/about/`.
2. The map shows shaded fills for every country in `exampleSite/data/visited.yaml` plus any country derived from posts.
3. Each non-`mapExclude` post that references a city/venue produces exactly one marker per unique slug, regardless of how many posts reference it.
4. Clicking a visited country with posts opens a popup listing those posts (title, date, working link).
5. Clicking a visited country **without** posts opens a popup with country name and a "Visited" badge.
6. Clicking an unvisited country does nothing.
7. Hovering a country on a desktop browser highlights its fill; tapping on mobile is the only interaction available there.
8. Map respects `cooperativeGestures` — page can be scrolled past on mobile with one finger; map pans with two.
9. Mistyping a slug in front matter (e.g. `phukets`) produces a build error containing the file path, the offending slug, and a "did you mean" suggestion.
10. Setting `mapExclude: true` on a page removes its locations from the emitted blob; build still validates the slugs.
11. CSS variables (`--travel-map-visited` etc.) override the defaults when set on `:root` or `.travel-map`.
12. Adopters can swap `basemapUrl` to a self-hosted PMTiles file via `params.travelMap.basemapUrl` with no other code changes.
13. README sections 1–12 are present; screenshot is checked in; MIT `LICENSE` file is at the repo root.
14. The repo has a tagged release: `v0.0.1` for the iteration phase; promoted to `v0.1.0` once all of the above are stable on `rus.io`.
15. `rus.io` (the demo target at `github.com/rushughes/rusio`) imports the module via `hugo mod get` and renders a working map on its about page.

---

## 16. Notes for v0.2 forward compatibility

Decisions in v0.1 that v0.2 will lean on — do **not** break these signatures:

- The partial dict accepts unknown keys silently. v0.2 will add `scope="post"` (per-post mini-map) and `scope="country" iso="THA"` (archive page map) without changing the partial name.
- The emitted JSON blob carries `version: "0.1"`. v0.2 will bump it; the JS reads `data.version` and may apply a shim for older blobs.
- `places[].properties.posts[]` is an array; v0.2 will add `firstVisited` / `lastVisited` to each place by aggregating post dates. Authors do not need to do anything new — purely derivable.
- Taxonomy term pages (v0.2) will live at `/places/{country-slug}/` and `/places/{country-slug}/{city-slug}/`. v0.1 must not register a `places` taxonomy of its own (so consumers can without conflict).
- Marker clustering (v0.2) will be opt-in via `params.travelMap.cluster = true`. v0.1 ignores the key if set.

---

## 17. Build & release checklist

1. Implement per sections 2–11.
2. Vendor MapLibre + pmtiles + protomaps-themes-base into `assets/js/vendor/`. Pin versions in `package.json`.
3. Generate `assets/data/countries.geojson` from Natural Earth Admin-0 1:110m, simplified, stripped to required properties.
4. Wire CI (GitHub Actions): on push, run `hugo --source exampleSite --gc --minify` and fail if exit ≠ 0.
5. Capture screenshot of `exampleSite/about/` running locally; check in.
6. Tag `v0.0.1`, push.
7. In `rusio` repo: `hugo mod get github.com/rushughes/hugo-travel-map@v0.0.1`, add the partial to its about page, verify locally, deploy.
8. Iterate until §15 passes end-to-end on `rus.io`.
9. Tag `v0.1.0`. Update README to point to the rus.io demo.

---

*End of specification.*
