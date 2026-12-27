"""Chrok flood model, part 1: which streets flood more easily.

    python train_streets.py OPEN_DATA_REPO CHROK_REPO [--test]

Needs: numpy pandas scipy scikit-learn geopandas rasterio shapely
OPEN_DATA_REPO  the Chrok-test-with-Open-data folder (roads, Copernicus ground, WorldCover, OSM water)
CHROK_REPO   this repo (lost lakes from Open Development Cambodia, places)
Labels: data/flood_reports.geojson. Add a street there, run this again, and the model learns it.
"""
import sqlite3
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject
from scipy import ndimage as nd
from scipy.signal import fftconvolve
from scipy.spatial import cKDTree
from shapely.ops import unary_union
from sklearn.ensemble import RandomForestClassifier

HERE = Path(__file__).resolve().parent
UTM = 32648
FEATURES = [
    "below_300m", "below_1000m", "below_2000m", "low_pct_1km", "log_drain", "log_lake", "log_lost",
    "lost_share_1500m", "water_share_1km", "built_300m", "built_1km", "road_density_500m", "road_rank",
    "poi_500m", "dist_centre",
]
RANK = {"motorway": 5, "trunk": 4, "primary": 4, "secondary": 3, "tertiary": 2}


def load(open_data, v2):
    roads = gpd.read_file(open_data / "data/features/phnom_penh_road_features.gpkg")
    ends = roads.geometry.apply(lambda g: tuple(sorted([g.coords[0], g.coords[-1]])) + (round(g.length, 1),))
    roads = roads[~ends.duplicated()].reset_index(drop=True)  # two-way roads are stored twice
    middle = roads.geometry.interpolate(0.5, normalized=True)
    roads["x"], roads["y"] = middle.x, middle.y
    reports = gpd.read_file(HERE / "data/flood_reports.geojson").to_crs(UTM)

    with rasterio.open(open_data / "data/processed/copernicus_elevation_phnom_penh.tif") as src:
        ground, tf, crs = src.read(1).astype("f8"), src.transform, src.crs
        ground[ground == src.nodata] = np.nan
    ground = np.where(np.isnan(ground), np.nanmedian(ground), ground)
    with rasterio.open(open_data / "data/processed/worldcover_v200_phnom_penh.tif") as src:
        built = np.zeros(ground.shape, "f4")
        reproject((src.read(1) == 50).astype("f4"), built, src_transform=src.transform, src_crs=src.crs,
                  dst_transform=tf, dst_crs=crs, resampling=Resampling.average)

    def burn(path, touch):
        shapes = [(g, 1) for g in gpd.read_file(path).to_crs(UTM).geometry if g is not None and not g.is_empty]
        return rasterize(shapes, out_shape=ground.shape, transform=tf, all_touched=touch).astype(bool)

    lake = burn(open_data / "data/raw/osm_waterbodies.gpkg", False)
    drain = burn(open_data / "data/raw/osm_waterways.gpkg", True)
    lost = burn(v2 / "frontend/public/map-data/lost-water.geojson", True)

    def disk(r):
        k = int(r / 30)
        yy, xx = np.ogrid[-k : k + 1, -k : k + 1]
        return (xx * xx + yy * yy <= k * k).astype("f4")

    mean = lambda a, r: fftconvolve(a.astype("f8"), disk(r) / disk(r).sum(), mode="same")
    away = lambda mask: np.log1p(nd.distance_transform_edt(~mask) * 30)

    def cell(x, y):
        c, r = (~tf) * (np.asarray(x, float), np.asarray(y, float))
        return np.floor(r).astype(int), np.floor(c).astype(int)

    r, c = cell(roads.x, roads.y)
    r, c = r.clip(0, ground.shape[0] - 1), c.clip(0, ground.shape[1] - 1)
    smooth = nd.gaussian_filter(ground, 1)
    coarse = nd.zoom(smooth, 1 / 3, order=1)
    higher = nd.generic_filter(coarse, lambda v: (v > v[v.size // 2]).mean(), size=23)
    higher = nd.zoom(higher, (ground.shape[0] / higher.shape[0], ground.shape[1] / higher.shape[1]), order=1)
    road_m = np.zeros(ground.shape)
    np.add.at(road_m, (r, c), roads.road_length_m.values)
    poi = pd.read_sql("select lat, lng from pois", sqlite3.connect(v2 / "backend/models/phnom_penh_pois.sqlite"))
    poi = gpd.GeoSeries(gpd.points_from_xy(poi.lng, poi.lat), crs=4326).to_crs(UTM)
    pr, pc = cell(poi.x, poi.y)
    ok = (pr >= 0) & (pc >= 0) & (pr < ground.shape[0]) & (pc < ground.shape[1])
    places = np.zeros(ground.shape)
    np.add.at(places, (pr[ok], pc[ok]), 1)

    grids = {
        "below_300m": mean(ground, 300) - smooth, "below_1000m": mean(ground, 1000) - smooth,
        "below_2000m": mean(ground, 2000) - smooth, "low_pct_1km": higher,
        "log_drain": away(drain), "log_lake": away(lake), "log_lost": away(lost),
        "lost_share_1500m": mean(lost, 1500), "water_share_1km": mean(lake | drain, 1000),
        "built_300m": mean(built, 300), "built_1km": mean(built, 1000), "road_density_500m": mean(road_m, 500),
        "poi_500m": np.log1p(np.maximum(mean(places, 500) * disk(500).sum(), 0)),
    }
    for name, grid in grids.items():
        roads[name] = grid[r, c]
    roads["road_rank"] = roads.road_class.str.replace("_link", "").map(RANK).fillna(1)
    centre = gpd.GeoSeries(gpd.points_from_xy([104.9282], [11.5564]), crs=4326).to_crs(UTM).iloc[0]
    roads["dist_centre"] = np.hypot(roads.x - centre.x, roads.y - centre.y)

    roads["site"] = -1
    for i, g in enumerate(reports.geometry):
        share = roads.geometry.intersection(g.buffer(12)).length / roads.length.clip(lower=1)
        free = roads.site == -1
        hit = (share > 0.5) & free
        roads.loc[hit if hit.any() else roads.index == share[free].idxmax(), "site"] = i
    dots = gpd.GeoSeries(gpd.points_from_xy(roads.x, roads.y), crs=UTM)
    x0, y0, x1, y1 = reports.total_bounds
    roads["in_area"] = (roads.built_300m > 0.5) & roads.x.between(x0 - 1500, x1 + 1500) & roads.y.between(y0 - 1500, y1 + 1500)
    # "Other" streets have no report. They are not known to be dry.
    roads["other"] = roads.in_area & (dots.distance(unary_union(list(reports.geometry))) > 300)
    return roads, reports


def fit(roads, wet, other, trees=300):
    """Each reported place counts the same, however long its street is."""
    ids = np.r_[wet, other]
    site = pd.Series(roads.site.values[wet])
    share = 1 / site.map(site.value_counts()).values
    weight = np.r_[share / share.sum(), np.full(len(other), 1 / len(other))] * len(ids) / 2
    label = np.r_[np.ones(len(wet)), np.zeros(len(other))]
    model = RandomForestClassifier(trees, min_samples_leaf=15, max_features=0.4, n_jobs=-1, random_state=0)
    return model.fit(roads[FEATURES].values[ids], label, sample_weight=weight)


def test(roads, reports, wet, other, hide_m=1000):
    """Hide each place and all within hide_m, train on the rest, then rank the hidden place. 0.5 is a coin flip."""
    xy, X = roads[["x", "y"]].values, roads[FEATURES].values
    rows = []
    for s in range(len(reports)):
        me = np.where(roads.site.values == s)[0]
        far = lambda ids: ids[cKDTree(xy[me]).query(xy[ids])[0] > hide_m]
        model = fit(roads, far(wet[roads.site.values[wet] != s]), far(other))
        mine, rest = model.predict_proba(X[me])[:, 1].mean(), model.predict_proba(X[other])[:, 1]
        busy = np.argsort(abs(roads.poi_500m.values[other] - roads.poi_500m.values[me].mean()))[:600]
        rows.append({"street": reports.street[s], "vs_all": (rest < mine).mean(), "vs_equally_busy": (rest[busy] < mine).mean()})
    return pd.DataFrame(rows)


def main():
    roads, reports = load(Path(sys.argv[1]), Path(sys.argv[2]))
    wet = np.where(roads.site >= 0)[0]
    other = np.random.default_rng(0).choice(np.where(roads.other)[0], 6000, replace=False)
    print(len(reports), "reported places,", len(roads), "road pieces")
    (HERE / "output").mkdir(exist_ok=True)
    if "--test" in sys.argv:
        scores = test(roads, reports, wet, other)
        scores.round(3).to_csv(HERE / "output/hidden_street_test.csv", index=False)
        print(scores[["vs_all", "vs_equally_busy"]].mean().round(2).to_dict())

    model = fit(roads, wet, other, trees=600)
    area = roads[roads.in_area | (roads.site >= 0)].copy()
    area["score"] = model.predict_proba(area[FEATURES].values)[:, 1]
    area["rank_pct"] = (area.score.rank(pct=True) * 100).round(1)
    area["risk"] = np.select([area.site >= 0, area.rank_pct >= 90, area.rank_pct >= 70], ["reported", "high", "medium"], "no_sign")
    area["report"] = area.site.map(reports.street).fillna("")
    area["depth_reported"] = area.site.map(reports.depth).fillna("")
    keep = ["road_segment_id", "road_name", "road_class", "risk", "rank_pct", "report", "depth_reported"]
    area[keep].to_csv(HERE / "output/street_risk.csv", index=False)
    drawn = area[area.risk != "no_sign"][keep + ["geometry"]].to_crs(4326)
    drawn.to_file(HERE / "output/street_risk.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)
    print(area.risk.value_counts().to_dict())
    print(pd.Series(model.feature_importances_, FEATURES).sort_values(ascending=False).round(3).to_dict())


if __name__ == "__main__":
    main()
