---
title: "Partial embed demo"
layout: partial-demo
---

This page does **not** use the `{{< travel-map >}}` shortcode. The layout calls `{{ partial "travel-map" ... }}` with a dict that **must** include `ctx` set to the page context (here, `.`).
