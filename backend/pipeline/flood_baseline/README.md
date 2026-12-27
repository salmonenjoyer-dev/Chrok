# Chrok flood model

It answers two questions.

1. Is the rain bad enough today?
2. Which streets flood more easily? (`train_streets.py`)

## Where it runs

- `GET /flood/level`: today's level. Code in `app/services/flood_level.py`, past rain in `models/flood_rain_days.csv`.
- `GET /flood/risk-streets`: the top 10% of streets, as map lines. File: `models/flood_risk_streets.geojson`.

## Checking it against real days

The server saves each day's highest level in the `flood_days` table. The `flood_day_reports` view puts
that day's rider reports next to it (demo reports left out). A day with no reports is not a dry day.

```sql
SELECT day, level, count(*) FILTER (WHERE kind IN ('water', 'blocked')) AS wet_reports
FROM flood_day_reports GROUP BY day, level ORDER BY day;
```

## Train it again

Add reports to `data/flood_reports.geojson`. Then:

```bash
pip install numpy pandas scipy scikit-learn geopandas rasterio shapely
python train_streets.py OPEN_DATA_REPO CHROK_REPO --test
```

It writes `output/street_risk.geojson`. Keep only the streets with `risk = "high"`, and use them to
replace `models/flood_risk_streets.geojson` and `frontend/public/map-data/flood-risk.geojson`.

## How good is it?

| Test | Score | Coin flip |
|---|---|---|
| Hidden flood place against all streets | 0.84 | 0.50 |
| Hidden flood place against equally busy streets | 0.73 | 0.50 |
| Same test with 12 sets of made-up busy places | 0.59 (highest 0.64) | 0.50 |
| Rain score: flood days against other days | 0.90 | 0.50 |

The made-up places are only a check. They are not in the model or the data.

Rain level on 11 flood days from the news: 10 were watch or warning, 1 was missed.
It says watch on about 35 days and warning on about 13 days each rainy season (May to November).

## Limits

- Only 32 places. The scores can move a lot when you add more.
- A street with no report is not a dry street. Never show it as safe.
- The score is a ranking. It is not a chance in percent.
- It does not predict depth. Only 16 places have a depth.
- The rain test used past weather records, not real forecasts. Live results may be worse.
- The rain is one number for the whole city.
- People report floods where people go. The model still leans to busy areas.
- City Hall said in 2020 that 9 of these places were mostly fixed. They are in the data as past flood places.

## Data

Roads and water: OpenStreetMap (ODbL). Ground: Copernicus DEM GLO-30. Land cover: ESA WorldCover (CC BY 4.0).
Lost lakes: Open Development Cambodia, JRC Global Surface Water. Rain: Open-Meteo (CC BY 4.0).
We tried FABDEM too. It scored the same, but it is not free for paid products, so this model does not use it.
Flood reports: Chrok survey, and the news links in `data/flood_reports.geojson`. No Thai sources.
