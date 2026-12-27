# Replay of the 3 July 2023 flood

All the open data in one place, one model, and one real flood day to test it on.

## Files

- `all_data_by_street.csv.gz`: 25,570 street pieces, one row each, with every dataset joined. Not in git, the script makes it.
- `replay_streets.gpkg`: simulated water on each street, every 30 minutes, in cm. Opens in QGIS. Not in git, the script makes it.
- `districts.csv` and `result.json`: the scores.
- `replay_flood_day.py`: makes everything again. It takes about 5 minutes.

- `build_map_file.py`: turns `replay_streets.gpkg` into the file the app loads.

    python replay_flood_day.py OPEN_DATA_REPO CHROK_REPO
    uv run build_map_file.py replay_streets.gpkg

## Result

| Question | Answer |
|---|---|
| Did it raise the alarm? | Yes, "warning". But 76 of 214 days that season were watch or warning. |
| Did the all-data model find the 5 named districts? | 2 of 5. Same as a coin flip. |
| Did the water simulation find them? | 3 of 5. A random guess gets 3 or more 31 times in 100. |
| The Royal Palace road | Ranked above 87% of streets. |

On hidden streets, all the data scores 0.85 (0.76 against equally busy streets). The baseline scores 0.84 and 0.73.
The water simulation alone scores about 0.52. A coin flip is 0.50.

## Known and guessed

Known: 153 mm at the Boeung Trabek gauge, and the districts City Hall named.
Guessed: 2 hours of rain, the same rain everywhere, drains that take 20 mm an hour.
The street reports used for training come from other dates, some of them after 2023.
FABDEM is not used, because it is not free for paid products.

Nobody has checked the simulated depth against real water.
The app shows it only as a replay of that day, labelled as a simulation. Do not use it for today's water or for live routes.
