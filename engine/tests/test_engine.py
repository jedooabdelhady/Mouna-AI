from datetime import datetime, timedelta
import json
import pathlib
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from engine import (Member, Pack, baseline_rate, blended_rate, days_to_runout,  # noqa: E402
                    observed_rate, predict)

NORMS = {("adult", "male"): 0.15, ("adult", "female"): 0.12, ("child", "male"): 0.09, ("child", "female"): 0.09}
T0 = datetime(2026, 11, 1, 8, 0)


def pack(amount, days, start=0):
    a = T0 + timedelta(days=start)
    return Pack(amount, a, a + timedelta(days=days))


def test_baseline_sums_members():
    home = [Member("adult", "male"), Member("adult", "female"), Member("child", "female")]
    assert baseline_rate(home, NORMS) == pytest.approx(0.36)


def test_baseline_habit_factor():
    assert baseline_rate([Member("adult", "male")], NORMS, habit=1.5) == pytest.approx(0.225)


def test_baseline_none_without_norm():
    assert baseline_rate([Member("teen", "male")], NORMS) is None


def test_observed_last_five_only():
    packs = [pack(1.0, 10, start=i * 10) for i in range(4)] + [pack(1.0, 2, start=50 + i * 2) for i in range(5)]
    rate, n = observed_rate(packs)
    assert n == 5
    assert rate == pytest.approx(0.5)  # only the five newest (1 L every 2 days)


def test_observed_floors_days_at_one():
    rate, n = observed_rate([pack(2.0, 0.25)])
    assert (rate, n) == (pytest.approx(2.0), 1)


def test_weight_at_n0_is_all_baseline():
    assert blended_rate(0.3, 0.9, 0) == pytest.approx(0.3)


def test_weight_at_n3_is_half():
    assert blended_rate(0.3, 0.9, 3) == pytest.approx(0.6)


def test_days():
    assert days_to_runout(1.5, 0.3) == 5.0


@pytest.mark.parametrize("rate", [None, 0, -1])
def test_no_data(rate):
    assert days_to_runout(1.0, rate) is None


def test_predict_without_norm_says_no_data():
    out = predict(1.0, [Member("teen", "female")], NORMS)
    assert out["basis"] == "no_data" and out["days_left"] is None


def test_predict_learning():
    out = predict(1.0, [Member("adult", "male")], NORMS, [pack(1.0, 5)])
    # w = 1/4: 0.25 * 0.2 + 0.75 * 0.15 = 0.1625
    assert out["rate"] == pytest.approx(0.1625)
    assert out["basis"] == "learning"
    assert out["days_left"] == pytest.approx(6.15, abs=0.01)


# The same cases run through the SQL functions on Supabase; results saved in parity_cases.json.
PARITY = pathlib.Path(__file__).with_name("parity_cases.json")


@pytest.mark.skipif(not PARITY.exists(), reason="no SQL results captured")
def test_sql_python_parity():
    cases = json.loads(PARITY.read_text(encoding="utf-8"))
    assert cases
    for c in cases:
        rate = blended_rate(c["baseline"], c["observed"], c["n"])
        days = days_to_runout(c["remaining"], rate)
        if c["sql_days"] is None:
            assert days is None, c
        else:
            assert days == pytest.approx(c["sql_days"], abs=0.01), c
