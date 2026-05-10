---
title: "Why I quit social media"
date: 2025-01-04
locations:
  - JPN
mapExclude: true
---

With `mapExclude: true`, the build still **validates** every `locations` entry, but this page contributes **nothing** to the emitted map JSON (no markers, no `postsByCountry` entries, no countries added from this page to the merged visited set driven by posts). **`data/visited.yaml`** can still list `JPN`; see the hub page for visited-only behaviour.
