"""Mouna AI prediction engine, Python reference copy.

Same formulas as supabase/migrations/0005_engine.sql. The website uses the SQL version
(through pantry_predictions()); this copy is what we test and measure error with.

    model 2 (usual use)  baseline = sum of each member's daily norm (age group + sex) x habit
    observed             mean of (pack amount / days from added to finished) over the last <= 5 packs
    blend                w = n / (n + k), k = 3;  rate = w * observed + (1 - w) * baseline
    model 1 (run-out)    days = remaining / rate
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Iterable, Mapping, Optional, Sequence

K_DEFAULT = 3
MAX_PACKS = 5


@dataclass(frozen=True)
class Member:
    age_group: str  # child | teen | adult | older_adult
    sex: str        # male | female


@dataclass(frozen=True)
class Pack:
    amount: float          # pack amount in the product's base unit
    added_at: datetime
    finished_at: datetime


def baseline_rate(members: Sequence[Member], norms: Mapping[tuple, float], habit: float = 1.0) -> Optional[float]:
    """Sum the daily norm of every member that has one. None when no member has a norm."""
    found = [norms[(m.age_group, m.sex)] for m in members if (m.age_group, m.sex) in norms]
    if not found:
        return None
    return sum(found) * habit


def observed_rate(packs: Iterable[Pack]) -> tuple[Optional[float], int]:
    """Average daily use over the last five finished packs (days floored at 1)."""
    last = sorted(packs, key=lambda p: p.finished_at, reverse=True)[:MAX_PACKS]
    if not last:
        return None, 0
    rates = [p.amount / max((p.finished_at - p.added_at).total_seconds() / 86400.0, 1.0) for p in last]
    return sum(rates) / len(rates), len(last)


def blended_rate(baseline: Optional[float], observed: Optional[float], n: int, k: float = K_DEFAULT) -> Optional[float]:
    if not n or observed is None:
        return baseline
    if baseline is None:
        return observed
    w = n / (n + k)
    return w * observed + (1 - w) * baseline


def days_to_runout(remaining: Optional[float], rate: Optional[float]) -> Optional[float]:
    if rate is None or rate <= 0 or remaining is None:
        return None
    return round(remaining / rate, 2)


def basis(rate: Optional[float], n: int) -> str:
    if rate is None or rate <= 0:
        return "no_data"          # shown as "not enough data yet"
    return "similar_homes" if n == 0 else "learning"


def predict(remaining: float, members: Sequence[Member], norms: Mapping[tuple, float],
            packs: Iterable[Pack] = (), habit: float = 1.0) -> dict:
    base = baseline_rate(members, norms, habit)
    obs, n = observed_rate(packs)
    rate = blended_rate(base, obs, n)
    return {"baseline": base, "observed": obs, "n_packs": n, "rate": rate,
            "days_left": days_to_runout(remaining, rate), "basis": basis(rate, n)}
