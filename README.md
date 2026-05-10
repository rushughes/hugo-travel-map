# hugo-travel-map

Interactive travel map as a **Hugo module**: visited countries (Natural Earth polygons), optional place markers, and post links—powered by **MapLibre GL JS** and **Protomaps PMTiles**.

![Example site map](assets/screenshot.png)

---

## Features

- Declare visited countries in `data/visited.yaml` as ISO-3166-1 alpha-3 codes (`THA`, `GBR`, …).
- Optional `data/places.yaml` for cities and venues (`slug`, `name`, `coords` as `[lat, lng]`, `parent`).
- Tag any page with `locations:` in front matter—string slugs, ISO codes, country-name aliases, or inline place objects.
- Strict mode (`strict: true` by default) fails the build on bad slugs with file path + best-effort “did you mean …” from known slugs.
- `mapExclude: true` omits a page from emitted map data while still validating its locations.
- MapLibre map with Protomaps vector basemap (default public demo PMTiles URL), country fill (visited / unvisited / hover on desktop), borders, and markers for referenced cities/venues.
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

- **String** entries: resolve in order: inline map object → ISO-3 → `places.yaml` → bundled country name aliases → inline places from earlier pages (alphabetically by content path) and earlier entries on the same page.
- **`mapExclude: true`**: still validates locations; does **not** add countries/markers/posts to the map JSON.

---

## Configuration

Defaults live in the module’s [hugo.toml](hugo.toml). Override under `[params.travelMap]`:

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `basemapUrl` | string | Protomaps demo PMTiles | Vector tile source URL (HTTP Range / PMTiles). |
| `basemapStyle` | string | `light` | `light`, `dark`, `white`, `grayscale`, `black`. |
| `strict` | bool | `true` | Fail build on unresolved slugs / bad data. |
| `fitBoundsPadding` | int | `40` | Padding (px) when fitting visited countries. |
| `attribution` | string | `""` | Extra attribution appended in the map control. |
| `countriesDetail` | string | `110m` | `110m` uses bundled polygons; `50m` expects `static/countries-50m.geojson` in **your** site. |
| `colors.visited` | color | `#e07a5f` | Default fill for visited countries. |
| `colors.unvisited` | color | `#f1efe9` | Unvisited fill. |
| `colors.border` | color | `#d0cfc8` | Country outlines. |
| `colors.marker` | color | `#e07a5f` | Marker dot. |

Partial arguments (optional dict when calling `partial "travel-map"`): `height`, `class`, `id`.

---

## Theming

Override CSS variables on `:root` or on `.travel-map`:

```css
:root {
  --travel-map-visited: #2a6f4f;
  --travel-map-unvisited: #f4f1ea;
  --travel-map-border: #c8c6bf;
  --travel-map-hover: #5c9e7a;
  --travel-map-marker: #2a6f4f;
  --travel-map-popup-bg: #ffffff;
  --travel-map-popup-fg: #1a1a1a;
}
```

Map paint colors are sampled from computed styles at runtime so MapLibre expressions receive concrete color values.

---

## Self-hosting the basemap

The default `basemapUrl` points at Protomaps’ public demo bucket—fine for development and low traffic.

For production:

1. Build or obtain a `.pmtiles` file (e.g. with [go-pmtiles](https://github.com/protomaps/go-pmtiles)).
2. Host it on any **HTTP Range**-capable storage (e.g. Cloudflare R2).
3. Set `params.travelMap.basemapUrl` to the public URL of that file.

No code changes are required beyond the URL.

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

To regenerate `assets/data/countries.geojson` from Natural Earth 110m:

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
