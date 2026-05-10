# `hugo-travel-map` — Brainstorm & Design Document

**Status:** Pre-specification brainstorm
**Audience:** LLM tasked with producing the formal v0.1 specification
**Owner:** Rus (rus.io)
**Target output:** A reusable Hugo module published on GitHub under MIT licence
**Date:** 2026-05-10

---

## 1. Document Purpose

This document captures the full design conversation behind the `hugo-travel-map` module: what we're building, why, what alternatives we considered, what we decided, and what we deferred. It is not the specification — it is the input to whoever (likely Claude Code) writes the specification.

The receiving LLM should read this end-to-end before producing a formal spec. The expected output of *that* spec is a tight, unambiguous document covering repo structure, file contracts, data schemas, build-time pseudocode, runtime JS module API, MapLibre layer configuration, and an `exampleSite/` blueprint — sized for direct execution in Cursor or Claude Code.

---

## 2. Project Vision

A Hugo module that lets any blogger:

- Track countries they've visited and shade them on an interactive world map
- Tag posts with locations (countries, cities, specific venues) using flat front-matter tags
- Embed a world map on an "about" page (or anywhere) showing visited countries plus markers for places referenced in posts
- Click a country to see a list of posts related to that country
- Adopt the module via `hugo mod get github.com/rus/hugo-travel-map` with sensible zero-config defaults

The module is intended as a public open-source contribution — there is a genuine gap in the Hugo ecosystem (the closest existing solutions are standalone JavaScript apps or third-party iframe services like Datawrapper or 3pulse).

---

## 3. Background & Why This Stack

### 3.1 Why a Hugo module (vs. theme component or copy-paste snippet)

- Hugo Modules are based on Go modules; one-line install, version-pinnable, upgradable
- Established pattern: `gethugothemes/hugo-modules` ships 30+ such modules; `rootwork/hugo-module-site` is a clean reference
- Theme-agnostic — works alongside any Hugo theme
- Author can use the module on `rus.io` and others can adopt it without forking

### 3.2 Why MapLibre GL JS + Protomaps PMTiles (vs. alternatives)

We considered three rendering approaches:

| Approach | Pros | Cons | Verdict |
|----------|------|------|---------|
| D3 + TopoJSON SVG | Lightweight (~100KB), no tile server, crisp at any zoom | Static feel, awkward for zoom-to-venue, manual interactivity | Rejected as primary; could exist as a "lite" mode later |
| Leaflet + raster tile provider (Mapbox, Stadia) | Familiar, mature | API key dependency, rate limits, vendor lock-in, surprise bills | Rejected |
| **MapLibre GL JS + Protomaps PMTiles** | Self-hostable, no API key, OSM-based, vector tiles, data-driven styling, WebGL-smooth | Slightly heavier than D3, newer stack | **Chosen** |

Protomaps' own documentation now puts `protomaps-leaflet` in maintenance mode and recommends MapLibre GL JS for new projects, so we follow suit. Leaflet was a serious candidate but loses on data-driven country shading, which is core to this module's job.

### 3.3 Why the basemap is *just* the basemap

Protomaps gives us roads, labels, terrain — i.e. a backdrop. The "I've visited these countries" colour overlay is **a separate GeoJSON layer** rendered on top by MapLibre. Country polygons come from Natural Earth Admin-0 (simplified, bundled with the module). This separation matters: we can ship the module with country polygons baked in and let consumers use whichever basemap source they prefer.

---

## 4. Personas & User Stories

### 4.1 Personas

- **The Author (primary):** A Hugo blogger who travels and writes about it. Wants minimal friction when tagging a post. Owns the site.
- **The Visitor:** Reads the blog. May click around the map to discover travel content.
- **The Adopter:** Another Hugo developer who finds the module on GitHub and wants to use it on their own site with minimal config.

### 4.2 User Stories — v0.1

