---
title: "Edge: country name aliases"
date: 2023-07-01
locations:
  - denmark
  - japan
  - united-kingdom
---

Each `locations` string is resolved using the module’s **country alias table** built at build time from Natural Earth `NAME_LONG` with Hugo’s `urlize`: e.g. `denmark` → DNK, `japan` → JPN, `united-kingdom` → GBR. These are **country** hits, not slugs from `data/places.yaml`.
