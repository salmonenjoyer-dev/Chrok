# /// script
# requires-python = ">=3.11"
# dependencies = ["geopandas", "numpy"]
# ///
"""Turns replay_streets.gpkg (made by replay_flood_day.py) into the file the map loads.

    uv run backend/pipeline/flood_replay/build_map_file.py replay_streets.gpkg

Writes frontend/public/map-data/flood-replay-2023-07-03.json:
    minutes  minutes since the rain started
    streets  [line, cm]: line is [lng, lat, lng, lat, ...] in 1e-5 degrees, the first point whole and the rest as steps.
             cm is the simulated water at each of the minutes. A street that stays dry has 0 in place of the list.
"""

import json
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np

OUT = Path(__file__).resolve().parents[3] / "frontend/public/map-data/flood-replay-2023-07-03.json"


def main():
    streets = gpd.read_file(sys.argv[1]).to_crs(32648)
    streets["geometry"] = streets.geometry.simplify(2)
    streets = streets.to_crs(4326)
    minutes = sorted(int(c[3:]) for c in streets.columns if c.startswith("cm_"))[1:]  # after 30 minutes no street has 10 cm yet, which would look like "dry"
    depths = streets[[f"cm_{m}" for m in minutes]].to_numpy()
    rows = []
    for line, cm in zip(streets.geometry, depths):
        points = np.round(np.array(line.coords)[:, :2] * 1e5).astype(int)
        steps = np.vstack([points[:1], np.diff(points, axis=0)])
        rows.append([steps.ravel().tolist(), cm.tolist() if cm.any() else 0])
    OUT.write_text(json.dumps({"minutes": minutes, "streets": rows}, separators=(",", ":")) + "\n")
    print(len(rows), "streets,", OUT.stat().st_size // 1024, "KB; share over 10 cm at each time:", (depths >= 10).mean(0).round(2))


if __name__ == "__main__":
    main()