**Author**
- As an author, I want to tag a post with one or more locations so it appears on my map
- As an author, I want to record countries I've visited but haven't written about, so they still shade on the map
- As an author, I want to define a custom venue (e.g. a specific gym in Phuket) inline in a post's front matter, without having to maintain a separate file
- As an author, I want the build to fail loudly when I mistype a location slug, so typos don't silently disappear from the map
- As an author, I want to embed the map on my about page with a single Hugo partial or shortcode call

**Visitor**
- As a visitor, I want to see a world map showing where the author has been, with visited countries clearly distinguished
- As a visitor, I want to click a country and see the posts written about places in that country
- As a visitor, I want markers showing specific cities or venues mentioned in posts
- As a visitor, I want the map to load fast and work well on mobile

**Adopter**
- As an adopter, I want to install the module via `hugo mod get` and get a working map with sensible defaults
- As an adopter, I want a clear `exampleSite/` I can run locally to see how everything fits together
- As an adopter, I want to start with the free Protomaps CDN and later swap in my own R2/S3-hosted PMTiles file via config
- As an adopter, I want to customise visited/unvisited colours, marker styles, and popup styles via CSS variables

---

## 5. User Journeys

### 5.1 Author journey (writing a travel post)

1. Author writes `content/posts/two-weeks-at-tiger-muay-thai/index.md` (page bundle)
2. Adds front matter:
   ```yaml
   title: "Two weeks at Tiger Muay Thai"
   date: 2025-03-12
   locations:
     - thailand
     - phuket
     - slug: tiger-muay-thai
       name: "Tiger Muay Thai"
       coords: [7.9285, 98.2941]
       parent: phuket
   ```
3. On `hugo serve`, module validates each location:
   - `thailand` → resolved against bundled country gazetteer ✓
   - `phuket` → not in bundled data; resolved against `data/places.yaml` ✓
   - `tiger-muay-thai` → defined inline ✓
4. About page rebuilds; Thailand is now shaded, a marker appears at Tiger Muay Thai's coords, and clicking Thailand shows this post in the country popup.

### 5.2 Visitor journey

1. Lands on `/about/`
2. Sees a world map auto-fit to the bounding box of visited countries
3. Visited countries are shaded; unvisited remain neutral
4. City/venue markers cluster reasonably
5. Hovers a country — name appears (or simple highlight)
6. Clicks Thailand — in-page popup/panel shows: country name, count of posts, list of post titles linking to each post
7. Clicks a venue marker — popup shows: venue name, parent city, parent country, list of posts mentioning it

### 5.3 Adopter journey

1. Discovers `hugo-travel-map` on GitHub via README/screenshot
2. Runs:
   ```
   hugo mod init github.com/them/their-blog
   hugo mod get github.com/rus/hugo-travel-map
   ```
3. Adds module import to `hugo.toml`
4. Creates `data/visited.yaml` with their ISO-3 list
5. Optionally creates `data/places.yaml` for venues they reference repeatedly
6. Adds `{{ partial "travel-map" . }}` to their about page template (or `{{< travel-map >}}` shortcode)
7. Builds; sees the default Protomaps CDN basemap with their data overlaid
8. Later, when traffic justifies it, generates a regional PMTiles file with `go-pmtiles`, uploads to Cloudflare R2, and updates the basemap URL in module config

---

## 6. The Conversation Arc — How We Got Here

This section captures the design questions and how the answers evolved. It's deliberately preserved so the spec author understands the reasoning, not just the conclusions.

### 6.1 Q: Does Hugo support modules at all?
**A:** Yes. Hugo Modules (since v0.56) are built on Go modules. Publish to GitHub, tag a release, others import via `hugo mod get`. Confirmed via Hugo's official docs and existing module ecosystems.

### 6.2 Q: Is there already a Hugo module for travel maps?
**A:** No. Existing solutions are either third-party hosted services (Datawrapper iframes, 3pulse, scratchmymap), standalone JS apps (`misc0110/TravelMap`), or one-off blog posts. Genuine gap to fill.

