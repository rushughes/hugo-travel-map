---
title: "Two weeks at Tiger Muay Thai"
date: 2025-03-12
locations:
  - thailand
  - phuket
  - tiger-muay-thai
---

Demonstrates **three resolver paths** on one page:

1. **`thailand`** — country **alias** (`NAME_LONG` → ISO-3), not `places.yaml`.
2. **`phuket`** — **`city`** row from `data/places.yaml` (`parent: THA`).
3. **`tiger-muay-thai`** — **nested `venue`** in YAML whose `parent` is the place slug `phuket`.

Training notes and map markers demo.
