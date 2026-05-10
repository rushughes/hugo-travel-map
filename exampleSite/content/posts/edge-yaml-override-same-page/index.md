---
title: "Edge: same-page inline overrides places.yaml"
date: 2023-06-15
locations:
  - slug: edge-override-venue
    name: "Post-defined pin (Khao Yai area)"
    type: venue
    coords: [14.44, 101.37]
    parent: THA
  - edge-override-venue
---

`data/places.yaml` also defines `edge-override-venue` with different coordinates. Here the **inline object appears first**; the following **string** reuses the slug and resolves to that inline registration (inline wins over YAML). If the string appeared *above* the inline object, it would still resolve against YAML and earlier global inline only.
