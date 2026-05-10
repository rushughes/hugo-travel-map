---
title: "ZZZ edge: consumes shared marker as string"
date: 2020-12-31
locations:
  - THA
  - edge-shared-marker
---

Uses only the **string** `edge-shared-marker` after `aaa-edge-inline-registry` has run. Resolution order is ISO / aliases / **inline** / `places.yaml`, so the inline definition wins over the YAML row (which uses coordinates `0,0` as a deliberate fault signal).