### 6.3 Q: Originally proposed: D3 + TopoJSON for shaded map; Leaflet for markers. Is there a more modern stack?
**A:** Yes — MapLibre GL JS + Protomaps PMTiles + OSM. Self-hostable, no tile-server lock-in, vector tiles, data-driven styling. Better unified solution than the hybrid originally proposed. Author surfaced this; we revised the stack accordingly.

### 6.4 Q: Why is a single `data/places.yaml` better than per-post location data?
**A:** It isn't, necessarily. Initial proposal centralised everything; on reflection, post front matter is the natural home for the post→place relationship (Hugo's taxonomy/aggregation gives you the reverse index for free). Centralising creates a second file the author has to maintain in sync.

### 6.5 Q: But where do "visited but not written about" countries live?
**A:** A small `data/visited.yaml` — flat ISO-3 list, ~30 lines max for most authors. Out-of-band data that can't be derived from posts.

### 6.6 Q: And custom venues that aren't in any standard gazetteer?
**A:** Two options:
- Inline in post front matter (locality of reference, post is self-contained)
- Promoted to a `data/places.yaml` once referenced more than once

We support both. Inline by default; shared file as an optional optimisation.

### 6.7 Q: Visited countries derived from posts, explicit list, or both?
**A:** Union of both. Derive ISO codes from any post's location chain, union with `data/visited.yaml`.

### 6.8 Q: Flat tags or structured/nested?
**A:** Flat. `locations: [thailand, phuket, tiger-muay-thai]` is three independent tags; the resolver figures out hierarchy by lookup. Plays nicely with Hugo's existing taxonomy mental model. Authors can tag terse or explicit; the resolver infers parents either way.

### 6.9 Q: Click-country-show-posts in v0.1?
**A:** Yes, MVP-scoped. Build-time emit `{ISO: [post...]}` JSON; click handler reads it; in-page popup. No deep links, no city-level clicks, no archive pages — those are v0.2.

### 6.10 Q: What counts as a "post" for the map?
**A:** Any Hugo page with `locations:` in front matter. The author personally uses page bundles only, but the module doesn't enforce it.

### 6.11 Q: Click handler — popup or navigation?
**A:** Popup for v0.1. Navigation to `/places/thailand/` archive pages is v0.2 (and complementary, not exclusive).

### 6.12 Q: Multi-visit tracking?
**A:** v0.2. Will derive "first visited" / "last visited" from post dates.

### 6.13 Q: Default map view?
**A:** Fit bounds to visited countries on load.

### 6.14 Q: One map or multiple?
**A:** Three eventually:
- **About-page world map** (v0.1)
- **Archive maps** at `/places/thailand/`, `/places/thailand/phuket/` (v0.2)
- **Per-post mini-maps** via inline shortcode (v0.2)

---

## 7. Architecture Summary

### 7.1 Three-tier data model

```
┌──────────────────────────────────┐
│ Tier 1: data/visited.yaml        │  Flat ISO-3 list. Source of truth for
│                                  │  countries shaded on the map regardless
│                                  │  of whether posts exist for them.
└──────────────────────────────────┘

┌──────────────────────────────────┐
│ Tier 2: data/places.yaml         │  Optional personal gazetteer. Stores
│ (optional, user-maintained)      │  cities/venues the author references
│                                  │  repeatedly. One canonical definition,
│                                  │  posts just tag the slug.
└──────────────────────────────────┘

┌──────────────────────────────────┐
│ Tier 3: post front matter        │  Per-post location tags. Either string
│ (locations: [...])               │  slugs (refs to T1/T2/bundled) or inline
│                                  │  objects (full definition for one-off
│                                  │  places). Can also override fields on
│                                  │  known places.
└──────────────────────────────────┘

Bundled with the module:
  - Country polygons (Natural Earth Admin-0, simplified, ~100KB)
  - ISO-3 → country name lookup
  - NO cities or venues — those are user-defined
```

