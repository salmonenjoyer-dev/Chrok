import asyncio
from datetime import date
from types import SimpleNamespace

import httpx

from app.services.cache import TTLCache
from app.services.flood_days import save_flood_day
from test_flood_level import MODELS, days


def saved(rain):
    calls = []

    async def execute(*args):
        calls.append(args[1:])

    http = httpx.AsyncClient(transport=httpx.MockTransport(
        lambda _: httpx.Response(200, json={"daily": {"time": days(), "precipitation_sum": rain}})
    ))
    st = SimpleNamespace(cache=TTLCache(), http=http, cfg=SimpleNamespace(models_dir=MODELS),
                         db=SimpleNamespace(execute=execute))
    asyncio.run(save_flood_day(st))
    return calls


def test_a_day_is_saved_with_its_level():
    [(day, level, score, rain)] = saved([14.2, 46.8, 70.6])
    assert day == date.fromisoformat(days()[-1]) and level == "warning" and score >= 0.9 and rain == [14.2, 46.8, 70.6]


def test_an_unknown_day_is_not_saved():
    assert saved([0, 0, None]) == []
