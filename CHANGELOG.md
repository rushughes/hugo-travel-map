# Changelog

## Unreleased

### Changed

- **`countriesDetail = "50m"` probe:** Availability is detected with **`readFile`** (`partialCached` partial **`travel-map/static-50m-available`**) instead of **`fileExists`**, so **`static/countries-50m.geojson`** supplied only via **`[[module.imports.mounts]]`** is recognised (Hugo’s **`fileExists`** does not see import mounts).

### Fixed

- **Location resolution:** String slugs now resolve **inline-registered places (from earlier pages or earlier `locations:` lines) before `data/places.yaml`**, matching [SPEC.md](SPEC.md) §5.4. Country name aliases still win before inline/places.

  **Migrating:** If you relied on `places.yaml` **overriding** an inline slug from another post or an earlier line, swap the conflicting definition or rename the slug so YAML remains authoritative.
