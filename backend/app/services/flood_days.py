"""Keeps each day's flood level, so it can be compared with what riders reported that day.

One row per Phnom Penh day: the highest rain score seen, so the highest level a rider could be shown.
An "unknown" answer is never saved. A day with no row is a day we do not know about, not a low day.
"""
import asyncio
import json
import logging
from datetime import date

from app.services.flood_level import get_flood_level

logger = logging.getLogger("chrok.flood_days")

EVERY_SECONDS = 900.0  # the level is kept for 15 minutes, so a shorter wait gives the same answer

SAVE = """
    INSERT INTO flood_days (day, level, rain_score, rain_mm) VALUES ($1, $2, $3, $4)
    ON CONFLICT (day) DO UPDATE
    SET level = EXCLUDED.level, rain_score = EXCLUDED.rain_score, rain_mm = EXCLUDED.rain_mm, updated_at = now()
    WHERE EXCLUDED.rain_score > flood_days.rain_score
"""


async def save_flood_day(st) -> None:
    answer = json.loads((await get_flood_level(st)).body)
    if answer["level"] == "unknown":
        return
    await st.db.execute(
        SAVE, date.fromisoformat(answer["made_at"][:10]), answer["level"], answer["rain_score"], answer["rain_mm"]
    )


async def flood_day_loop(st) -> None:
    """Runs even when nobody opens the app, so a quiet day is still saved."""
    if st.db is None:
        return
    while True:
        try:
            await save_flood_day(st)
        except Exception as exc:
            logger.warning("flood day was not saved: %s", exc)
        await asyncio.sleep(EVERY_SECONDS)
