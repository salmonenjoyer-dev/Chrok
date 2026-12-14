# osm-nasa-bridge

A FastAPI microservice that merges OpenStreetMap road network topology with NASA POWER meteorological telemetry for spatial weather and infrastructure analysis.

## Overview

`osm-nasa-bridge` acts as a lightweight spatial data bridge built for urban resilience and flood-cascade modeling (such as [Chrok](https://github.com/salmonenjoyer-dev)). Given a target coordinate and radius, it concurrently fetches local road graph segments from OpenStreetMap (via Overpass API) and historical or near-real-time meteorological variables (precipitation, surface temperature, humidity, wind speed) from the NASA POWER API, returning a unified JSON payload ready for downstream graph neural networks or geospatial dashboards.

## Features

- **Concurrent Ingestion:** Asynchronous API calls combining Overpass road network queries with NASA POWER point telemetry.
- **Spatial Enrichment:** Maps local rainfall and weather metrics directly onto bounding-box road segments.
- **Interactive API Docs:** Built-in Swagger UI (`/docs`) and ReDoc (`/redoc`) for rapid endpoint testing.
- **Fast Environment Setup:** Managed with `uv` for deterministic dependency resolution.

## Tech Stack

- **Framework:** FastAPI, Uvicorn
- **HTTP Client:** `httpx` (async)
- **Data Sources:** OpenStreetMap (Overpass API), NASA POWER API
- **Tooling:** Python 3.11+, `uv`

## Getting Started

### Prerequisites

- Python 3.11 or higher
- [`uv`](https://docs.astral.sh/uv/) installed

### Installation

1. Clone the repository:
   ```bash
   git clone [https://github.com/salmonenjoyer-dev/osm-nasa-bridge.git](https://github.com/salmonenjoyer-dev/osm-nasa-bridge.git)
   cd osm-nasa-bridge
   ```

## Predicted-traffic road geometry

This module generates the geometry for the Chrok PWA's predicted-traffic
arteries and writes `../pwa/traffic-roads.json`. Each road started as a
hand-drawn polyline (`TRAFFIC_ROADS` in `pwa/index.html` at commit `ec984c1`).
Those sketches are schematic: they sit between real streets, often 300-900 m
from the street they depict, and a few run into the river. Each road is
therefore drawn on its **namesake**: the real OSM street its original label
names (Norodom Blvd, Sisowath Quay, Monivong Blvd, Russian Federation Blvd,
Kampuchea Krom (St 128), Mao Tse Toung (St 245), Veng Sreng, National
Road 1, Street 289, Street 63 ...). The sketch only decides *which stretch*
of the namesake the road covers.

### Run

From this directory:

```bash
uv run python -m osm_nasa_bridge.traffic_roads
uv run python -m osm_nasa_bridge.traffic_roads --refresh
uv run python -m osm_nasa_bridge.traffic_roads --debug
```

The generator downloads highway ways in the Phnom Penh bounding box
(11.45,104.78 to 11.68,105.02) with Overpass when the cache is missing or
`--refresh` is passed, and saves the raw response at
`data/overpass_phnom_penh_roads.json`. Other runs reuse that file. Requests
identify themselves as `chrok-traffic-generator`; HTTP 429 and 502/503/504
exit with a clear message instead of writing partial output.

### Spec

`data/traffic_roads_spec.json` is the editable source of truth. Each entry is:

- `id`, `n`, `e`, `dr`, `s` - the PWA road id, original label, elevation,
  drainage and sensitivity, copied from the original `TRAFFIC_ROADS` entry.
- `namesake` - `true` when the road has a real namesake street in OSM.
- `osm_names` - the namesake's exact OSM `name`, `name:en`, `name:km`, `ref`
  or `old_name` values (English and Khmer; numbered streets such as
  "Street 289" and "ផ្លូវ ២៨៩"). A street that changes name along its length
  lists every name (St 217 is Charles de Gaulle Blvd, then Samdech Monireth
  Blvd, then Chamkar Doung Road). Matching ignores case, repeated spaces and
  zero-width spaces.
- `span` / `span_why` - optional. Two `[lng, lat]` points that replace the
  sketch's endpoints when choosing the stretch. Needed when the sketch is
  not a usable guide: it crosses the street at right angles (St 289), the
  namesake is shorter than the sketch (St 13, St 278), or it lies kilometres
  from the namesake (Veng Sreng, St 217). A `span_why` is required.
- `split_group` - optional. Roads in the same group that repeat one sketch
  (or `span`) endpoint are halves of one street: they are matched against the
  same namesake component and end and start on the identical OSM node
  (`monivongN`/`monivongC`/`monivongS`, `norodom`/`norodomS`,
  `russianW`/`russianE`, `maoTW`/`maoTE`, `kkromW`/`kkromE`,
  `st217`/`st217n`), together covering one continuous stretch in the original
  order.
- `guide` - the original hand-drawn polyline, `[lng, lat]`, unchanged.
- Overrides - `max_turns_per_km`, `min_named_pct`, `max_straight_ratio`,
  `max_turn`, each with a `<key>_why` reason. At most four roads may carry
  overrides; the generator refuses to run otherwise. None are used now.

Roads without a namesake (`namesake` absent) keep the older corridor routing
described below: `rupp` (RUPP frontage road), `trabekCanal` (Boeung Trabek
canal road), `st217link` (St 217 link) and `aeonAcc` (Aeon Mall access) are
not real street names. Their `osm_names` are the streets they follow today.

Do not hand-edit `pwa/traffic-roads.json`. To change a road, change its
`osm_names` or `span` (find the real tags in the cached Overpass snapshot) and
rerun.

### Routing: namesake roads

1. Every way whose names match `osm_names` is a namesake way; `*_link` slip
   roads are excluded as anchors. Namesake ways that touch form pieces, pieces
   within 150 m of each other (a crossing where the other street's way is
   unnamed, a dual carriageway) form one component, and the closest node pair
   of two pieces within 60 m is joined directly (a crossing with no shared
   node).
2. The component chosen is the one closest to the sketch's two endpoints (or
   the `span` points; for a split group, to all of the group's points).
   Several streets share one number, so this picks the right one.
3. Each endpoint snaps to the nearest namesake node of that component. This is
   the projection of the sketch onto the namesake. Halves of a split street
   repeat a point, so they snap to one node.
4. Dijkstra finds the cheapest path on the whole network within 1.5 km of the
   anchors: a name-matched way costs `length`, a slip road 3x, any other way
   `8 x length x class` (trunk/primary/secondary 1, tertiary 1.3,
   unclassified 2.5, residential/service 4). The road therefore stays on its
   street and leaves it only to cross a gap or a junction. Opposite
   carriageways are both namesake ways, so the route may use either.
5. The result is densified so consecutive vertices are at most 30 m apart and
   rounded to 6 decimal places.

When the namesake is at least as long as the sketch, the stretch keeps about
the sketch's length (at least 60%); when it is shorter, the whole street is
used. When both sketch endpoints project to the same place, or the sketch
points the wrong way along the street, a `span` fixes the stretch.

### Routing: roads without a namesake

Every drivable way in the cached snapshot within 500 m of the sketch is a
candidate. Edge cost is `length x class x name x (1 + (d / 250 m)^2)`, where
`d` is the edge midpoint's distance to the sketch and a way matching
`osm_names` costs 0.4x. Streets an earlier road already uses cost 2x more.
Ends snap, in order, to the nearest node on a name-matched way within 700 m of
the sketch endpoint; else the nearest name-matched node anywhere in the
corridor; else the nearest arterial node within 400 m; else the nearest
corridor node.

### Validation

The checks measure the output against the real street, not the sketch. Every
run checks all roads and exits non-zero, writing nothing, if any fails
(`--force` writes anyway, for inspection only):

- staircase: at most 2 turns over 60 degrees per km, measured on the line
  simplified with Douglas-Peucker at 8 m and ignoring the first and last 60 m;
- at least 85% of the length is on name-matched ways (70% for roads without a
  namesake);
- namesake roads are at least 60% as long as the sketch, or as the
  namesake's extent when that is shorter;
- length is at most 1.3x the straight line between the two anchors;
- no turn over 100 degrees anywhere on the simplified line;
- no A-B-A: no node or street segment is visited twice, and no immediate
  out-and-back between consecutive points;
- split halves end and start on the identical vertex;
- two different roads share at most 150 m within 10 m of each other; shared
  metres within 150 m of either road's ends count as a junction and are
  exempt;
- consecutive points are at most 30 m apart.

`--debug` prints, per road, the OSM streets it follows and every turn over
60 degrees with its distance along the road. The summary table prints length,
straight-line distance, ratio, named share, turns, turns per km, the largest
turn, the sketch length and how far each anchor is from the sketch endpoint.

To review the result visually, draw `pwa/traffic-roads.json` over OSM raster
tiles (MapLibre with `https://tile.openstreetmap.org/{z}/{x}/{y}.png`) and
check that every road sits on its namesake street.

### Output

`../pwa/traffic-roads.json` is compact JSON, same road ids and order as the
spec, with `{id, n, e, dr, s, p}` and `p` an array of `[lng, lat]` vertices.
The app fetches it at startup; no other format change is needed. Bump the
service-worker `VERSION` when the file changes so installed PWAs refresh their
cached shell copy.
