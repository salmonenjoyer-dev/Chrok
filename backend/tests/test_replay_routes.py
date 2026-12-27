import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.routes import routes
from app.services.cache import TTLCache

TRIP = {"origin_lat": 11.572, "origin_lng": 104.897, "dest_lat": 11.55, "dest_lng": 104.924}


class Engine:
    def __init__(self):
        self.calls, self.missing = [], False

    def plan_routes(self, *args):
        self.calls.append(args)
        if self.missing and args[-1] is not None:
            raise FileNotFoundError("no replay")
        return json.dumps([{"replay": args[-1]}])


@pytest.fixture
def api():
    app = FastAPI()
    app.include_router(routes.router)
    app.state.chrok = SimpleNamespace(engine=Engine(), cache=TTLCache(), live_ticks=1)
    client = TestClient(app)
    client.st = app.state.chrok
    return client


def plan(api, **more):
    return api.post("/routes/plan", json=TRIP | more)


def test_a_live_request_passes_no_replay(api):
    assert plan(api).status_code == 200
    assert api.st.engine.calls[0][-1] is None


@pytest.mark.parametrize("minutes", [0, 30, 75, 390, -60])
def test_a_time_the_replay_does_not_have_is_refused(api, minutes):
    assert plan(api, replay_minutes=minutes).status_code == 422
    assert api.st.engine.calls == []


def test_live_and_replay_answers_are_cached_apart(api):
    asked = [{}, {"replay_minutes": 60}, {"replay_minutes": 360}]
    for _ in range(2):
        assert [plan(api, **body).json()[0]["replay"] for body in asked] == [None, 0, 10]
    assert len(api.st.engine.calls) == 3


def test_a_missing_replay_file_is_503_and_live_still_works(api):
    api.st.engine.missing = True
    assert plan(api, replay_minutes=120).status_code == 503
    assert plan(api).status_code == 200


def test_the_real_engine_adds_replay_metres_only_to_replay_routes():
    chrok_core = pytest.importorskip("chrok_core")
    engine = chrok_core.ChrokEngine(str(Path(__file__).resolve().parents[1] / "models"))
    args = (*TRIP.values(), "moto", 0)
    live = engine.plan_routes(*args)
    replay = json.loads(engine.plan_routes(*args, 2))
    assert engine.plan_routes(*args) == live == engine.plan_routes(*args, None)
    assert all("too_deep_m" not in route and "unknown_m" not in route for route in json.loads(live))
    assert replay and all(route["too_deep_m"] >= 0 and route["unknown_m"] >= 0 for route in replay)
