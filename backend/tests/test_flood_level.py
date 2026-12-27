import json
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.routes import flood
from app.services import flood_level as fl
from app.services.cache import TTLCache

MODELS = Path(__file__).resolve().parents[1] / "models"


@pytest.mark.parametrize(
    ("rain", "want"),
    [([2, 3, 4], "low"), ([3, 18, 19], "watch"), ([14.2, 46.8, 70.6], "warning"), ([0, 0, 0], "low")],
)
def test_rain_gives_the_level(rain, want):
    assert fl.flood_level(rain, fl.history(MODELS / "flood_rain_days.csv"))[0] == want


def test_the_history_has_three_whole_seasons():
    one, three = fl.history(MODELS / "flood_rain_days.csv")
    assert len(one) == len(three) == 3 * 214


def days(back=0):
    today = datetime.now(fl.ICT).date() - timedelta(days=back)
    return [(today - timedelta(days=n)).isoformat() for n in (2, 1, 0)]


def api(answer):
    calls = []

    def handler(request):
        calls.append(request)
        return answer() if callable(answer) else httpx.Response(200, json={"daily": answer})

    app = FastAPI()
    app.include_router(flood.router)
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app.state.chrok = SimpleNamespace(cache=TTLCache(), http=http, cfg=SimpleNamespace(models_dir=MODELS))
    client = TestClient(app)
    client.calls = calls
    return client


def test_the_level_is_sent_and_kept():
    client = api({"time": days(), "precipitation_sum": [14.2, 46.8, 70.6]})
    first = client.get("/flood/level").json()
    assert first["level"] == "warning" and first["rain_mm"] == [14.2, 46.8, 70.6] and first["made_at"]
    assert client.get("/flood/level").json() == first
    assert len(client.calls) == 1


def down():
    raise httpx.ConnectError("down")


@pytest.mark.parametrize(
    "answer",
    [
        down,
        lambda: httpx.Response(500),
        lambda: httpx.Response(200, text="not json"),
        {"time": days(), "precipitation_sum": [0, 0, None]},
        {"time": days(), "precipitation_sum": [0, 0, -1]},
        {"time": days(), "precipitation_sum": [0, 0]},
        {"time": days(back=1), "precipitation_sum": [0, 0, 0]},
        {},
    ],
)
def test_no_good_rain_answer_is_unknown_never_low(answer):
    reply = api(answer).get("/flood/level")
    assert reply.status_code == 200
    assert reply.json()["level"] == "unknown" and reply.json()["rain_mm"] is None


def test_the_risk_streets_are_lines_and_match_the_map_file():
    data = api({}).get("/flood/risk-streets").json()
    assert data["features"][0]["geometry"]["type"] == "MultiLineString"
    assert len(data["features"][0]["geometry"]["coordinates"]) > 100
    shipped = MODELS.parents[1] / "frontend" / "public" / "map-data" / "flood-risk.geojson"
    assert data == json.loads(shipped.read_text())
