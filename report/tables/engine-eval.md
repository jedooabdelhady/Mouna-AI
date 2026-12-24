# Engine evaluation on simulated households

**Synthetic data.** No real household was measured. Command: `python engine/eval/simulate.py` (seed 20261224). Parameters are at the top of the script and were fixed before the first run.

500 scored homes, 500 other homes for the global average, 53 products. Mean pack life 9.6 days, median 4.5; 9.1% of packs last under one day.

## Scenario A: norms correct on average

MAE in days of the next pack's life, after n finished packs.

| Predictor | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| Global average | 5.09 | 5.08 | 5.08 | 5.05 | 5.08 |
| Baseline (model 2) | 2.85 | 2.82 | 2.82 | 2.82 | 2.83 |
| Same as last pack | n/a | 1.42 | 1.40 | 1.40 | 1.41 |
| Observed only | n/a | 1.42 | 1.23 | 1.17 | 1.12 |
| Blend (model 1) | 2.85 | 2.27 | 1.98 | 1.79 | 1.57 |

Blend minus other predictor (negative = blend better), 95% bootstrap interval over homes:

| Predictor | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| Global average | -2.25 [-2.57, -1.94] | -2.80 [-3.12, -2.48] | -3.10 [-3.44, -2.76] | -3.27 [-3.64, -2.92] | -3.52 [-3.92, -3.15] |
| Baseline (model 2) | +0.00 [+0.00, +0.00] | -0.55 [-0.58, -0.51] | -0.84 [-0.89, -0.78] | -1.03 [-1.11, -0.96] | -1.26 [-1.35, -1.18] |
| Same as last pack | n/a | +0.86 [+0.78, +0.94] | +0.59 [+0.52, +0.65] | +0.38 [+0.33, +0.44] | +0.16 [+0.12, +0.20] |
| Observed only | n/a | +0.86 [+0.78, +0.94] | +0.75 [+0.68, +0.82] | +0.62 [+0.56, +0.68] | +0.44 [+0.40, +0.49] |

Sensitivity to k (blend only; the site uses k = 3):

| k | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| 1 | 2.85 | 1.83 | 1.54 | 1.38 | 1.25 |
| 2 | 2.85 | 2.12 | 1.81 | 1.62 | 1.42 |
| 3 | 2.85 | 2.27 | 1.98 | 1.79 | 1.57 |
| 5 | 2.85 | 2.44 | 2.20 | 2.02 | 1.79 |

## Scenario B: every product's norm wrong by a hidden factor

MAE in days of the next pack's life, after n finished packs.

| Predictor | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| Global average | 5.43 | 5.41 | 5.39 | 5.39 | 5.40 |
| Baseline (model 2) | 5.07 | 5.07 | 5.05 | 5.04 | 5.05 |
| Same as last pack | n/a | 1.43 | 1.42 | 1.42 | 1.41 |
| Observed only | n/a | 1.43 | 1.26 | 1.19 | 1.13 |
| Blend (model 1) | 5.07 | 3.97 | 3.39 | 3.01 | 2.56 |

Blend minus other predictor (negative = blend better), 95% bootstrap interval over homes:

| Predictor | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| Global average | -0.36 [-0.58, -0.13] | -1.44 [-1.73, -1.18] | -2.00 [-2.31, -1.68] | -2.38 [-2.72, -2.08] | -2.83 [-3.21, -2.48] |
| Baseline (model 2) | +0.00 [+0.00, +0.00] | -1.10 [-1.18, -1.03] | -1.66 [-1.77, -1.56] | -2.02 [-2.15, -1.90] | -2.48 [-2.64, -2.33] |
| Same as last pack | n/a | +2.54 [+2.36, +2.72] | +1.97 [+1.82, +2.12] | +1.60 [+1.48, +1.73] | +1.16 [+1.06, +1.26] |
| Observed only | n/a | +2.54 [+2.36, +2.72] | +2.13 [+1.98, +2.29] | +1.82 [+1.69, +1.96] | +1.44 [+1.33, +1.55] |

Sensitivity to k (blend only; the site uses k = 3):

| k | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| 1 | 5.07 | 3.09 | 2.46 | 2.12 | 1.77 |
| 2 | 5.07 | 3.66 | 3.04 | 2.66 | 2.23 |
| 3 | 5.07 | 3.97 | 3.39 | 3.01 | 2.56 |
| 5 | 5.07 | 4.29 | 3.80 | 3.45 | 3.01 |

## Scenario A by category

| Category | Mean pack life | Global, n = 0 | Baseline, n = 0 | Blend, n = 3 | Blend, n = 5 | Observed, n = 5 |
|---|---|---|---|---|---|---|
| canned | 19.0 | 10.02 | 5.54 | 3.28 | 2.77 | 1.72 |
| dairy | 5.5 | 2.96 | 1.72 | 1.15 | 1.06 | 0.87 |
| drinks | 11.6 | 6.16 | 3.32 | 2.10 | 1.84 | 1.29 |
| oils | 23.5 | 12.29 | 6.73 | 3.82 | 3.21 | 1.90 |
| snacks | 4.2 | 2.30 | 1.36 | 0.97 | 0.90 | 0.78 |
| staples | 8.6 | 4.61 | 2.58 | 1.68 | 1.45 | 1.10 |
