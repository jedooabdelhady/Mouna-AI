# Run-out engine (models 1 and 2)

Numbering follows the proposal: **model 2** is the typical-consumption baseline, **model 1** is the personal rate and the run-out day.

- **Model 2, baseline** (`private.engine_baseline`): the sum over household members of the norm for their age group and sex, times a habit factor (1.0 today).
- **Observed rate** (`private.engine_observed`): the mean of `initial_qty / max(days from added to finished, 1)` over the last 5 finished (not thrown) packs.
- **Blend** (`engine_blend`): `w = n / (n + 3)`; `rate = w x observed + (1 - w) x baseline`. With no history it is the baseline.
- **Model 1, days left** (`engine_days`): `remaining / rate`, 2 decimals. `basis` is `no_data`, `similar_homes` or `learning`.
- `pantry_predictions()` returns this for every product in the pantry.

## One example by hand

Home: adult man, adult woman, teenage boy, girl under the teen group. Product: Juhayna full cream milk, 1 L left.

| Step | Calculation | Result |
|---|---|---|
| Baseline | 0.15 + 0.12 + 0.15 + 0.0825 | 0.5025 L a day |
| Days left, n = 0 | 1 / 0.5025 | 1.99 days (`similar_homes`) |
| Three finished 1 L packs lasted 3, 2.5 and 2.5 days | mean of 1/3, 1/2.5, 1/2.5 | 0.3778 L a day |
| Weight, n = 3 | 3 / (3 + 3) | 0.5 |
| Blend | 0.5 x 0.3778 + 0.5 x 0.5025 | 0.4401 L a day |
| Days left, n = 3 | 1 / 0.4401 | 2.27 days (`learning`) |

## Sources

- The weight `n / (n + k)` has the form of the Bühlmann credibility factor. In that theory `k` is estimated from data. Here **k = 3 was set by hand**.
- The norms are v0 estimates without a measured source. See `data-catalogue.md`.

## Measured on simulated homes

`python engine/eval/simulate.py` writes `report/tables/engine-eval.md`. On synthetic data the blend's error falls with every finished pack and is lower than the
baseline and the global average, but with k = 3 it is **higher** than using the observed rate alone. No real home has been measured.

## Limits

- One constant daily rate: no weekends, Ramadan, guests, or faster use when there is more at home.
- Pack life is floored at 1 day, so the rate of a pack that lasts less than a day is underestimated.
- Only finished packs teach the engine. Slow products (oil, salt) give little history.
- A member who forgets to press "Finished" makes the pack look slower than it was.
- The habit factor is not asked for in the app, so it is always 1.0.

## Tests

Python copy: `engine/engine.py`; tests: `python -m pytest -q engine/tests` (12 test functions, 14 cases). `parity_cases.json` holds cases computed by the SQL functions, and the Python copy must give the same numbers.