### 7.2 Resolver order

For each entry in a post's `locations:` array:

1. **Inline object?** Use it directly. Validate required fields.
2. **String slug?** Look up in:
   - `data/places.yaml` (cities/venues defined by user)
   - Bundled country gazetteer (ISO-3 / known country names → polygon + label point)
3. **Not found?** Build error if `strict: true` (default); warning + skip if `strict: false`.

### 7.3 Visited-countries set

```
visited_set = SET(data/visited.yaml entries)
            ∪ SET(country derived from each location's parent chain across all posts)
```

### 7.4 Build-time vs run-time split

**Build-time (Hugo, Go templates):**
- Parse `data/visited.yaml`, `data/places.yaml`
- Walk all pages with `locations:` front matter
- Resolve every location through the tier chain
- Validate; fail build on unresolved slugs (when `strict: true`)
- Emit two artefacts into the rendered page:
  1. A JSON blob: `{visited: [ISO...], places: [GeoJSON Feature...], postsByCountry: {ISO: [{title, url, date}...]}}`
  2. The `<div id="travel-map">` host element
- Pull Natural Earth country GeoJSON from the module's bundled assets

**Run-time (browser, JS):**
- Read the embedded JSON blob
- Initialise MapLibre GL JS
- Configure layers in this order (bottom to top):
  1. Protomaps basemap (raster fallback or vector via PMTiles)
  2. Country polygons fill layer (data-driven `fill-color`: shaded if ISO ∈ visited, transparent otherwise)
  3. Country polygons line layer (subtle borders)
  4. Place markers (cities/venues, GeoJSON points)
- Fit bounds to visited countries on load
- Wire click handler on country fill → popup with `postsByCountry[ISO]`
- Wire click handler on marker → popup with place details

### 7.5 Module structure (proposed; spec to finalise)

```
hugo-travel-map/
├── go.mod
├── LICENSE                          # MIT
├── README.md                        # Adopter-facing
├── config.yaml                      # Module defaults
├── assets/
│   ├── js/travel-map.js             # MapLibre setup, click handlers
│   ├── css/travel-map.css           # CSS vars for theming
│   └── data/countries.geojson       # Natural Earth Admin-0, simplified
├── layouts/
│   ├── partials/
│   │   ├── travel-map.html          # Main embed partial (about page)
│   │   ├── travel-map-data.html     # Emits the JSON blob
│   │   └── travel-map-popup.html    # Popup template
│   └── shortcodes/
│       └── travel-map.html          # Shortcode wrapper around the partial
└── exampleSite/
    ├── hugo.toml
    ├── data/
    │   ├── visited.yaml
    │   └── places.yaml
    └── content/
        ├── about/index.md
        └── posts/
            ├── two-weeks-at-tiger-muay-thai/index.md
            └── copenhagen-weekend/index.md
```

---

## 8. Configuration & Conventions (Final Decisions)

| Decision | Value | Rationale |
|----------|-------|-----------|
| Country code format | **ISO-3** (`THA`, `ESP`, `GBR`) | Matches Natural Earth GeoJSON. Single canonical form, no aliasing. |
| Coordinate order in YAML | **`[lat, lng]`** | Matches human convention ("7.88°N, 98.39°E"). Module converts to GeoJSON's internal `[lng, lat]` at emission. Documented loudly. |
| Bundled gazetteer scope | **Countries only** | Cities/venues are subjective and user-specific. Avoid arbitrary curation. |
| Default basemap source | **Protomaps free CDN, with build-time warning suggesting self-host once traffic justifies it** | Zero-config out of box; clear upgrade path. |
| Validation strictness | **`strict: true` by default** (config flag) | Failing on typos is right for personal sites; adopters can soften it. |
| License | **MIT** | Maximum permissiveness for an OSS Hugo module. |
| Repo / module name | **`hugo-travel-map`** | Clear, conventional Hugo module naming. |
| Module path | `github.com/rus/hugo-travel-map` | Standard Go-module path. |
| Map library | **MapLibre GL JS** (not Leaflet) | Per Protomaps' own current recommendation; better data-driven styling. |
| Tile format | **PMTiles** (vector) | Self-hostable, single file, range-request friendly. |

