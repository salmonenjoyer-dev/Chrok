"""Build the Chrok predicted-traffic road geometry from OpenStreetMap.

Each road in ``data/traffic_roads_spec.json`` is drawn on its namesake: the
real OSM street its original label names (``osm_names``).  The original
hand-drawn polyline (``guide``) only decides which stretch of the namesake the
road covers; an optional ``span`` overrides it.  Roads with no namesake keep a
looser corridor routing around their sketch.

Usage (from ``osm-nasa-bridge/``)::

    uv run python -m osm_nasa_bridge.traffic_roads
    uv run python -m osm_nasa_bridge.traffic_roads --refresh

``--refresh`` downloads a fresh Overpass extract.  Without it the cached
``data/overpass_phnom_penh_roads.json`` is reused.

The script writes ``../pwa/traffic-roads.json`` and exits non-zero if any
road fails validation.
"""

from __future__ import annotations

import argparse
import heapq
import json
import math
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data"
SPEC_PATH = DATA_DIR / "traffic_roads_spec.json"
OVERPASS_PATH = DATA_DIR / "overpass_phnom_penh_roads.json"
OUTPUT_PATH = PROJECT_ROOT.parent / "pwa" / "traffic-roads.json"

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
USER_AGENT = "chrok-traffic-generator"
BBOX = (11.45, 104.78, 11.68, 105.02)  # south, west, north, east
HIGHWAYS = (
    "motorway|trunk|primary|secondary|tertiary|unclassified|residential|"
    "motorway_link|trunk_link|primary_link|secondary_link|tertiary_link"
)
HIGHWAY_VALUES = frozenset(HIGHWAYS.split("|"))
OVERPASS_QUERY = (
    f"[out:json][timeout:180];"
    f'way["highway"~"^({HIGHWAYS})$"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});'
    "out body;>;out skel qt;"
)

DENSIFY_GAP_M = 29.5
MAX_POINT_GAP_M = 30.0

# Routing.  Edge cost = length × class factor × name factor × (1 + (d / GUIDE_PENALTY_M)²),
# where d is the edge midpoint's distance to the hand sketch.  The sketch is
# only a loose corridor: edges farther than CORRIDOR_M from it are dropped, and
# the weak distance term merely breaks ties between parallel streets.
CORRIDOR_M = 500.0
GUIDE_PENALTY_M = 250.0
NAME_FACTOR = 0.4
CLASS_FACTOR = {
    "motorway": 1.0,
    "trunk": 1.0,
    "primary": 1.0,
    "secondary": 1.0,
    "tertiary": 1.3,
    "unclassified": 2.5,
    "residential": 4.0,
    "service": 4.0,
}
ARTERIAL_CLASSES = frozenset({"motorway", "trunk", "primary", "secondary", "tertiary"})
# Streets an earlier road already uses cost this much more, so two roads do
# not collapse onto one street when a parallel one exists.
REUSE_FACTOR = 2.0
NAME_KEYS = ("name", "name:en", "name:km", "ref", "alt_name", "alt_name:en", "alt_name:km", "old_name")
ANCHOR_NAMED_M = 700.0
ANCHOR_ARTERIAL_M = 400.0
CLUSTER_SHORTLIST = 8  # split-point candidates compared by the routes they produce
CLUSTER_SLACK_M = 60.0
GRID_CELL_DEG = 0.005  # ~550 m, used to index OSM edges spatially

# Output checks.  A spec entry may override one, but only with a matching
# "<key>_why" explanation, and at most MAX_OVERRIDDEN_ROADS roads may do so.
TURN_COUNT_DEG = 60.0
TURN_END_EXCLUDE_M = 60.0
MAX_TURNS_PER_KM = 2.0
SIMPLIFY_M = 8.0  # Douglas-Peucker tolerance before turns are measured
MIN_NAMED_PCT = 0.70
MAX_STRAIGHT_RATIO = 1.3
MAX_TURN_DEG = 100.0
OVERLAP_DISTANCE_M = 10.0
OVERLAP_MAX_M = 150.0
OVERLAP_END_EXEMPT_M = 150.0  # shared metres this close to a road end are a junction
MAX_OVERRIDDEN_ROADS = 4
# Namesake roads.  Edge cost = length x (1 on a name-matched way, else
# NAMESAKE_UNNAMED_FACTOR x class factor), so a road stays on its street and
# only leaves it to bridge a gap.
NAMESAKE_UNNAMED_FACTOR = 8.0
NAMESAKE_LINK_FACTOR = 3.0
NAMESAKE_BRIDGE_M = 60.0  # the closest node pair of two name-matched pieces this near is joined directly
NAMESAKE_GAP_M = 150.0  # name-matched pieces closer than this are one street
NAMESAKE_BOX_M = 1500.0  # routing is confined to the anchors' bounding box plus this margin
MIN_NAMESAKE_PCT = 0.85
MIN_LENGTH_PCT = 0.6  # of the sketch length (or of the namesake's extent when that is shorter)
OVERRIDABLE = {
    "corridor_m": CORRIDOR_M,
    "max_turns_per_km": MAX_TURNS_PER_KM,
    "min_named_pct": MIN_NAMED_PCT,
    "max_straight_ratio": MAX_STRAIGHT_RATIO,
    "max_turn": MAX_TURN_DEG,
}

EARTH_RADIUS_M = 6_371_000.0
LAT_M = 110_540.0
LNG_M_PER_DEG = 111_320.0


# ---------------------------------------------------------------------------
# Geography helpers
# ---------------------------------------------------------------------------


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Distance in metres between two ``[lng, lat]`` points."""
    lng1, lat1 = a
    lng2, lat2 = b
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(h)))


def bearing(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Initial compass bearing in radians, clockwise from north."""
    lng1, lat1 = a
    lng2, lat2 = b
    return math.atan2(
        math.radians(lng2 - lng1) * math.cos(math.radians((lat1 + lat2) / 2)),
        math.radians(lat2 - lat1),
    )


def turn_degrees(previous: float, current: float) -> float:
    """Smallest absolute angle between two bearings, in degrees."""
    delta = abs((current - previous + math.pi) % (2 * math.pi) - math.pi)
    return math.degrees(delta)


