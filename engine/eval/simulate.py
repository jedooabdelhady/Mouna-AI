"""Learning curve of the run-out engine on SYNTHETIC households (proposal RQ1 and RQ2).

The predictors call the functions in engine/engine.py, so the real model is measured.
Every parameter below was fixed before the first run and has not been tuned to the results.

What this can and cannot show
- Hidden truth = baseline x habit. The baseline is therefore right on average BY CONSTRUCTION in
  scenario A, so A says little about whether the v0 norms are correct for real homes.
- Scenario B multiplies each product's norm by a hidden error, to see what learning does when the
  norms are wrong.
- Real-data evaluation (survey and pilot) is planned for Project II.

Run:  python engine/eval/simulate.py
Writes engine/eval/results.csv, report/tables/engine-eval.md, report/figures/learning-curve.png
"""
from __future__ import annotations

import csv
import pathlib
import sys
from datetime import datetime, timedelta

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine"))
from engine import Member, Pack, baseline_rate, blended_rate, days_to_runout, observed_rate  # noqa: E402

SEED = 20261224
N_TRAIN, N_TEST = 500, 500          # the global average is computed on homes that are not scored
SIZES = (1, 2, 3, 4, 5, 6)          # uniform
AGES, AGE_P = ("child", "teen", "adult", "older_adult"), (0.35, 0.15, 0.40, 0.10)  # member 1 is an adult
HABIT_SIGMA = 0.35                  # habit ~ lognormal(0, 0.35), one per home and product
DAY_CV = 0.5                        # day-to-day noise: gamma, mean 1, coefficient of variation 0.5
NORM_ERROR_SIGMA = 0.5              # scenario B only: one hidden error per product
HISTORY = (0, 1, 2, 3, 5)
K_CHECK = (1, 2, 3, 5)              # sensitivity only; the site uses k = 3
BOOT = 1000
T0 = datetime(2026, 1, 1)
PRED = ("global", "baseline", "last_pack", "observed", "blend")
LABEL = {"global": "Global average", "baseline": "Baseline (model 2)", "last_pack": "Same as last pack",
         "observed": "Observed only", "blend": "Blend (model 1)"}


def load():
    read = lambda n: list(csv.DictReader(open(ROOT / "supabase/seed" / n, encoding="utf-8")))
    norms, packs = {}, {}
    for r in read("consumption_norms.csv"):
        norms.setdefault(r["product_key"], {})[(r["age_group"], r["sex"])] = float(r["daily_amount"])
    for r in read("store_products.csv"):
        packs.setdefault(r["product_key"], []).append(float(r["pack_size"]))
    cat = {r["key"]: r["category"] for r in read("products.csv")}
    return norms, packs, cat


def pack_lives(rng, amount, rate, count):
    """Days each of `count` packs lasts, used one after another at a noisy daily rate."""
    need, shape = amount * count, 1 / DAY_CV ** 2
    use = np.empty(0)
    while use.sum() < need:
        use = np.append(use, rate * rng.gamma(shape, 1 / shape, int(need / rate * 1.3) + 20))
    level = np.concatenate([[0], np.cumsum(use)])
    ends = np.interp(amount * np.arange(1, count + 1), level, np.arange(len(level)))
    return np.diff(np.concatenate([[0], ends]))


