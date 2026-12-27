"""Replay the Phnom Penh flood of 3 July 2023 with all the open data, then compare it with City Hall's list.

    python replay_flood_day.py OPEN_DATA_REPO CHROK_REPO

Needs: numpy pandas scipy scikit-learn geopandas rasterio shapely numba pillow
Uses the Chrok repo's own water simulation (simulate_flood.py) and street model (flood_baseline/train_streets.py).

KNOWN:   153 mm at the Boeung Trabek gauge on the evening of 3 July 2023. Districts named by City Hall.
ASSUMED: the rain fell in 2 hours, the same everywhere, and drains take 20 mm an hour. The start time is not known.
No flood report from that day is used to train. The Royal Palace road is hidden too, because it was photographed that day.
"""
import json
import sys
from itertools import combinations
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject
from sklearn.metrics import roc_auc_score

HERE = Path(__file__).resolve().parent
OPEN, CHROK = Path(sys.argv[1]), Path(sys.argv[2])
sys.path[:0] = [str(CHROK / "backend/pipeline"), str(CHROK / "backend/pipeline/flood_baseline")]
import simulate_flood as sf  # noqa: E402
import train_streets as ts  # noqa: E402

RAIN_MM, RAIN_HOURS, RUN_HOURS, WET_M = 153, 2, 6, 0.10
NAMED = ["Sen Sok", "Meanchey", "Chroy Changvar", "Tuol Kork", "Por Sen Chey"]
EXTRA = ["copernicus_slope_mean_deg", "distance_to_river_m", "distance_to_canal_m", "builtup_percentage",
         "water_percentage", "vegetation_percentage", "flow_accumulation_mean", "flow_accumulation_max"]
ROADS = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street"}


def build_city():
    with rasterio.open(OPEN / "data/phnom_penh/copernicus_glo30/phnom_penh_glo30_dsm.tif") as src:
        ground, tf = src.read(1).astype("f8"), src.transform
    with rasterio.open(OPEN / "data/processed/worldcover_v200_phnom_penh.tif") as src:
        cover, cover_tf, cover_crs = src.read(1), src.transform, src.crs

    def share(classes):
        out = np.zeros(ground.shape, "f4")
        reproject(np.isin(cover, classes).astype("f4"), out, src_transform=cover_tf, src_crs=cover_crs,
                  dst_transform=tf, dst_crs="EPSG:4326", resampling=Resampling.average)
        return out

    land = np.stack([share([50]), share([80, 90]), share([10, 20, 30, 40, 95]), share([60])])
    land[2][land.sum(0) <= 0.5] = 1.0  # outside the city border: treat as soil

    def burn(g, touch):
        return rasterize([(x, 1) for x in g if x is not None and not x.is_empty], out_shape=ground.shape, transform=tf, all_touched=touch, dtype="u1")

    lakes = gpd.read_file(OPEN / "data/raw/osm_waterbodies.gpkg").to_crs(4326)
    canals = gpd.read_file(OPEN / "data/raw/osm_waterways.gpkg").to_crs(4326)
    roads = gpd.read_file(OPEN / "data/raw/osm_roads.gpkg").to_crs(4326)
    river = lakes.water_type.astype(str).str.contains("river")
    sf.ROWS, sf.COLS, sf.GRID, sf.MAP_DATA = *ground.shape, tf, CHROK / "frontend/public/map-data"
    city = sf.City({
        "dem": ground, "cover": land, "water": burn(lakes.geometry, False), "river": burn(lakes[river].geometry, False),
        "canal": burn(canals[~canals.waterway_type.astype(str).str.contains("river")].geometry, True),
        "road": burn(roads[roads.road_class.str.replace("_link", "").isin(ROADS)].geometry, True),
    })
    return city, tf


def storm(city, mm, hours):
    """Water depth every 30 minutes, and the deepest. The ground is not fitted to any flood report."""
    grids = (city.ground, city.soak, city.open_drain, city.river, city.rough)
    return sf.shallow_water(*(np.ascontiguousarray(g) for g in grids), sf.SHAPE * mm / RAIN_HOURS, hours)


def judge(value):
    """0.5 is a coin flip. p: how often a random pick of 5 districts does as well."""
    name, k = list(value.index), len(NAMED)
    score = lambda picked: roc_auc_score([n in picked for n in name], value)
    ours = score(NAMED)
    luck = np.mean([score(c) >= ours - 1e-9 for c in combinations(name, k)])
    return {"score": round(float(ours), 2), "chance_by_luck": round(float(luck), 2), "right_in_top_5": len(set(value.nlargest(k).index) & set(NAMED))}


