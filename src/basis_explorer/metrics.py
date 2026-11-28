"""Basis metrics. One module shared by CLI, CSV export and (later) the web UI.

Definitions (PLAN.md, "데이터와 계산"):
  interval basis ($/MWh)       = node SPP - hub SPP
  solar-weighted basis ($/MWh) = sum(MWh * basis) / sum(MWh)
  node capture price ($/MWh)   = sum(MWh * node SPP) / sum(MWh)
  basis impact ($)             = sum(MWh * basis)
  negative-price exposure (%)  = MWh in intervals with node SPP < 0 / sum(MWh)

Only the common intervals (node AND hub AND profile present) are used.
Missing intervals are never filled with zero. If coverage of the requested
window falls below `min_coverage`, metrics are withheld with a reason.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from datetime import datetime

INTERVAL_HOURS = 0.25  # 15-minute interval


def mw_to_mwh(mw: float, hours: float = INTERVAL_HOURS) -> float:
    return mw * hours


@dataclass
class BasisMetrics:
    node: str
    hub: str
    intervals_expected: int
    intervals_used: int
    coverage: float
    generation_mwh: float
    simple_avg_basis: float | None
    solar_weighted_basis: float | None
    node_capture_price: float | None
    hub_capture_price: float | None
    basis_impact_usd: float | None
    negative_price_exposure: float | None
    withheld_reason: str | None = None

    def as_dict(self):
        return asdict(self)


def compute(node_prices: dict[datetime, float], hub_prices: dict[datetime, float],
            generation_mwh: dict[datetime, float], node: str = "node", hub: str = "hub",
            intervals_expected: int | None = None, min_coverage: float = 0.95,
            common_keys: set[datetime] | None = None) -> BasisMetrics:
    """generation_mwh is MWh per interval (already converted from MW)."""
    keys = set(node_prices) & set(hub_prices) & set(generation_mwh)
    if common_keys is not None:  # force the same intervals across compared nodes
        keys &= common_keys
    expected = intervals_expected if intervals_expected is not None else len(set(generation_mwh))
    coverage = len(keys) / expected if expected else 0.0
    base = dict(node=node, hub=hub, intervals_expected=expected, intervals_used=len(keys), coverage=coverage)

    if coverage < min_coverage:
        return BasisMetrics(**base, generation_mwh=0.0, simple_avg_basis=None, solar_weighted_basis=None,
                            node_capture_price=None, hub_capture_price=None, basis_impact_usd=None,
                            negative_price_exposure=None,
                            withheld_reason=f"coverage {coverage:.1%} < {min_coverage:.0%}")

    gen = sum(generation_mwh[k] for k in keys)
    basis = {k: node_prices[k] - hub_prices[k] for k in keys}
    simple = sum(basis.values()) / len(keys) if keys else None
    if gen <= 0:
        return BasisMetrics(**base, generation_mwh=0.0, simple_avg_basis=simple, solar_weighted_basis=None,
                            node_capture_price=None, hub_capture_price=None, basis_impact_usd=None,
                            negative_price_exposure=None, withheld_reason="no generation in window")
    impact = sum(generation_mwh[k] * basis[k] for k in keys)
    return BasisMetrics(
        **base,
        generation_mwh=gen,
        simple_avg_basis=simple,
        solar_weighted_basis=impact / gen,
        node_capture_price=sum(generation_mwh[k] * node_prices[k] for k in keys) / gen,
        hub_capture_price=sum(generation_mwh[k] * hub_prices[k] for k in keys) / gen,
        basis_impact_usd=impact,
        negative_price_exposure=sum(generation_mwh[k] for k in keys if node_prices[k] < 0) / gen,
    )


def by_group(node_prices: dict, hub_prices: dict, generation_mwh: dict, group_of, node: str = "node",
             hub: str = "hub", min_coverage: float = 0.95, common_keys: set | None = None) -> dict:
    """Run `compute` per group (e.g. Central-time month). group_of(ts) -> label.
    Expected intervals per group = generation-profile intervals in that group."""
    groups: dict = {}
    for k in generation_mwh:
        groups.setdefault(group_of(k), set()).add(k)
    out = {}
    for g, keys in sorted(groups.items()):
        gen_g = {k: generation_mwh[k] for k in keys}
        ck = keys if common_keys is None else keys & common_keys
        out[g] = compute(node_prices, hub_prices, gen_g, node=node, hub=hub, intervals_expected=len(keys),
                         min_coverage=min_coverage, common_keys=ck)
    return out
