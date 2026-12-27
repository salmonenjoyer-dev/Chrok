"""Is the rain bad enough today? The rain half of the Chrok baseline flood model.

Open-Meteo reads Phnom Penh storms far too low: 15 mm on 3 July 2023, when a city gauge had 153 mm.
So there is no fixed mm limit here. The question is: how does today rank against past rainy-season days?

A failed or incomplete rain answer is "unknown". It is never "low".
"""
import asyncio
import csv
import json
import logging
import math
from bisect import bisect_left
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

logger = logging.getLogger("chrok.flood_level")

ICT = timezone(timedelta(hours=7))
WATCH, WARNING = 0.75, 0.90  # chosen by us from 11 past flood days. Tune them after real storms.
OK_SECONDS, FAILED_SECONDS = 900.0, 60.0
URL = (
    "https://api.open-meteo.com/v1/forecast?latitude=11.5564&longitude=104.9282"
    "&daily=precipitation_sum&past_days=2&forecast_days=1&timezone=Asia%2FBangkok"
)
CACHE_KEY = "flood_level"
_lock = asyncio.Lock()


@lru_cache(maxsize=2)
def history(file: Path) -> tuple[list[float], list[float]]:
    """Sorted rain of one day, and of three days in a row. Seasons do not run into each other."""
    one, three, year, last = [], [], "", []
    with open(file, encoding="utf-8") as rows:
        for row in csv.DictReader(rows):
            if row["date"][:4] != year:
                year, last = row["date"][:4], []
            last = (last + [float(row["open_meteo_mm"])])[-3:]
            one.append(last[-1])
            three.append(sum(last))
    return sorted(one), sorted(three)


def flood_level(rain_mm: list[float], past: tuple[list[float], list[float]]) -> tuple[str, float]:
    """rain_mm: two days ago, yesterday, today. The score is the average rank, 0 to 1. It is not a chance."""
    one, three = past
    score = (bisect_left(one, rain_mm[-1]) / len(one) + bisect_left(three, sum(rain_mm) - 1e-9) / len(three)) / 2
    return ("warning" if score >= WARNING else "watch" if score >= WATCH else "low"), round(score, 2)


def read_rain(reply: dict, today: str) -> list[float]:
    """The three days that end today, or an error."""
    daily = reply["daily"]
    days, rain = daily["time"], daily["precipitation_sum"]
    if len(days) != 3 or len(rain) != 3 or days[-1] != today:
        raise ValueError("not the three days that end today")
    if any(isinstance(v, bool) or not isinstance(v, int | float) or not math.isfinite(v) or v < 0 for v in rain):
        raise ValueError("a day has no rain number")
    return [float(v) for v in rain]


async def get_flood_level(st):
    """The cached answer for GET /flood/level."""
    entry = st.cache.get(CACHE_KEY)
    if entry is not None:
        return entry
    async with _lock:  # many riders open the app at once: ask Open-Meteo one time
        entry = st.cache.get(CACHE_KEY)
        if entry is not None:
            return entry
        now = datetime.now(ICT)
        answer = {"level": "unknown", "rain_score": None, "rain_mm": None, "made_at": now.isoformat(timespec="seconds")}
        keep = FAILED_SECONDS
        try:
            reply = await st.http.get(URL, timeout=8.0)
            reply.raise_for_status()
            rain = read_rain(reply.json(), now.date().isoformat())
            level, score = flood_level(rain, history(st.cfg.models_dir / "flood_rain_days.csv"))
            answer |= {"level": level, "rain_score": score, "rain_mm": rain}
            midnight = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
            keep = max(1.0, min(OK_SECONDS, (midnight - now).total_seconds()))
        except Exception as exc:
            logger.warning("flood level is unknown: %s", exc)
        return st.cache.set(CACHE_KEY, json.dumps(answer, separators=(",", ":")), keep)
