import maplibregl from "./vendor/maplibre-gl.bundle.js";
import { Protocol } from "./vendor/pmtiles.bundle.js";
import layers from "./vendor/protomaps-themes-base.js";

const HOSTS = document.querySelectorAll("[data-travel-map]");
if (HOSTS.length) {
  maplibregl.addProtocol("pmtiles", new Protocol().tile);
  HOSTS.forEach(initMap);
}

function readColors(host, fallback) {
  const cs = getComputedStyle(host);
  const g = (k, d) => cs.getPropertyValue(k).trim() || d;
  return {
    visited: g("--travel-map-visited", fallback.visitedColor),
    unvisited: g("--travel-map-unvisited", fallback.unvisitedColor),
    border: g("--travel-map-border", fallback.borderColor),
    hover: g("--travel-map-hover", fallback.hoverColor),
    marker: g("--travel-map-marker", fallback.markerColor),
  };
}

function spriteForStyle(style) {
  const s = ["light", "dark", "white", "grayscale", "black"].includes(style) ? style : "light";
  return `https://protomaps.github.io/basemaps-assets/sprites/v4/${s}`;
}

function buildStyle(config, visitedList, colors) {
  const visitedLiteral = ["literal", visitedList];
  const basemapStyle = config.basemapStyle || "light";
  return {
    version: 8,
    glyphs: "https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf",
    sprite: spriteForStyle(basemapStyle),
    sources: {
      protomaps: {
        type: "vector",
        url: `pmtiles://${config.basemapUrl}`,
        attribution: "© OpenStreetMap, Protomaps",
      },
      countries: {
        type: "geojson",
        data: config.countriesGeojsonUrl,
        promoteId: "ISO_A3",
      },
    },
    layers: [
      ...layers("protomaps", basemapStyle),
      {
        id: "country-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": [
            "case",
            ["==", ["get", "ISO_A3"], "ATA"],
            "rgba(0,0,0,0)",
            ["boolean", ["feature-state", "hover"], false],
            colors.hover,
            ["in", ["get", "ISO_A3"], visitedLiteral],
            colors.visited,
            colors.unvisited,
          ],
          "fill-opacity": ["case", ["==", ["get", "ISO_A3"], "ATA"], 0, 0.85],
        },
      },
      {
        id: "country-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": colors.border,
          "line-width": 0.5,
        },
      },
    ],
  };
}

function addPolyToBounds(bounds, coords) {
  for (const ring of coords) {
    for (const pt of ring) bounds.extend(pt);
  }
}

function extendBoundsForGeometry(bounds, geom) {
  if (!geom) return;
  if (geom.type === "Polygon") addPolyToBounds(bounds, geom.coordinates);
  else if (geom.type === "MultiPolygon") {
    for (const poly of geom.coordinates) addPolyToBounds(bounds, poly);
  }
}

async function fitToVisited(map, visited, config) {
  const pad = config.fitBoundsPadding ?? 40;
  const visitedSet = new Set(visited);
  try {
    const res = await fetch(config.countriesGeojsonUrl);
    const gj = await res.json();
    const bounds = new maplibregl.LngLatBounds();
    let n = 0;
    for (const f of gj.features || []) {
      const iso = f.properties?.ISO_A3;
      if (!visitedSet.has(iso)) continue;
      extendBoundsForGeometry(bounds, f.geometry);
      n++;
    }
    if (!visited.length || n === 0) {
      map.fitBounds(
        [
          [-170, -55],
          [180, 75],
        ],
        { padding: pad, duration: 0 }
      );
    } else {
      map.fitBounds(bounds, { padding: pad, duration: 0 });
    }
  } catch {
    map.fitBounds(
      [
        [-170, -55],
        [180, 75],
      ],
      { padding: pad, duration: 0 }
    );
  }
}

function countryPopupHtml(name, posts) {
  const esc = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  let h = `<div class="travel-map-popup travel-map-popup--country">`;
  h += `<h3 class="travel-map-popup__title">${esc(name)}</h3>`;
  if (!posts || !posts.length) {
    h += `<span class="travel-map-popup__badge">Visited</span>`;
  }
  if (posts && posts.length) {
    h += `<ul class="travel-map-popup__posts">`;
    for (const post of posts) {
      h += `<li><a href="${esc(post.url)}">${esc(post.title)}</a> <time>${esc(post.date)}</time></li>`;
    }
    h += `</ul>`;
  }
  h += `</div>`;
  return h;
}