def run(norm_error: bool):
    rng = np.random.default_rng(SEED)
    norms, packs, cat = load()
    keys = sorted(norms)
    err = {k: float(rng.lognormal(0, NORM_ERROR_SIGMA)) if norm_error else 1.0 for k in keys}
    homes = []
    for _ in range(N_TRAIN + N_TEST):
        n = int(rng.choice(SIZES))
        ages = ["adult"] + list(rng.choice(AGES, n - 1, p=AGE_P))
        homes.append([Member(a, str(rng.choice(["male", "female"]))) for a in ages])
    count = max(HISTORY) + 1
    lives, train_rates = {}, {k: [] for k in keys}
    for h, home in enumerate(homes):
        for k in keys:
            amount = float(rng.choice(packs[k]))
            base = baseline_rate(home, norms[k])
            days = pack_lives(rng, amount, base * err[k] * rng.lognormal(0, HABIT_SIGMA), count)
            if h < N_TRAIN:
                train_rates[k].append(amount * count / days.sum())
            else:
                lives[h, k] = (amount, base, days)
    glob = {k: float(np.mean(v)) for k, v in train_rates.items()}
    rows = []  # home, product, category, n, actual, then one prediction per predictor, then k checks
    for (h, k), (amount, base, days) in lives.items():
        start = np.concatenate([[0], np.cumsum(days)])
        hist = [Pack(amount, T0 + timedelta(days=start[i]), T0 + timedelta(days=start[i + 1])) for i in range(count)]
        for n in HISTORY:
            obs, m = observed_rate(hist[:n])
            last, _ = observed_rate(hist[n - 1:n]) if n else (None, 0)
            p = {"global": days_to_runout(amount, glob[k]), "baseline": days_to_runout(amount, base),
                 "last_pack": days_to_runout(amount, last), "observed": days_to_runout(amount, obs),
                 "blend": days_to_runout(amount, blended_rate(base, obs, m))}
            ks = [days_to_runout(amount, blended_rate(base, obs, m, kk)) for kk in K_CHECK]
            rows.append((h, k, cat[k], n, days[n], *[p[q] for q in PRED], *ks))
    return rows


def summarise(rows):
    H = np.array([r[0] for r in rows]); C = np.array([r[2] for r in rows]); N = np.array([r[3] for r in rows])
    Y = np.array([r[4] for r in rows], float)
    E = np.abs(np.array([[np.nan if v is None else v for v in r[5:]] for r in rows], float) - Y[:, None])
    rng = np.random.default_rng(SEED)
    homes = np.unique(H)
    out = {"mean_life": Y.mean(), "median_life": np.median(Y), "under_1_day": (Y < 1).mean(),
           "mae": {}, "ci": {}, "k": {}, "cat": {}, "cat_life": {}, "diff": {}}
    for n in HISTORY:
        s = N == n
        per_home = np.array([E[s & (H == h)].mean(0) for h in homes])  # every home has the same products
        boot = per_home[rng.integers(0, len(homes), (BOOT, len(homes)))].mean(1)
        for i, q in enumerate(PRED):
            out["mae"][q, n] = E[s, i].mean()
            out["ci"][q, n] = np.percentile(boot[:, i], [2.5, 97.5])
        for i, q in enumerate(PRED[:-1]):
            d = boot[:, 4] - boot[:, i]
            out["diff"][q, n] = (per_home[:, 4].mean() - per_home[:, i].mean(), *np.percentile(d, [2.5, 97.5]))
        for i, kk in enumerate(K_CHECK):
            out["k"][kk, n] = E[s, len(PRED) + i].mean()
        for c in np.unique(C):
            out["cat_life"][c] = Y[C == c].mean()
            for i, q in enumerate(PRED):
                out["cat"][c, q, n] = E[s & (C == c), i].mean()
    return out


def fmt(v):
    return "n/a" if np.isnan(v) else f"{v:.2f}"