def densify(points: list[tuple[float, float]], spacing: float = DENSIFY_GAP_M) -> list[tuple[float, float]]:
    """Insert intermediate points so no consecutive gap exceeds ``spacing``."""
    if len(points) < 2:
        return points[:]
    out = [points[0]]
    for start, end in zip(points, points[1:]):
        length = haversine(start, end)
        steps = max(1, math.ceil(length / spacing))
        for i in range(1, steps + 1):
            if i == steps:
                out.append(end)
            else:
                t = i / steps
                out.append((start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t))
    return out


def dedupe(points: list[tuple[float, float]], minimum: float = 0.5) -> list[tuple[float, float]]:
    """Drop consecutive points closer than ``minimum`` metres, keeping the ends."""
    if len(points) < 2:
        return points[:]
    out = [points[0]]
    for point in points[1:-1]:
        if haversine(out[-1], point) >= minimum:
            out.append(point)
    out.append(points[-1])
    return out


def path_length(points: list[tuple[float, float]]) -> float:
    return sum(haversine(a, b) for a, b in zip(points, points[1:]))


def rounded(point: tuple[float, float], digits: int = 6) -> tuple[float, float]:
    return (round(point[0], digits), round(point[1], digits))


def point_segment_distance(point: tuple[float, float], a: tuple[float, float], b: tuple[float, float]) -> float:
    """Planar distance in metres from ``point`` to segment ``a``–``b``.

    A local equirectangular projection is accurate to a few centimetres over
    the few hundred metres this generator ever measures.
    """
    kx = math.cos(math.radians(point[1])) * LNG_M_PER_DEG
    ax, ay = (a[0] - point[0]) * kx, (a[1] - point[1]) * LAT_M
    bx, by = (b[0] - point[0]) * kx, (b[1] - point[1]) * LAT_M
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(ax, ay)
    t = max(0.0, min(1.0, -(ax * dx + ay * dy) / (dx * dx + dy * dy)))
    return math.hypot(ax + t * dx, ay + t * dy)


def guide_distance(point: tuple[float, float], guide: list[tuple[float, float]]) -> float:
    """Distance from ``point`` to the guide polyline in metres."""
    return min(
        point_segment_distance(point, a, b)
        for a, b in zip(guide, guide[1:])
    )


# ---------------------------------------------------------------------------
# Overpass
# ---------------------------------------------------------------------------