function placePopupHtml(f, countryNames) {
  const p = f.properties;
  const esc = (s) =>
      String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
  const cname = esc((countryNames && countryNames[p.country]) || p.country);
  const line = [p.parentName, cname].filter(Boolean).join(" · ");
  let h = `<div class="travel-map-popup travel-map-popup--place">`;
  h += `<h3 class="travel-map-popup__title">${esc(p.name)}</h3>`;
  if (line) h += `<p class="travel-map-popup__parent">${esc(line)}</p>`;
  const posts = p.posts || [];
  if (posts.length) {
    h += `<ul class="travel-map-popup__posts">`;
    for (const x of posts) {
      h += `<li><a href="${esc(x.url)}">${esc(x.title)}</a> <time>${esc(x.date)}</time></li>`;
    }
    h += `</ul>`;
  }
  h += `</div>`;
  return h;
}

function wireCountryClicks(map, data) {
  const { visited, postsByCountry, countryNames } = data;
  const visitedSet = new Set(visited);
  map.on("click", "country-fill", (e) => {
    const f = e.features?.[0];
    if (!f) return;
    const iso = f.properties?.ISO_A3;
    if (!visitedSet.has(iso)) return;
    const posts = postsByCountry[iso] || [];
    const name = countryNames?.[iso] || iso;
    const html = countryPopupHtml(name, posts);
    new maplibregl.Popup({ maxWidth: "320px" })
      .setLngLat(e.lngLat)
      .setHTML(html)
      .addTo(map);
  });
}

function wireCountryHover(map) {
  if (!window.matchMedia("(hover: hover)").matches) return;
  let lastId = null;
  map.on("mousemove", "country-fill", (e) => {
    const f = e.features?.[0];
    const id = f?.id;
    if (id === lastId) return;
    if (lastId != null) map.setFeatureState({ source: "countries", id: lastId }, { hover: false });
    lastId = id ?? null;
    if (lastId != null) map.setFeatureState({ source: "countries", id: lastId }, { hover: true });
  });
  map.on("mouseleave", "country-fill", () => {
    if (lastId != null) map.setFeatureState({ source: "countries", id: lastId }, { hover: false });
    lastId = null;
  });
}

function addPlaceMarkers(map, places, countryNames) {
  for (const f of places || []) {
    const p = f.properties;
    const [lng, lat] = f.geometry?.coordinates || [];
    if (lng == null || lat == null) continue;
    const el = document.createElement("div");
    el.className = "travel-map__marker";
    const popup = new maplibregl.Popup({ offset: 12, maxWidth: "320px" });
    const mk = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      popup.setLngLat([lng, lat]).setHTML(placePopupHtml(f, countryNames)).addTo(map);
    });
  }
}

function initMap(host) {
  const scriptEl = host.querySelector("script#travel-map-data");
  if (!scriptEl) return;
  let data;
  try {
    data = JSON.parse(scriptEl.textContent);
  } catch {
    return;
  }
  const { visited, places, postsByCountry, countryNames, config } = data;
  const fb = config || {};
  const colorsFromJson = {
    visitedColor: fb.visitedColor,
    unvisitedColor: fb.unvisitedColor,
    borderColor: fb.borderColor,
    markerColor: fb.markerColor,
    hoverColor: fb.hoverColor,
  };
  const colors = readColors(host, colorsFromJson);
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || "");
  const scrollMsg = isMac ? "Use ⌘ + scroll to zoom the map" : "Use Ctrl + scroll to zoom the map";
  const customAttribution = fb.attribution ? [fb.attribution] : [];

  const map = new maplibregl.Map({
    container: host,
    style: buildStyle(fb, visited, colors),
    attributionControl: { compact: true, customAttribution },
    cooperativeGestures: true,
    fadeDuration: 0,
    locale: {
      "TouchPanBlocker.Message": "Use two fingers to move the map",
      "ScrollZoomBlocker.Message": scrollMsg,
    },
  });

  map.on("focus", () => host.classList.add("travel-map--active"));
  map.on("blur", () => host.classList.remove("travel-map--active"));

  map.on("load", () => {
    fitToVisited(map, visited, fb).then(() => {});
    addPlaceMarkers(map, places, countryNames);
    wireCountryClicks(map, { visited, postsByCountry, countryNames });
    wireCountryHover(map);
  });
}
