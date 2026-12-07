import asyncio
from datetime import datetime, timedelta
import httpx
from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel

app = FastAPI(
    title="OSM + NASA POWER Integration Service",
    description="Connects OpenStreetMap location data with NASA satellite weather data.",
    version="1.0.0",
)


class LocationWeatherResponse(BaseModel):
    location: dict[str, float]
    date_queried: str
    nasa_weather: dict[str, float | str]
    openstreetmap_place: dict[str, str]
    combined_risk_level: str


async def fetch_nasa_weather(client: httpx.AsyncClient, lat: float, lon: float, date_str: str) -> dict:
    """Fetches daily precipitation (mm) and temperature (C) from NASA POWER API."""
    url = "https://power.larc.nasa.gov/api/temporal/daily/point"
    params = {
        "parameters": "PRECTOTCORR,T2M",
        "community": "RE",
        "longitude": lon,
        "latitude": lat,
        "start": date_str,
        "end": date_str,
        "format": "JSON",
    }
    resp = await client.get(url, params=params)
    resp.raise_for_status()
    payload = resp.json()

    weather_params = payload.get("properties", {}).get("parameter", {})
    rain_mm = weather_params.get("PRECTOTCORR", {}).get(date_str, -999.0)
    temp_c = weather_params.get("T2M", {}).get(date_str, -999.0)

    return {
        "precipitation_mm": rain_mm,
        "temperature_c": temp_c,
        "source": "NASA POWER REST API",
    }


async def fetch_osm_place(client: httpx.AsyncClient, lat: float, lon: float) -> dict:
    """Fetches street and district details from OpenStreetMap Nominatim API."""
    url = "https://nominatim.openstreetmap.org/reverse"
    params = {"lat": lat, "lon": lon, "format": "jsonv2"}
    headers = {"User-Agent": "osm-nasa-bridge/1.0 (salmonenjoyer-dev)"}
    resp = await client.get(url, params=params, headers=headers)
    resp.raise_for_status()
    data = resp.json()
    addr = data.get("address", {})

    return {
        "display_name": data.get("display_name", "Unknown"),
        "road": addr.get("road", "N/A"),
        "suburb": addr.get("suburb", addr.get("city_district", "N/A")),
        "city": addr.get("city", addr.get("state", "Phnom Penh")),
        "source": "OpenStreetMap Nominatim API",
    }


@app.get("/analyze", response_model=LocationWeatherResponse)
async def analyze_corridor(
    lat: float = Query(11.5564, description="Latitude (defaults to Phnom Penh)"),
    lon: float = Query(104.9282, description="Longitude (defaults to Phnom Penh)"),
    date: str | None = Query(
        None,
        description="YYYYMMDD format. Defaults to 4 days ago (NASA POWER satellite lag).",
    ),
):
    target_date = date or (datetime.utcnow() - timedelta(days=4)).strftime("%Y%m%d")

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            nasa_data, osm_data = await asyncio.gather(
                fetch_nasa_weather(client, lat, lon, target_date),
                fetch_osm_place(client, lat, lon),
            )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Upstream API error: {exc}") from exc

    rain = nasa_data["precipitation_mm"]
    if rain is None or rain < 0:
        risk = "UNKNOWN (NASA data pending)"
    elif rain > 25.0:
        risk = "HIGH (Heavy rainfall alert)"
    elif rain > 5.0:
        risk = "MODERATE"
    else:
        risk = "LOW"

    return LocationWeatherResponse(
        location={"lat": lat, "lon": lon},
        date_queried=target_date,
        nasa_weather=nasa_data,
        openstreetmap_place=osm_data,
        combined_risk_level=risk,
    )