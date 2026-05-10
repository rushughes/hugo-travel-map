# Changelog

## Unreleased

### Fixed

- **Location resolution:** String slugs now resolve **inline-registered places (from earlier pages or earlier `locations:` lines) before `data/places.yaml`**, matching [SPEC.md](SPEC.md) §5.4. Country name aliases still win before inline/places.

  **Migrating:** If you relied on `places.yaml` **overriding** an inline slug from another post or an earlier line, swap the conflicting definition or rename the slug so YAML remains authoritative.
