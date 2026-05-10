---
title: "About"
---

This page embeds **two** maps to show multiple `{{< travel-map >}}` calls on one layout. Each wrapper looks up the JSON blob in its own subtree (`host.querySelector`), so both maps work.

**Note:** Every embed still emits `<script type="application/json" id="travel-map-data">…</script>` with the same `id`, so the HTML is technically invalid if a validator flags duplicate IDs. This is a known limitation; use explicit `id=` on the outer `div` (`about-map-a`, `about-map-b`) if you need stable hooks for CSS or tests.

Compact map with stats:

{{< travel-map height="340px" showStats="true" id="about-map-a" >}}

Taller map without stats:

{{< travel-map height="400px" id="about-map-b" >}}
