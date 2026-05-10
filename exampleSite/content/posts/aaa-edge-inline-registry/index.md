---
title: "AAA edge: registers shared marker inline"
date: 2020-01-01
locations:
  - slug: edge-shared-marker
    name: "Registry pin (Chiang Mai area)"
    type: venue
    coords: [18.7883, 98.9853]
    parent: THA
---

This content path sorts **before** `zzz-edge-inline-consumer` (lexicographic `File.Path`). It registers `edge-shared-marker` in the global inline registry so a later page can reference the slug as a plain string and still pick up these coordinates instead of the stub row in `data/places.yaml`.