---

## 9. Detailed Requirements — v0.1 Scope

### 9.1 Functional

- Author can declare visited countries in `data/visited.yaml` as a flat ISO-3 list
- Author can optionally maintain `data/places.yaml` with personal city/venue definitions
- Author can tag any page with `locations: [...]` in front matter
- Each entry in `locations:` is **either** a string slug **or** an inline object with `slug`, `name`, `coords`, `parent` (and optionally `type`)
- Module resolves each location through tier chain (post inline → places.yaml → bundled gazetteer)
- Module fails the build on unresolved slugs when `strict: true`
- Module computes the visited-countries set as union of `visited.yaml` and post-derived countries
- Module emits a JSON data blob into pages that embed the map
- Module renders an interactive MapLibre map with:
  - Protomaps basemap (CDN by default)
  - Country fill layer with data-driven shading (visited vs not)
  - Country border line layer (subtle)
  - Place markers for cities/venues referenced by any post
  - Default view: fit-bounds to visited countries
- Clicking a country opens a popup listing posts related to that country (title + link + date)
- Clicking a marker opens a popup showing place name, parent chain, and posts mentioning it
- Map embeddable via partial: `{{ partial "travel-map" . }}`
- Map embeddable via shortcode: `{{< travel-map >}}`
- OSM and Protomaps attribution wired into MapLibre's attribution control

### 9.2 Non-functional

- Zero JS bundle bloat: only MapLibre GL JS + the module's own JS (~50KB minified)
- Mobile-friendly (responsive container, touch-friendly popups)
- No external runtime dependencies beyond Protomaps CDN (or user-configured tile URL)
- CSS variables for theming (visited colour, unvisited colour, marker colour, popup styles)
- Builds on Hugo extended v0.156.0 or later (matches current Hugo quickstart baseline)
- Works in any modern browser supporting WebGL

### 9.3 Configuration parameters (in `hugo.toml`)

To be finalised in spec, but at minimum:
- `params.travelMap.basemapUrl` — defaults to Protomaps CDN
- `params.travelMap.strict` — boolean, default `true`
- `params.travelMap.colors.visited` — CSS-compatible string
- `params.travelMap.colors.unvisited` — CSS-compatible string
- `params.travelMap.fitBoundsPadding` — pixels around visited bbox
- `params.travelMap.attribution` — extra attribution string (appended to OSM/Protomaps)

---

## 10. v0.2 Backlog (Captured, Not Spec'd)

These are out of scope for v0.1 but should be considered when designing v0.1's data structures and APIs so we don't paint ourselves into a corner.

- **Archive pages** at `/places/{country}/` and `/places/{country}/{city}/` with embedded scoped maps and post listings
- **Per-post mini-maps** embedded via shortcode (`{{< travel-map scope="post" >}}`)
- **Multi-visit tracking** — derive `first_visited` / `last_visited` from post dates; show on venue/city cards
- **Deep-linkable filtered URLs** (e.g. `/about/?country=THA` opens the popup for Thailand on load)
- **City-level click handlers** (currently country-only)
- **Transit/route lines** between places (perhaps a `via` field on locations) — TBD whether desirable
- **Optional D3-based "lite" rendering mode** for users who don't want WebGL/MapLibre
- **Internationalisation** of country names and popup labels

---

## 11. Open Questions for the Spec Author

These weren't resolved in the brainstorm and may benefit from the spec author making a call:

1. **Where exactly does the JSON data blob go in the rendered HTML?** Options: a `<script type="application/json">` block, a `data-*` attribute on the host div, or a separate JSON file fetched at runtime. Inline blob is simplest and avoids an extra HTTP round-trip for typical sites; recommended unless there's a strong reason otherwise.

