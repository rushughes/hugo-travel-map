---
title: Home
---

Welcome to the **hugo-travel-map** example site. This project exercises nearly every build-time resolver path and both embed styles (shortcode + layout partial).

Run locally from the **repository root**:

```bash
hugo server --source exampleSite
```

The example `go.mod` uses `replace … => ../` so you can develop the module alongside the demo without publishing a version.

## Scenario index

| Scenario | Page | What it proves |
|----------|------|----------------|
| Full map + dual shortcodes | [/about/](/about/) | Two `{{< travel-map >}}` embeds; explicit wrapper `id`; duplicate script `id` caveat documented on that page |
| Layout partial (not shortcode) | [/partial-demo/](/partial-demo/) | `partial "travel-map"` with `dict "ctx" . …` |
| Alias → country | [/posts/edge-country-name-aliases/](/posts/edge-country-name-aliases/) | Strings `denmark`, `japan`, `united-kingdom` resolve via `NAME_LONG` aliases |
| ISO-3 uppercase | Many posts e.g. [/posts/copenhagen-weekend/](/posts/copenhagen-weekend/) (`DNK`) | Three-letter uppercase gazetteer lookup |
| YAML `city` | [/posts/two-weeks-at-tiger-muay-thai/](/posts/two-weeks-at-tiger-muay-thai/) (`phuket`) | Resolver falls through to `data/places.yaml` |
| Nested YAML `venue` | Tiger post (`tiger-muay-thai` → `phuket`) | Parent is another place slug |
| Inline venue, parent = city slug | [/posts/copenhagen-weekend/](/posts/copenhagen-weekend/) (`noma` → `copenhagen`) | Inline object shape matches YAML schema |
| Inline venue, parent = ISO | [/posts/edge-inline-parent-iso/](/posts/edge-inline-parent-iso/) | `parent: THA` without city row |
| Country only (no marker) | [/posts/london-roundup/](/posts/london-roundup/) | Only `GBR`; no point feature |
| Two posts, one place slug | [/posts/london-roundup/](/posts/london-roundup/) + [/posts/london-again/](/posts/london-again/) | Same `london` marker unions `posts[]` |
| Same-page YAML override | [/posts/edge-yaml-override-same-page/](/posts/edge-yaml-override-same-page/) | Inline before string beats conflicting `places.yaml` |
| Cross-page inline registry | [/posts/aaa-edge-inline-registry/](/posts/aaa-edge-inline-registry/) then [/posts/zzz-edge-inline-consumer/](/posts/zzz-edge-inline-consumer/) | Sort by `File.Path`; string picks earlier inline over YAML |
| `mapExclude: true` | [/posts/why-i-quit-social-media/](/posts/why-i-quit-social-media/) | Validates `JPN` but omits from emitted map data |
| Visited-only countries | — | `ESP`, `PRT`, `USA` in `exampleSite/data/visited.yaml` with **no** post: shaded + “Visited” behaviour, no post list |
| `countriesDetail = "50m"` | All pages | `exampleSite/hugo.toml` mounts **`assets/data/countries.geojson`** from the **`hugo-travel-map`** import to **`static/countries-50m.geojson`** (no duplicate in Git; updates follow **`hugo mod get`**) |
| Extra attribution | All maps | `params.travelMap.attribution` string |

[About](/about/) · [Posts](/posts/) · [Partial demo](/partial-demo/)

Clone the repo and open **`README.md` at the repository root** for full integration documentation (install, schemas, troubleshooting).