def alarm():
    """The live app's rain score for that day, ranked against 2020 and 2025 only."""
    rain = pd.read_csv(CHROK / "backend/models/flood_rain_days.csv", parse_dates=["date"]).set_index("date").open_meteo_mm
    three = rain.groupby(rain.index.year).transform(lambda x: x.rolling(3, min_periods=1).sum())
    past = rain.index.year != 2023
    score = {t: ((rain[past] < rain[t]).mean() + (three[past] < three[t] - 1e-9).mean()) / 2 for t in rain.index[~past]}
    score = pd.Series(score)
    day = score["2023-07-03"]
    return {"open_meteo_mm": float(rain["2023-07-03"]), "rain_score": round(float(day), 2), "level": "warning" if day >= 0.9 else "watch" if day >= 0.75 else "low",
            "watch_or_warning_days_that_season": int((score >= 0.75).sum()), "warning_days_that_season": int((score >= 0.9).sum())}


def main():
    city, tf = build_city()
    frames, peak = storm(city, RAIN_MM, RUN_HOURS)
    roads, reports = ts.load(OPEN, CHROK)
    table = pd.read_csv(OPEN / "data/features/phnom_penh_road_features.csv").drop_duplicates("road_segment_id").set_index("road_segment_id")
    for name in EXTRA:
        roads[name] = roads.road_segment_id.map(table[name]).astype(float)

    spots = [roads.geometry.interpolate(f, normalized=True).to_crs(4326) for f in (0.1, 0.3, 0.5, 0.7, 0.9)]
    cells = []
    for p in spots:
        c, r = (~tf) * (p.x.values, p.y.values)
        cells.append((r.astype(int).clip(0, sf.ROWS - 1), c.astype(int).clip(0, sf.COLS - 1)))
    on_street = lambda grid: np.mean([grid[at] for at in cells], axis=0)
    roads["sim_60mm_m"], roads["sim_105mm_m"] = (on_street(storm(city, mm, 4)[1]) for mm in (60, 105))
    roads["sim_day_m"] = on_street(peak)

    ts.FEATURES = ts.FEATURES + EXTRA + ["sim_60mm_m", "sim_105mm_m"]
    hidden = reports.index[reports.street.str.contains("Royal Palace")][0]
    wet = np.where((roads.site >= 0) & (roads.site != hidden))[0]
    other = np.random.default_rng(0).choice(np.where(roads.other)[0], 6000, replace=False)
    roads["model"] = ts.fit(roads, wet, other, trees=600).predict_proba(roads[ts.FEATURES].values)[:, 1]

    shapes = gpd.read_file(CHROK / "frontend/public/map-data/districts.geojson").to_crs(ts.UTM)
    dots = gpd.GeoDataFrame(geometry=gpd.points_from_xy(roads.x, roads.y), crs=ts.UTM)
    roads["district"] = gpd.sjoin(dots, shapes[["name", "geometry"]], how="left").groupby(level=0).name.first()
    s = roads[(roads.built_300m > 0.5) & roads.district.notna()].copy()
    s["both_rank"] = (s.sim_day_m.rank(pct=True) + s.model.rank(pct=True)).rank(pct=True)
    s["model_rank"], s["busy_rank"] = s.model.rank(pct=True), s.poi_500m.rank(pct=True)
    part = lambda hit: (hit * s.road_length_m).groupby(s.district).sum() / s.road_length_m.groupby(s.district).sum()
    d = pd.DataFrame({"water_simulation": part(s.sim_day_m >= WET_M), "street_model": part(s.model_rank >= 0.9),
                      "both": part(s.both_rank >= 0.9), "busy_places_only": part(s.busy_rank >= 0.9)})
    d["named_by_city_hall"] = d.index.isin(NAMED)
    palace = s[s.site == hidden]
    result = {
        "alarm": alarm(), "districts": {k: judge(d[k]) for k in d.columns[:-1]},
        "royal_palace_road": {"street_model_rank": round(float(palace.model_rank.mean()), 2), "simulated_depth_m": round(float(palace.sim_day_m.mean()), 2)},
        "share_of_streets_over_10cm_in_simulation": round(float((s.sim_day_m >= WET_M).mul(s.road_length_m).sum() / s.road_length_m.sum()), 2),
    }
    d.round(3).to_csv(HERE / "districts.csv")
    (HERE / "result.json").write_text(json.dumps(result, indent=1))
    keep = ["road_segment_id", "road_name", "road_class", "road_length_m", "district", *ts.FEATURES, "sim_day_m", "model", "model_rank", "both_rank"]
    s[keep].round(4).to_csv(HERE / "all_data_by_street.csv.gz", index=False)
    lines = s[["road_segment_id", "road_name", "district", "sim_day_m", "both_rank", "geometry"]].copy()
    for k, frame in enumerate(frames):
        lines[f"cm_{(k + 1) * 30}"] = (on_street(frame)[s.index] * 100).round().astype(int)
    lines.to_file(HERE / "replay_streets.gpkg")
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