2. **How should the module ship MapLibre GL JS?** Bundle via Hugo Pipes (asset processing) so it's served from the user's own domain, or expect adopters to include it via CDN tag in their template? Bundling is more robust; CDN is lighter but adds a third-party dependency. Recommend bundling.

3. **GeoJSON country polygons — bundled or fetched?** Natural Earth Admin-0 simplified is ~100KB. Bundling means it's part of the module artifact; fetching means a network request. Bundle.

4. **What's the partial's signature?** Does it take any arguments (e.g. height, theme override)? At minimum it needs the page context (`.`) for Hugo template scoping.

5. **Does `data/places.yaml` support nesting**, or is it flat? Flat (each entry has a `slug` and a `parent`) is simpler and matches the front-matter shape. Recommend flat.

6. **How to handle pages that should not appear on the map** despite having `locations:`? (e.g. a draft, or an essay that mentions a place but isn't "about" being there.) Recommend a `mapExclude: true` front-matter flag.

7. **Should the module generate `/places/...` taxonomy term pages in v0.1**, even if they're minimal? Or wait for v0.2 entirely? Lean towards waiting — v0.1 is "the about page map works"; v0.2 is "everywhere else."

---

## 12. Out of Scope (Explicit)

To prevent scope creep:

- Geocoding (looking up coords from address strings)
- Photo galleries on popups
- Server-side rendering of the map (all interactive behaviour is client-side)
- Authentication, private/draft maps, or multi-user maps
- Mobile native apps
- Routing or trip-planning features
- Heatmaps, density visualisations, or analytics
- Anything requiring a backend

---

## 13. Success Criteria for v0.1

The module is ready to release when:

1. Author can run `hugo mod get github.com/rus/hugo-travel-map` on a fresh Hugo project, add `data/visited.yaml`, and see a working shaded world map on a configured page
2. Tagging a page with `locations:` in front matter causes markers and country shading to update on the next build
3. Mistyping a slug fails the build with a useful error message (under default `strict: true`)
4. Clicking a country opens a popup listing related posts with working links
5. The `exampleSite/` runs cleanly with `hugo serve` and demonstrates all v0.1 features
6. README documents installation, minimum config, data file schemas, partial/shortcode usage, and CSS theming variables
7. MIT licence file is in place
8. A v0.1.0 git tag exists, importable via `hugo mod get @v0.1.0`

---

## 14. Handover Instructions for the Spec Author

When producing the formal specification from this brainstorm:

1. **Treat decisions in §8 as final** — don't relitigate ISO-3 vs ISO-2, Leaflet vs MapLibre, etc.
2. **Resolve §11's open questions** by making explicit, justified calls — don't leave them open in the spec.
3. **Produce concrete schemas** (JSON Schema or similar) for:
   - `data/visited.yaml`
   - `data/places.yaml`
   - Post front matter `locations:` entries (string OR object)
   - The emitted JSON data blob
4. **Produce concrete pseudocode** for the Hugo build-time resolver and the JS runtime initialisation
5. **Specify the MapLibre layer config** in detail (source IDs, layer order, paint expressions for data-driven shading)
6. **Define the partial and shortcode signatures** including any arguments
7. **Sketch the README** the module ships with — what sections, what examples
8. **List every file in the module repo** with a one-line description
9. **Flag any v0.2 dependencies** — e.g. data-model decisions in v0.1 that constrain v0.2 features should be called out
10. **Keep it tight.** The spec should be sized for direct execution by Cursor or Claude Code — long enough to be unambiguous, short enough to be actionable. Aim for 600–1,000 lines of well-sectioned Markdown.

The spec is the input to building. Anything left ambiguous in the spec will become an ad-hoc decision during build, which is what we're trying to avoid.

---

*End of brainstorm document.*
