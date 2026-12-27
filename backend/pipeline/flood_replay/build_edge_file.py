# /// script
# requires-python = ">=3.11"
# dependencies = ["geopandas", "numpy", "scipy"]
# ///
"""Puts the replayed water on the router's own streets, so a route can be planned around it.

    uv run backend/pipeline/flood_replay/build_edge_file.py replay_streets.gpkg

Writes backend/models/flood_replay_2023_07_03.bin: one byte per road edge of phnom_penh_graph.bin, all edges for
60 minutes, then all edges for 90 minutes, and so on to 360. The byte is the water in cm.
255 means the replay does not cover that street: not known, which is not the same as dry.
Run it again whenever phnom_penh_graph.bin changes.
"""

import struct
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
from scipy.spatial import cKDTree

MODELS = Path(__file__).resolve().parents[2] / "models"
MINUTES = range(60, 361, 30)
METRES = np.array([108_880.0, 111_132.0])  # one degree of lng and lat here, the same as in router.rs
NEAR_M, PARALLEL, STEP_M = 15, 0.8, 8
UNKNOWN = 255
EDGE = np.dtype([("u", "<u4"), ("v", "<u4"), ("floats", "<f4", 4), ("flags", "u1", 2), ("rest", "<u2", 3)])


def main():
    raw = (MODELS / "phnom_penh_graph.bin").read_bytes()
    node_count, edge_count = struct.unpack_from("<2I", raw, 8)
    nodes = np.frombuffer(raw, "<f4", 3 * node_count, 20).reshape(-1, 3).astype(float)
    edges = np.frombuffer(raw, EDGE, edge_count, 20 + 12 * node_count)
    xy = nodes[:, [1, 0]] * METRES

    streets = gpd.read_file(sys.argv[1]).to_crs(4326)
    depths = streets[[f"cm_{m}" for m in MINUTES]].to_numpy().clip(0, UNKNOWN - 1)
    points, headings, owner = [], [], []
    for i, line in enumerate(streets.geometry):
        corners = np.array(line.coords)[:, :2] * METRES
        for a, b in zip(corners[:-1], corners[1:]):
            length = np.hypot(*(b - a))
            if length < 0.01:
                continue
            count = int(np.ceil(length / STEP_M))
            points.append(a + (b - a) * ((np.arange(count) + 0.5) / count)[:, None])
            headings.append(np.tile((b - a) / length, (count, 1)))
            owner.append(np.full(count, i))
    points, headings, owner = np.vstack(points), np.vstack(headings), np.concatenate(owner)

    # An edge takes the water of the nearest replay street that runs the same way as it does.
    a, b = xy[edges["u"]], xy[edges["v"]]
    along = (b - a) / np.maximum(np.hypot(*(b - a).T), 0.01)[:, None]
    far, near = cKDTree(points).query((a + b) / 2, k=8, distance_upper_bound=NEAR_M)
    same_way = np.abs((headings[near.clip(max=len(points) - 1)] * along[:, None]).sum(2)) > PARALLEL
    good = np.isfinite(far) & same_way
    covered = np.where(good.any(1))[0]
    out = np.full((len(MINUTES), edge_count), UNKNOWN, "u1")
    out[:, covered] = depths[owner[near[covered, good[covered].argmax(1)]]].T
    (MODELS / "flood_replay_2023_07_03.bin").write_bytes(out.tobytes())
    print(f"{len(covered)} of {edge_count} edges are covered, {out.size // 1024} KB")


if __name__ == "__main__":
    main()