def fetch_overpass() -> dict:
    """Download the road extract, handling the usual Overpass throttling."""
    request = urllib.request.Request(
        OVERPASS_URL,
        data=urllib.parse.urlencode({"data": OVERPASS_QUERY}).encode("utf-8"),
        headers={"User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=240) as response:
            body = response.read()
    except urllib.error.HTTPError as exc:
        if exc.code == 429:
            raise SystemExit(
                "Overpass rate-limited this request (HTTP 429). Wait a few minutes, then rerun "
                "with --refresh, or omit --refresh to reuse the cached extract."
            ) from exc
        if exc.code in (502, 503, 504):
            raise SystemExit(
                f"Overpass is unavailable right now (HTTP {exc.code}). Retry shortly with --refresh, "
                "or omit --refresh to reuse the cached extract."
            ) from exc
        raise SystemExit(f"Overpass request failed (HTTP {exc.code}): {exc.reason}") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise SystemExit(f"Could not reach Overpass: {exc}. Check the network and retry with --refresh.") from exc
    try:
        return json.loads(body)
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Overpass returned non-JSON content: {exc}") from exc


def load_overpass(refresh: bool) -> dict:
    if OVERPASS_PATH.exists() and not refresh:
        print(f"Reusing cached Overpass extract: {OVERPASS_PATH.relative_to(PROJECT_ROOT.parent)}")
        try:
            return json.loads(OVERPASS_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise SystemExit(
                f"Cached Overpass extract is corrupt ({exc}). Rerun with --refresh."
            ) from exc
    print("Downloading a fresh Overpass extract …")
    payload = fetch_overpass()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OVERPASS_PATH.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Saved {OVERPASS_PATH.relative_to(PROJECT_ROOT.parent)}")
    return payload




# ---------------------------------------------------------------------------
# Graph
# ---------------------------------------------------------------------------


def normalise_name(value: str) -> str:
    """Compare names without case, zero-width spaces or doubled whitespace."""
    value = value.replace("​", "").replace("‌", "")
    return " ".join(value.split()).casefold()


def way_names(tags: dict) -> frozenset[str]:
    values: set[str] = set()
    for key in NAME_KEYS:
        value = tags.get(key)
        if value:
            for part in value.split(";"):
                if part.strip():
                    values.add(normalise_name(part))
    return frozenset(values)


def highway_class(tags: dict) -> str:
    """The highway class, with ``*_link`` counted as its parent class."""
    value = tags.get("highway", "")
    return value[: -len("_link")] if value.endswith("_link") else value


def load_graph(payload: dict) -> tuple[dict[int, tuple[float, float]], list[dict]]:
    nodes: dict[int, tuple[float, float]] = {}
    ways: list[dict] = []
    for element in payload.get("elements", []):
        if element.get("type") == "node":
            nodes[element["id"]] = (float(element["lon"]), float(element["lat"]))
        elif element.get("type") == "way":
            ways.append(element)
    if not nodes or not ways:
        raise SystemExit("Overpass extract contains no road nodes/ways.")
    print(f"Loaded {len(nodes):,} nodes and {len(ways):,} ways from the extract")
    return nodes, ways


class Network:
    """Every drivable OSM edge, indexed by the grid cell of its midpoint."""

    def __init__(self, payload: dict) -> None:
        self.nodes, ways = load_graph(payload)
        # (way id, node a, node b, mid lng, mid lat, length m)
        self.edges: list[tuple[int, int, int, float, float, float]] = []
        self.grid: dict[tuple[int, int], list[int]] = defaultdict(list)
        self.names: dict[int, frozenset[str]] = {}
        self.klass: dict[int, str] = {}
        self.label: dict[int, str] = {}
        self.is_link: dict[int, bool] = {}
        self.adj: dict[int, list[tuple[int, float, int]]] = defaultdict(list)
        for way in ways:
            tags = way.get("tags", {})
            if tags.get("highway") not in HIGHWAY_VALUES:
                continue
            way_id = way["id"]
            self.names[way_id] = way_names(tags)
            self.klass[way_id] = highway_class(tags)
            self.is_link[way_id] = tags.get("highway", "").endswith("_link")
            self.label[way_id] = tags.get("name:en") or tags.get("name") or tags.get("ref") or f"({self.klass[way_id]})"
            node_ids = [node_id for node_id in way.get("nodes", []) if node_id in self.nodes]
            for a, b in zip(node_ids, node_ids[1:]):
                pa, pb = self.nodes[a], self.nodes[b]
                length = haversine(pa, pb)
                if length <= 0:
                    continue
                mid_lng = (pa[0] + pb[0]) / 2
                mid_lat = (pa[1] + pb[1]) / 2
                self.edges.append((way_id, a, b, mid_lng, mid_lat, length))
                self.adj[a].append((b, length, way_id))
                self.adj[b].append((a, length, way_id))
                cell = (int(math.floor(mid_lng / GRID_CELL_DEG)), int(math.floor(mid_lat / GRID_CELL_DEG)))
                self.grid[cell].append(len(self.edges) - 1)
        print(f"Indexed {len(self.edges):,} drivable edges from {len(self.names):,} highway ways")

    def near(self, guide: list[tuple[float, float]], margin: float) -> set[int]:
        """Edge indices whose midpoint cell lies near the guide's bounding box."""
        lngs = [point[0] for point in guide]
        lats = [point[1] for point in guide]
        lat_margin = margin / LAT_M
        lng_margin = margin / (math.cos(math.radians(max(abs(min(lats)), abs(max(lats))))) * LNG_M_PER_DEG)
        x0 = int(math.floor((min(lngs) - lng_margin) / GRID_CELL_DEG))
        x1 = int(math.floor((max(lngs) + lng_margin) / GRID_CELL_DEG))
        y0 = int(math.floor((min(lats) - lat_margin) / GRID_CELL_DEG))
        y1 = int(math.floor((max(lats) + lat_margin) / GRID_CELL_DEG))
        found: set[int] = set()
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                found.update(self.grid.get((x, y), ()))
        return found


class Corridor:
    """One road's routing graph: every drivable edge within ``corridor_m`` of its sketch."""

    def __init__(
        self,
        spec: dict,
        network: Network,
        used_edges: set[frozenset[int]],
    ) -> None:
        self.spec = spec
        self.guide = [tuple(point) for point in spec["guide"]]
        self.corridor_m = threshold(spec, "corridor_m")
        self.wanted = frozenset(normalise_name(name) for name in spec["osm_names"])
        # node -> neighbour -> (cost, length, way id); the cheapest parallel edge wins.
        self.adjacency: dict[int, dict[int, tuple[float, float, int]]] = defaultdict(dict)
        self.named_nodes: set[int] = set()
        self.arterial_nodes: set[int] = set()
        for index in network.near(self.guide, self.corridor_m):
            way_id, a, b, mid_lng, mid_lat, length = network.edges[index]
            distance = guide_distance((mid_lng, mid_lat), self.guide)
            if distance > self.corridor_m:
                continue
            named = bool(network.names[way_id] & self.wanted)
            klass = network.klass[way_id]
            cost = length * CLASS_FACTOR.get(klass, 4.0) * (1 + (distance / GUIDE_PENALTY_M) ** 2)
            if named:
                cost *= NAME_FACTOR
                # Slip roads share the name but are never a sensible road end.
                if not network.is_link[way_id]:
                    self.named_nodes.update((a, b))
            if klass in ARTERIAL_CLASSES:
                self.arterial_nodes.update((a, b))
            if frozenset((a, b)) in used_edges:
                cost *= REUSE_FACTOR
            for here, there in ((a, b), (b, a)):
                current = self.adjacency[here].get(there)
                # Prefer the named parallel edge (dual carriageways share nodes rarely, but
                # overlapping ways do) and then the cheaper one.
                if current is None or cost < current[0]:
                    self.adjacency[here][there] = (cost, length, way_id)
        self.component = self._components()

    def _components(self) -> dict[int, int]:
        label: dict[int, int] = {}
        index = -1
        for node in self.adjacency:
            if node in label:
                continue
            index += 1
            label[node] = index
            stack = [node]
            while stack:
                current = stack.pop()
                for neighbour in self.adjacency[current]:
                    if neighbour not in label:
                        label[neighbour] = index
                        stack.append(neighbour)
        return label

    def is_named(self, way_id: int, network: Network) -> bool:
        return bool(network.names[way_id] & self.wanted)

    def anchor_candidates(
        self,
        point: tuple[float, float],
        nodes: dict[int, tuple[float, float]],
    ) -> list[tuple[int, float, int, str]]:
        """Snap candidates for a sketch endpoint as (rule rank, distance, node, rule).

        Rank 0: nodes on a name-matched way within ANCHOR_NAMED_M.  Rank 1:
        the nearest name-matched node anywhere in the corridor (the sketch
        sometimes overshoots the real street's end, or ends in the river).
        Rank 2: arterial-class nodes within ANCHOR_ARTERIAL_M.  Rank 3: any
        corridor node.
        """
        out: list[tuple[int, float, int, str]] = []
        for rank, (rule, pool, limit) in enumerate((
            ("named", self.named_nodes, ANCHOR_NAMED_M),
            ("named-far", self.named_nodes, math.inf),
            ("arterial", self.arterial_nodes, ANCHOR_ARTERIAL_M),
            ("corridor", set(self.adjacency), math.inf),
        )):
            for node in pool:
                distance = haversine(point, nodes[node])
                if distance <= limit:
                    out.append((rank, distance, node, rule))
        out.sort()
        return out


def dijkstra(
    adjacency: dict[int, dict[int, tuple[float, float, int]]],
    start: int,
    end: int,
) -> list[int] | None:
    """Least-cost node path (cost, not length, is minimised)."""
    if start == end:
        return [start]
    distances: dict[int, float] = {start: 0.0}
    previous: dict[int, int] = {}
    queue: list[tuple[float, int]] = [(0.0, start)]
    while queue:
        cost, node = heapq.heappop(queue)
        if cost != distances.get(node):
            continue
        if node == end:
            break
        for neighbour, (edge_cost, _length, _way_id) in adjacency.get(node, {}).items():
            candidate = cost + edge_cost
            if candidate < distances.get(neighbour, math.inf):
                distances[neighbour] = candidate
                previous[neighbour] = node
                heapq.heappush(queue, (candidate, neighbour))
    if end not in distances:
        return None
    path: list[int] = [end]
    while path[-1] != start:
        path.append(previous[path[-1]])
    path.reverse()
    return path


class Namesake:
    """The OSM ways that carry one street's name, and routing along them.

    ``anchors`` snap two points (the sketch's endpoints, or the spec's
    ``span``) onto the nearest name-matched node of the namesake component
    that lies closest to those points; ``route`` then finds the cheapest path
    on the whole network where name-matched ways cost a fraction of anything
    else.
    """

    def __init__(self, spec: dict, network: Network) -> None:
        self.network = network
        self.wanted = frozenset(normalise_name(name) for name in spec["osm_names"])
        self.named_ways = {way_id for way_id, names in network.names.items() if names & self.wanted}
        graph: dict[int, set[int]] = defaultdict(set)
        for way_id, a, b, _lng, _lat, _length in network.edges:
            if way_id in self.named_ways and not network.is_link[way_id]:
                graph[a].add(b)
                graph[b].add(a)
        self.component: dict[int, int] = {}
        for node in graph:
            if node in self.component:
                continue
            index = len(set(self.component.values()))
            self.component[node] = index
            stack = [node]
            while stack:
                current = stack.pop()
                for neighbour in graph[current]:
                    if neighbour not in self.component:
                        self.component[neighbour] = index
                        stack.append(neighbour)

        self.bridges: dict[int, list[tuple[int, float]]] = defaultdict(list)
        self._join_near_pieces()
        self._bridge_gaps()

    def _join_near_pieces(self) -> None:
        """Join name-matched pieces that stop a few metres apart (a crossing with no shared node)."""
        nodes = self.network.nodes
        cell = NAMESAKE_BRIDGE_M / LAT_M
        grid: dict[tuple[int, int], list[int]] = defaultdict(list)
        for node in self.component:
            lng, lat = nodes[node]
            grid[(int(lng // cell), int(lat // cell))].append(node)
        closest: dict[tuple[int, int], tuple[float, int, int]] = {}
        for (cx, cy), members in grid.items():
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for other in grid.get((cx + dx, cy + dy), ()):
                        for node in members:
                            ca, cb = self.component[node], self.component[other]
                            if ca >= cb:
                                continue
                            distance = haversine(nodes[node], nodes[other])
                            if distance <= NAMESAKE_BRIDGE_M and distance < closest.get((ca, cb), (math.inf,))[0]:
                                closest[(ca, cb)] = (distance, node, other)
        for distance, a, b in closest.values():
            self.bridges[a].append((b, distance))
            self.bridges[b].append((a, distance))

    def _bridge_gaps(self) -> None:
        """Merge components separated by a gap of at most NAMESAKE_GAP_M.

        A street is often split into several OSM ways by a junction where the
        crossing street's way is unnamed or named differently; those pieces
        are still one street.
        """
        cell = NAMESAKE_GAP_M / LAT_M
        grid: dict[tuple[int, int], list[int]] = defaultdict(list)
        for node in self.component:
            lng, lat = self.network.nodes[node]
            grid[(int(lng // cell), int(lat // cell))].append(node)
        parent = {component: component for component in set(self.component.values())}

        def find(item: int) -> int:
            while parent[item] != item:
                parent[item] = parent[parent[item]]
                item = parent[item]
            return item

        for (cx, cy), members in grid.items():
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for other in grid.get((cx + dx, cy + dy), ()):
                        for node in members:
                            if self.component[node] != self.component[other] and haversine(
                                self.network.nodes[node], self.network.nodes[other]
                            ) <= NAMESAKE_GAP_M:
                                parent[find(self.component[node])] = find(self.component[other])
        self.component = {node: find(component) for node, component in self.component.items()}

    def is_named(self, way_id: int) -> bool:
        return way_id == -1 or way_id in self.named_ways

    def pick_component(self, points: list[tuple[float, float]]) -> int | None:
        """The namesake component that lies closest to every given point."""
        nodes = self.network.nodes
        best: dict[int, list[float]] = {}
        for node, component in self.component.items():
            row = best.setdefault(component, [math.inf] * len(points))
            for index, point in enumerate(points):
                distance = haversine(point, nodes[node])
                if distance < row[index]:
                    row[index] = distance
        if not best:
            return None
        return min(best, key=lambda component: sum(best[component]))

    def snap(self, point: tuple[float, float], component: int) -> tuple[int, float]:
        nodes = self.network.nodes
        return min(
            ((node, haversine(point, nodes[node])) for node, c in self.component.items() if c == component),
            key=lambda item: (item[1], item[0]),
        )

    def extent(self, component: int) -> float:
        """Diagonal of the component's bounding box in metres (a floor on its length)."""
        points = [self.network.nodes[node] for node, c in self.component.items() if c == component]
        lngs = [point[0] for point in points]
        lats = [point[1] for point in points]
        return haversine((min(lngs), min(lats)), (max(lngs), max(lats)))

    def route(self, start: int, end: int) -> list[int] | None:
        network = self.network
        nodes = network.nodes
        a, b = nodes[start], nodes[end]
        lat_margin = NAMESAKE_BOX_M / LAT_M
        lng_margin = NAMESAKE_BOX_M / (math.cos(math.radians(a[1])) * LNG_M_PER_DEG)
        west, east = min(a[0], b[0]) - lng_margin, max(a[0], b[0]) + lng_margin
        south, north = min(a[1], b[1]) - lat_margin, max(a[1], b[1]) + lat_margin
        distances: dict[int, float] = {start: 0.0}
        previous: dict[int, int] = {}
        queue: list[tuple[float, int]] = [(0.0, start)]
        while queue:
            cost, node = heapq.heappop(queue)
            if cost != distances.get(node):
                continue
            if node == end:
                break
            for neighbour, length, way_id in (*network.adj.get(node, ()), *((n, d, -1) for n, d in self.bridges.get(node, ()))):
                lng, lat = nodes[neighbour]
                if not (west <= lng <= east and south <= lat <= north):
                    continue
                if way_id == -1:
                    factor = 1.0
                elif way_id in self.named_ways:
                    factor = NAMESAKE_LINK_FACTOR if network.is_link[way_id] else 1.0
                else:
                    factor = NAMESAKE_UNNAMED_FACTOR * CLASS_FACTOR.get(network.klass[way_id], 4.0)
                candidate = cost + length * factor
                if candidate < distances.get(neighbour, math.inf):
                    distances[neighbour] = candidate
                    previous[neighbour] = node
                    heapq.heappush(queue, (candidate, neighbour))
        if end not in distances:
            return None
        path = [end]
        while path[-1] != start:
            path.append(previous[path[-1]])
        path.reverse()
        return path


class PathView:
    """Just enough of ``Corridor`` for ``measure``: the edges of one finished path."""

    def __init__(self, path: list[int], namesake: Namesake) -> None:
        network = namesake.network
        self.adjacency: dict[int, dict[int, tuple[float, float, int]]] = defaultdict(dict)
        self._namesake = namesake
        for a, b in zip(path, path[1:]):
            options = [(length, way_id) for neighbour, length, way_id in network.adj[a] if neighbour == b]
            options += [(length, -1) for neighbour, length in namesake.bridges.get(a, ()) if neighbour == b]
            length, way_id = min(options, key=lambda item: (item[1] not in namesake.named_ways and item[1] != -1, item[0]))
            self.adjacency[a][b] = (length, length, way_id)

    def is_named(self, way_id: int, network: Network) -> bool:
        return self._namesake.is_named(way_id)


def span_points(spec: dict) -> tuple[tuple[float, float], tuple[float, float]]:
    """The two points a namesake road's stretch is cut at: the spec's ``span``, else the sketch ends."""
    source = spec.get("span") or [spec["guide"][0], spec["guide"][-1]]
    return tuple(source[0]), tuple(source[-1])


# ---------------------------------------------------------------------------
# Spec
# ---------------------------------------------------------------------------


def load_spec() -> list[dict]:
    if not SPEC_PATH.exists():
        raise SystemExit(f"Missing spec: {SPEC_PATH}")
    try:
        specs = json.loads(SPEC_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Spec is not valid JSON ({exc}): {SPEC_PATH}") from exc
    if not isinstance(specs, list) or not specs:
        raise SystemExit("Spec must be a non-empty list of roads.")
    ids = [spec.get("id") for spec in specs]
    if len(ids) != len(set(ids)):
        raise SystemExit("Spec contains duplicate road ids.")
    required = ("id", "n", "e", "dr", "s", "osm_names", "guide")
    overridden: list[str] = []
    for spec in specs:
        road_id = spec.get("id", "?")
        missing = [field for field in required if field not in spec]
        if missing:
            raise SystemExit(f"{road_id}: spec entry is missing {missing}")
        guide = spec["guide"]
        if not isinstance(guide, list) or len(guide) < 2:
            raise SystemExit(f"{road_id}: guide must be a polyline with at least two points")
        for point in guide:
            if not isinstance(point, list) or len(point) != 2:
                raise SystemExit(f"{road_id}: every guide point must be [lng, lat]")
        if rounded(tuple(guide[0])) == rounded(tuple(guide[-1])):
            raise SystemExit(f"{road_id}: guide start and end are the same point")
        if not spec["osm_names"]:
            raise SystemExit(f"{road_id}: osm_names must not be empty")
        for key in OVERRIDABLE:
            if key in spec and not spec.get(f"{key}_why"):
                raise SystemExit(f"{road_id}: {key} needs a {key}_why reason")
        if any(key in spec for key in OVERRIDABLE):
            overridden.append(road_id)
    if len(overridden) > MAX_OVERRIDDEN_ROADS:
        raise SystemExit(
            f"{len(overridden)} roads carry threshold overrides ({', '.join(overridden)}); "
            f"at most {MAX_OVERRIDDEN_ROADS} are allowed. Fix the names or anchors instead."
        )
    return specs


def threshold(spec: dict, key: str) -> float:
    """Spec override when it carries a written reason, otherwise the default."""
    if key in spec:
        return float(spec[key])
    if key == "min_named_pct" and spec.get("namesake"):
        return MIN_NAMESAKE_PCT
    return float(OVERRIDABLE[key])


def split_clusters(specs: list[dict]) -> list[tuple[tuple[float, float], list[tuple[str, str]]]]:
    """Group the halves of split roads.

    Roads with the same ``split_group`` that repeat one sketch endpoint
    coordinate are halves of one street and must meet on one OSM node.  A road
    that merely starts at the same hand-drawn point without sharing the group
    snaps on its own.
    """
    groups: dict[tuple[str, tuple[float, float]], list[tuple[str, str]]] = defaultdict(list)
    for spec in specs:
        group = spec.get("split_group")
        if not group:
            continue
        groups[(group, rounded(tuple(spec["guide"][0])))].append((spec["id"], "start"))
        groups[(group, rounded(tuple(spec["guide"][-1])))].append((spec["id"], "end"))
    return [
        (coordinate, members)
        for (_group, coordinate), members in groups.items()
        if len({road_id for road_id, _ in members}) > 1
    ]


# ---------------------------------------------------------------------------
# Measurement
# ---------------------------------------------------------------------------


def to_metres(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    lat0 = sum(point[1] for point in points) / len(points)
    kx = math.cos(math.radians(lat0)) * LNG_M_PER_DEG
    return [(point[0] * kx, point[1] * LAT_M) for point in points]


def simplify(points: list[tuple[float, float]], tolerance: float = SIMPLIFY_M) -> list[tuple[float, float]]:
    """Douglas-Peucker in local metres, so turns are measured on the street's shape, not its vertex noise."""
    if len(points) < 3:
        return points[:]
    xy = to_metres(points)
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        ax, ay = xy[first]
        bx, by = xy[last]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy)
        worst, worst_index = 0.0, -1
        for index in range(first + 1, last):
            px, py = xy[index]
            if norm == 0:
                distance = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (norm * norm)))
                distance = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if distance > worst:
                worst, worst_index = distance, index
        if worst > tolerance:
            keep[worst_index] = True
            stack.append((first, worst_index))
            stack.append((worst_index, last))
    return [point for point, kept in zip(points, keep) if kept]


def turns(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """(distance along the simplified line, heading change in degrees) per interior vertex."""
    shape = simplify(points)
    out: list[tuple[float, float]] = []
    walked = 0.0
    for a, b, c in zip(shape, shape[1:], shape[2:]):
        walked += haversine(a, b)
        out.append((walked, turn_degrees(bearing(a, b), bearing(b, c))))
    return out


def measure(path: list[int], corridor: Corridor, network: Network) -> dict:
    nodes = network.nodes
    raw = [nodes[node] for node in path]
    coordinates = dedupe([rounded(point) for point in densify(raw)])
    length = path_length(coordinates)
    named_length = 0.0
    names_on_path: list[str] = []
    edge_keys: list[frozenset[int]] = []
    for a, b in zip(path, path[1:]):
        _cost, edge_length, way_id = corridor.adjacency[a][b]
        if corridor.is_named(way_id, network):
            named_length += edge_length
        label = network.label.get(way_id, "(gap)")
        if not names_on_path or names_on_path[-1] != label:
            names_on_path.append(label)
        edge_keys.append(frozenset((a, b)))
    straight = haversine(raw[0], raw[-1])
    turn_list = turns(raw)
    counted = [
        (walked, angle) for walked, angle in turn_list
        if angle > TURN_COUNT_DEG and TURN_END_EXCLUDE_M <= walked <= length - TURN_END_EXCLUDE_M
    ]
    return {
        "coordinates": coordinates,
        "points": len(coordinates),
        "length": length,
        "straight": straight,
        "straight_ratio": length / straight if straight else math.inf,
        "named_pct": named_length / length if length else 0.0,
        "turns": len(counted),
        "turns_per_km": len(counted) / (length / 1000) if length else math.inf,
        "max_turn": max((angle for _walked, angle in turn_list), default=0.0),
        "turn_list": turn_list,
        "counted_turns": counted,
        "max_gap": max((haversine(a, b) for a, b in zip(coordinates, coordinates[1:])), default=0.0),
        "names": names_on_path,
        "edge_keys": edge_keys,
        "repeated_node": len(set(path)) != len(path),
    }


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------


def resolve_anchors(
    specs: list[dict],
    corridors: dict[str, Corridor],
    nodes: dict[int, tuple[float, float]],
    errors: list[str],
) -> dict[tuple[str, str], tuple[int, str]]:
    """Pick the start/end node of every road; split halves share one node."""
    anchors: dict[tuple[str, str], tuple[int, str]] = {}
    shortlists: list[tuple[list[tuple[str, str]], list[int], str]] = []
    for coordinate, members in split_clusters(specs):
        roads = [corridors[road_id] for road_id, _ in members if road_id in corridors]
        if len(roads) != len(members):
            continue
        common = set.intersection(*(set(road.adjacency) for road in roads))
        on_all = set.intersection(*(road.named_nodes for road in roads))
        on_any = set.union(*(road.named_nodes for road in roads))
        arterial = set.intersection(*(road.arterial_nodes for road in roads))
        chosen: tuple[int, str] | None = None
        for rule, pool, limit in (
            ("named", common & on_all, ANCHOR_NAMED_M),
            ("named", common & on_any, ANCHOR_NAMED_M),
            ("arterial", common & arterial, ANCHOR_ARTERIAL_M),
            ("corridor", common, math.inf),
        ):
            ranked = sorted((haversine(coordinate, nodes[node]), node) for node in pool)
            if ranked and ranked[0][0] <= limit:
                chosen = (ranked[0][1], rule)
                shortlists.append((members, [
                    node for distance, node in ranked[:CLUSTER_SHORTLIST]
                    if distance <= ranked[0][0] + CLUSTER_SLACK_M
                ], rule))
                break
        if chosen is None:
            errors.append(f"split point {list(coordinate)} has no node common to {[m[0] for m in members]}")
            continue
        for member in members:
            anchors[member] = chosen

    for spec in specs:
        road_id = spec["id"]
        corridor = corridors.get(road_id)
        if corridor is None:
            continue
        free = [position for position in ("start", "end") if (road_id, position) not in anchors]
        if not free:
            continue
        candidates = {}
        for position in free:
            point = corridor.guide[0] if position == "start" else corridor.guide[-1]
            candidates[position] = corridor.anchor_candidates(point, nodes)
        # The two ends must lie in one connected piece of the corridor: per
        # piece take each end's best candidate (best rule, then nearest) and
        # keep the piece with the best pair.
        fixed = {
            position: anchors[(road_id, position)][0]
            for position in ("start", "end") if position not in free
        }
        allowed = {corridor.component.get(node) for node in fixed.values()}
        best: dict[int, dict[str, tuple[int, float, int, str]]] = defaultdict(dict)
        for position in free:
            for candidate in candidates[position]:
                component = corridor.component[candidate[2]]
                if allowed and component not in allowed:
                    continue
                if position not in best[component]:
                    best[component][position] = candidate
        options = [
            (
                max(item[0] for item in found.values()),
                sum(item[1] for item in found.values()),
                component,
            )
            for component, found in best.items() if len(found) == len(free)
        ]
        if not options:
            errors.append(f"{road_id}: no anchor pair is connected inside the corridor")
            continue
        *_score, component = min(options)
        for position in free:
            _rank, _distance, node, rule = best[component][position]
            anchors[(road_id, position)] = (node, rule)

    # A split point snapped to the nearest node can sit a few metres past a
    # junction, so one half hooks back to reach it.  Among the shortlisted
    # nodes, keep the one whose halves route without a turn over MAX_TURN_DEG,
    # then the shortest combined route.
    for members, shortlist, rule in shortlists:
        if len(shortlist) < 2:
            continue
        scored = []
        for candidate in shortlist:
            score = 0.0
            for road_id, position in members:
                corridor = corridors[road_id]
                other = anchors[(road_id, "end" if position == "start" else "start")][0]
                path = dijkstra(corridor.adjacency, *((candidate, other) if position == "start" else (other, candidate)))
                if path is None or len(path) < 2:
                    score = math.inf
                    break
                raw = [nodes[node] for node in path]
                score += path_length(raw)
                if max((angle for _walked, angle in turns(raw)), default=0.0) > MAX_TURN_DEG:
                    score += 10_000.0
            scored.append((score, shortlist.index(candidate), candidate))
        _score, _rank, node = min(scored)
        for member in members:
            anchors[member] = (node, rule)
    return anchors


def generate(network: Network, specs: list[dict]) -> tuple[list[dict], dict[str, dict]]:
    errors: list[str] = []
    classic = [spec for spec in specs if not spec.get("namesake")]
    corridors = {spec["id"]: Corridor(spec, network, set()) for spec in classic}
    anchors = resolve_anchors(classic, corridors, network.nodes, errors)
    namesakes: dict[str, Namesake] = {}
    namesake_nodes: dict[tuple[str, str], tuple[int, float]] = {}
    namesake_components: dict[str, int] = {}
    for spec in specs:
        if not spec.get("namesake"):
            continue
        road_id = spec["id"]
        namesake = namesakes[road_id] = Namesake(spec, network)
        # Halves of one split street pick the component from all their points together,
        # so a shared sketch point snaps to one node.
        mates = [
            other for other in specs
            if other.get("namesake") and (other["id"] == road_id or (
                spec.get("split_group") and other.get("split_group") == spec["split_group"]
            ))
        ]
        points = [point for other in mates for point in span_points(other)]
        component = namesake.pick_component(points)
        if component is None:
            errors.append(f"{road_id}: no OSM way matches {spec['osm_names']}")
            continue
        namesake_components[road_id] = component
        for position, point in zip(("start", "end"), span_points(spec)):
            namesake_nodes[(road_id, position)] = namesake.snap(point, component)
    if errors:
        for message in errors:
            print(f"ERROR: {message}", file=sys.stderr)
        raise SystemExit(f"{len(errors)} anchor problem(s); nothing written.")

    results: list[dict] = []
    diagnostics: dict[str, dict] = {}
    used_edges: set[frozenset[int]] = set()
    for spec in specs:
        road_id = spec["id"]
        if spec.get("namesake"):
            if road_id not in namesake_components:
                continue
            namesake = namesakes[road_id]
            (start, start_snap), (end, end_snap) = namesake_nodes[(road_id, "start")], namesake_nodes[(road_id, "end")]
            path = namesake.route(start, end) if start != end else None
            if path is None or len(path) < 2:
                errors.append(f"{road_id}: no path between its namesake anchors")
                continue
            info = measure(path, PathView(path, namesake), network)
            info["anchors"] = ("namesake", "namesake")
            info["snap"] = (start_snap, end_snap)
            guide = [tuple(point) for point in spec["guide"]]
            info["sketch_length"] = path_length(guide)
            info["namesake_extent"] = namesake.extent(namesake_components[road_id])
        else:
            corridor = Corridor(spec, network, used_edges)
            start, start_rule = anchors[(road_id, "start")]
            end, end_rule = anchors[(road_id, "end")]
            path = dijkstra(corridor.adjacency, start, end)
            if path is None or len(path) < 2:
                errors.append(f"{road_id}: no corridor path between its anchors")
                continue
            info = measure(path, corridor, network)
            info["anchors"] = (start_rule, end_rule)
            info["snap"] = (
                haversine(corridor.guide[0], network.nodes[start]),
                haversine(corridor.guide[-1], network.nodes[end]),
            )
        info["anchor_nodes"] = (start, end)
        used_edges.update(info["edge_keys"])
        results.append(
            {
                "id": road_id,
                "n": spec["n"],
                "e": spec["e"],
                "dr": spec["dr"],
                "s": spec["s"],
                "p": [[point[0], point[1]] for point in info["coordinates"]],
            }
        )
        diagnostics[road_id] = info

    if errors:
        for message in errors:
            print(f"ERROR: {message}", file=sys.stderr)
        raise SystemExit(f"{len(errors)} road(s) could not be generated; nothing written.")
    return results, diagnostics


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------


def validate(
    results: list[dict],
    diagnostics: dict[str, dict],
    specs: list[dict],
) -> list[str]:
    errors: list[str] = []
    by_id = {road["id"]: road for road in results}

    # 1. Split halves meet on the identical vertex.
    for coordinate, members in split_clusters(specs):
        ends = {
            (road_id, position): tuple(by_id[road_id]["p"][0 if position == "start" else -1])
            for road_id, position in members
        }
        if len(set(ends.values())) != 1:
            errors.append(f"split point {list(coordinate)}: halves end on different vertices {ends}")

    for spec in specs:
        road_id = spec["id"]
        info = diagnostics[road_id]

        def why(key: str) -> str:
            return f" ({spec[key + '_why']})" if spec.get(key + "_why") else ""

        limit = threshold(spec, "max_turns_per_km")
        if info["turns_per_km"] > limit + 1e-9:
            errors.append(
                f"{road_id}: {info['turns']} turns > {TURN_COUNT_DEG:.0f}° in {info['length']:.0f} m "
                f"= {info['turns_per_km']:.2f}/km (limit {limit:g}/km){why('max_turns_per_km')}"
            )
        limit = threshold(spec, "min_named_pct")
        if info["named_pct"] < limit - 1e-9:
            errors.append(
                f"{road_id}: only {info['named_pct']:.0%} of the length is on ways named "
                f"{spec['osm_names']} (minimum {limit:.0%}){why('min_named_pct')}"
            )
        limit = threshold(spec, "max_straight_ratio")
        if info["straight_ratio"] > limit + 1e-9:
            errors.append(
                f"{road_id}: {info['length']:.0f} m is {info['straight_ratio']:.2f}× the "
                f"{info['straight']:.0f} m straight line between its anchors (limit {limit:.2f}×)"
                f"{why('max_straight_ratio')}"
            )
        if spec.get("namesake"):
            wanted = MIN_LENGTH_PCT * min(info["sketch_length"], info["namesake_extent"])
            if info["length"] < wanted:
                errors.append(
                    f"{road_id}: {info['length']:.0f} m is under {MIN_LENGTH_PCT:.0%} of the sketch length "
                    f"{info['sketch_length']:.0f} m (namesake extent {info['namesake_extent']:.0f} m); "
                    "set a `span` on the namesake"
                )
        limit = threshold(spec, "max_turn")
        if info["max_turn"] > limit + 1e-6:
            errors.append(f"{road_id}: a {info['max_turn']:.0f}° turn exceeds {limit:.0f}°{why('max_turn')}")
        if info["max_gap"] > MAX_POINT_GAP_M + 0.05:
            errors.append(f"{road_id}: consecutive points are {info['max_gap']:.1f} m apart (limit {MAX_POINT_GAP_M:.0f} m)")
        if info["repeated_node"] or len(set(info["edge_keys"])) != len(info["edge_keys"]):
            errors.append(f"{road_id}: the path visits a node or street segment twice (A→B→A)")
        points = [tuple(point) for point in by_id[road_id]["p"]]
        for index in range(1, len(points) - 1):
            a, b, c = points[index - 1], points[index], points[index + 1]
            if haversine(a, c) < 2.0 and haversine(a, b) > 5.0:
                errors.append(f"{road_id}: immediate out-and-back at point {index}")
                break

    errors.extend(validate_overlap(results))
    return errors


def sample_path(points: list[tuple[float, float]], spacing: float = 10.0) -> list[tuple[float, float]]:
    samples: list[tuple[float, float]] = []
    for start, end in zip(points, points[1:]):
        length = haversine(start, end)
        steps = max(1, math.ceil(length / spacing))
        for i in range(steps):
            t = i / steps
            samples.append((start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t))
    samples.append(points[-1])
    return samples


def overlap_metres(results: list[dict]) -> dict[tuple[str, str], float]:
    """Metres two different roads run within OVERLAP_DISTANCE_M of each other.

    Samples within OVERLAP_END_EXEMPT_M of either road's ends are a junction
    (a road starting where another passes) and are not counted.
    """
    cell = 0.0002  # ~22 m
    sampled = {road["id"]: sample_path([tuple(point) for point in road["p"]]) for road in results}
    ends = {road["id"]: (tuple(road["p"][0]), tuple(road["p"][-1])) for road in results}
    grid: dict[tuple[int, int], list[tuple[str, tuple[float, float]]]] = defaultdict(list)
    for road_id, points in sampled.items():
        for point in points:
            grid[(int(point[0] // cell), int(point[1] // cell))].append((road_id, point))
    shared: dict[tuple[str, str], float] = defaultdict(float)
    order = {road["id"]: index for index, road in enumerate(results)}
    for road_id, points in sampled.items():
        for point in points:
            if any(haversine(point, end) <= OVERLAP_END_EXEMPT_M for end in ends[road_id]):
                continue
            cx, cy = int(point[0] // cell), int(point[1] // cell)
            near: set[str] = set()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for other_id, other in grid.get((cx + dx, cy + dy), ()):
                        if other_id == road_id or other_id in near:
                            continue
                        if order[other_id] < order[road_id]:
                            continue  # each pair is counted from its earlier road
                        if haversine(point, other) <= OVERLAP_DISTANCE_M and not any(
                            haversine(point, end) <= OVERLAP_END_EXEMPT_M for end in ends[other_id]
                        ):
                            near.add(other_id)
            for other_id in near:
                shared[(road_id, other_id)] += 10.0
    return shared


def validate_overlap(results: list[dict]) -> list[str]:
    return [
        f"{first} and {second} share about {metres:.0f} m within {OVERLAP_DISTANCE_M:.0f} m "
        f"(limit {OVERLAP_MAX_M:.0f} m, junction stretches exempt)"
        for (first, second), metres in sorted(overlap_metres(results).items())
        if metres > OVERLAP_MAX_M
    ]


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------


def print_summary(results: list[dict], diagnostics: dict[str, dict], specs: list[dict], debug: bool) -> None:
    overridden = [spec["id"] for spec in specs if any(key in spec for key in OVERRIDABLE)]
    print()
    print(
        f"{'id':<12} {'length':>7} {'straight':>8} {'ratio':>5} {'named':>6} "
        f"{'turns':>5} {'/km':>5} {'maxturn':>7}  anchors"
    )
    print("-" * 80)
    for road in results:
        info = diagnostics[road["id"]]
        print(
            f"{road['id']:<12} {info['length']:>6.0f}m {info['straight']:>7.0f}m "
            f"{info['straight_ratio']:>5.2f} {info['named_pct']:>6.0%} {info['turns']:>5} "
            f"{info['turns_per_km']:>5.2f} {info['max_turn']:>6.0f}°  "
            f"sk {info.get('sketch_length', 0):>5.0f}m "
            f"{info['anchors'][0]}/{info['anchors'][1]} snap {info['snap'][0]:.0f}/{info['snap'][1]:.0f} m"
        )
        if debug:
            print(f"{'':<12} via {' → '.join(info['names'])}")
            sharp = [f"{angle:.0f}°@{walked:.0f}m" for walked, angle in info["turn_list"] if angle > TURN_COUNT_DEG]
            if sharp:
                print(f"{'':<12} turns {' '.join(sharp)}")
    print(
        f"\n{len(results)} roads, {sum(info['points'] for info in diagnostics.values()):,} points; "
        f"{len(overridden)} road(s) carry documented overrides: {', '.join(overridden) or 'none'}"
    )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Generate Chrok traffic road geometry from OpenStreetMap.")
    parser.add_argument("--refresh", action="store_true", help="download a fresh Overpass extract")
    parser.add_argument("--debug", action="store_true", help="list the OSM streets each road follows")
    parser.add_argument(
        "--force", action="store_true", help="write the output even when validation fails (for inspection only)"
    )
    args = parser.parse_args(argv)

    specs = load_spec()
    network = Network(load_overpass(args.refresh))
    results, diagnostics = generate(network, specs)
    print_summary(results, diagnostics, specs, args.debug)
    errors = validate(results, diagnostics, specs)
    for message in errors:
        print(f"ERROR: {message}", file=sys.stderr)
    if errors and not args.force:
        raise SystemExit(f"Validation failed for {len(errors)} item(s); nothing written.")
    OUTPUT_PATH.write_text(json.dumps(results, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUTPUT_PATH.relative_to(PROJECT_ROOT.parent)}" + (" (FAILED validation, --force)" if errors else ""))


if __name__ == "__main__":
    main()