def main():
    res = {}
    with open(ROOT / "engine/eval/results.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["scenario", "category", "finished_packs", "predictor", "mae_days"])
        for s, flag in (("A", False), ("B", True)):
            r = res[s] = summarise(run(flag))
            for q in PRED:
                for n in HISTORY:
                    w.writerow([s, "all", n, q, fmt(r["mae"][q, n])])
                    for c in sorted(r["cat_life"]):
                        w.writerow([s, c, n, q, fmt(r["cat"][c, q, n])])
    A, B = res["A"], res["B"]
    head = "| Predictor | " + " | ".join(f"n = {n}" for n in HISTORY) + " |\n|---|" + "---|" * len(HISTORY)
    L = ["# Engine evaluation on simulated households", "",
         "**Synthetic data.** No real household was measured. Command: `python engine/eval/simulate.py` "
         f"(seed {SEED}). Parameters are at the top of the script and were fixed before the first run.", "",
         f"{N_TEST} scored homes, {N_TRAIN} other homes for the global average, 53 products. Mean pack life "
         f"{A['mean_life']:.1f} days, median {A['median_life']:.1f}; {A['under_1_day']:.1%} of packs last under one day.", ""]
    for s, r, t in (("A", A, "norms correct on average"), ("B", B, "every product's norm wrong by a hidden factor")):
        L += [f"## Scenario {s}: {t}", "", "MAE in days of the next pack's life, after n finished packs.", "", head]
        L += [f"| {LABEL[q]} | " + " | ".join(fmt(r["mae"][q, n]) for n in HISTORY) + " |" for q in PRED]
        L += ["", "Blend minus other predictor (negative = blend better), 95% bootstrap interval over homes:", "", head]
        L += [f"| {LABEL[q]} | " + " | ".join("n/a" if np.isnan(r["diff"][q, n][0]) else "{:+.2f} [{:+.2f}, {:+.2f}]".format(*r["diff"][q, n]) for n in HISTORY) + " |" for q in PRED[:-1]]
        L += ["", "Sensitivity to k (blend only; the site uses k = 3):", "", head.replace("Predictor", "k")]
        L += [f"| {kk} | " + " | ".join(fmt(r["k"][kk, n]) for n in HISTORY) + " |" for kk in K_CHECK] + [""]
    L += ["## Scenario A by category", "", "| Category | Mean pack life | Global, n = 0 | Baseline, n = 0 | Blend, n = 3 | Blend, n = 5 | Observed, n = 5 |", "|---|---|---|---|---|---|---|"]
    for c in sorted(A["cat_life"]):
        L.append(f"| {c} | {A['cat_life'][c]:.1f} | " + " | ".join(fmt(A["cat"][c, q, n]) for q, n in (("global", 0), ("baseline", 0), ("blend", 3), ("blend", 5), ("observed", 5))) + " |")
    (ROOT / "report/tables/engine-eval.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    chart(A, B)
    print("\n".join(L))


def chart(A, B):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams.update({"font.family": "Arial", "font.size": 10})
    style = {"global": ("#8a8a86", "--"), "baseline": ("#eda100", "-"), "last_pack": ("#1baf7a", "-"),
             "observed": ("#2a78d6", "-"), "blend": ("#4a3aa7", "-")}
    fig, axes = plt.subplots(1, 2, figsize=(10, 4.3), sharey=True)
    for ax, r, t in zip(axes, (A, B), ("A. Simulated: norms correct on average", "B. Simulated: norms wrong by a hidden factor")):
        for q in PRED:
            y = [r["mae"][q, n] for n in HISTORY]
            c, ls = style[q]
            ax.plot(HISTORY, y, ls, color=c, lw=3 if q == "blend" else 2, marker="o", ms=5, label=LABEL[q], zorder=3 if q == "blend" else 2)
        ax.set_title(t, loc="left", fontsize=11, fontweight="bold")
        ax.set_xticks(HISTORY); ax.set_xlabel("Finished packs seen (n)"); ax.set_ylim(0, 6)
        ax.grid(axis="y", color="#e6e6e3", lw=0.8); ax.set_axisbelow(True)
        for s in ("top", "right", "left"): ax.spines[s].set_visible(False)
        ax.tick_params(length=0)
    axes[0].set_ylabel("MAE of pack life (days)")
    h, l = axes[0].get_legend_handles_labels()
    fig.legend(h, l, loc="lower center", ncol=5, frameon=False)
    fig.tight_layout(rect=(0, 0.07, 1, 1))
    fig.savefig(ROOT / "report/figures/learning-curve.png", dpi=200)


if __name__ == "__main__":
    main()
