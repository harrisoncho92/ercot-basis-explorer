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

Actual-profile revenue stack (SCED window, hourly; see docs/DATA_CONTRACT.md):
  hourly price p_h ($/MWh)       = mean of the 4 15-min SPPs ending in UTC hour h (all 4 required)
  P_h, D_h, C_h (MWh)            = potential (HSL), delivered (telemetered), curtailed (HSL - base point)
  O_h (MWh)                      = P_h - D_h - C_h  (output shortfall vs HSL not explained by dispatch-down)
  curtailment_share              = sum C / sum P
  realized price = node_capture_actual = sum(D * node) / sum D
  hub_capture_actual             = sum(D * hub) / sum D;  basis_actual = realized - hub_capture_actual
  stack ($): hub_on_potential    = sum(P * hub)
             basis_effect        = sum(P * (node - hub))
             curtailment_effect  = - sum(C * node)      (lost MWh valued at the NODE price)
             other_shortfall_eff = - sum(O * node)
             realized            = sum(D * node) = sum of the four lines above (exact identity)
  $/MW (window) = $ / cap_mw;  $/MW-day = $ / cap_mw / days_used;  annualized [A] = $/MW-day x 365
  cap_mw (proxy) = max hourly potential MWh / 1 h;  days_used = hours_used / 24
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from datetime import datetime, timedelta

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
    if common_keys is not None:  # force the same intervals across compared nodes (iterate the smaller set)
        keys = {k for k in common_keys if k in node_prices and k in hub_prices and k in generation_mwh}
    else:
        keys = set(node_prices) & set(hub_prices) & set(generation_mwh)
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


# --------------------------------------------------------------------------------------------
# Actual-profile revenue stack (SCED hourly potential / delivered / curtailed MWh)
# --------------------------------------------------------------------------------------------
STACK_KEYS = ("hub_on_potential", "basis_effect", "curtailment_effect", "other_shortfall_effect", "realized")


def hourly_mean_price(prices_15m: dict[datetime, float]) -> dict[datetime, float]:
    """15-min SPPs keyed by interval END (UTC) -> hourly mean keyed by hour BEGINNING (UTC).
    An hour is kept only if all 4 intervals (ending :15, :30, :45, :00) are present; never zero-filled."""
    acc: dict[datetime, list] = {}
    for end, p in prices_15m.items():
        start = end - timedelta(minutes=15)
        hb = start.replace(minute=0, second=0, microsecond=0)
        a = acc.setdefault(hb, [0, 0.0])
        a[0] += 1
        a[1] += p
    return {hb: s / 4.0 for hb, (n, s) in acc.items() if n == 4}


def capacity_proxy_mw(potential_mwh_hourly: dict[datetime, float]) -> float | None:
    """Capacity proxy (MW) = max hourly potential MWh / 1 h. None if there is no positive hour."""
    m = max(potential_mwh_hourly.values(), default=0.0)
    return m if m > 0 else None


def _div(a, b):
    return a / b if b else None


def revenue_stack(potential: dict, delivered: dict, curtailed: dict, node_price: dict, hub_price: dict,
                  hours: set | None = None, hours_expected: int | None = None,
                  min_coverage: float = 0.95) -> dict:
    """Actual-profile metrics over the common hours (all five inputs present, optionally & `hours`).

    Inputs are keyed by UTC hour beginning: MWh per hour (potential, delivered, curtailed) and hourly
    mean $/MWh (node, hub). Returns MWh totals, shares, capture prices and the $ stack whose five lines
    satisfy hub_on_potential + basis_effect + curtailment_effect + other_shortfall_effect = realized.
    """
    if hours is not None:  # same result as intersecting everything, but only walks the requested hours
        keys = {h for h in hours if h in potential and h in delivered and h in curtailed and h in node_price
                and h in hub_price}
    else:
        keys = set(potential) & set(delivered) & set(curtailed) & set(node_price) & set(hub_price)
    exp = hours_expected if hours_expected is not None else len(keys)
    cov = len(keys) / exp if exp else 0.0
    P = D = C = 0.0
    hub_pot = node_pot = d_node = d_hub = c_node = d_neg = 0.0
    for h in keys:
        p, d, c, n, b = potential[h], delivered[h], curtailed[h], node_price[h], hub_price[h]
        P += p; D += d; C += c
        hub_pot += p * b; node_pot += p * n
        d_node += d * n; d_hub += d * b; c_node += c * n
        if n < 0:
            d_neg += d
    O = P - D - C
    o_node = node_pot - d_node - c_node          # = sum(O_h * node_h)
    stack = {"hub_on_potential": hub_pot, "basis_effect": node_pot - hub_pot,
             "curtailment_effect": -c_node, "other_shortfall_effect": -o_node, "realized": d_node}
    out = {"hours_used": len(keys), "hours_expected": exp, "coverage": cov,
           "potential_mwh": P, "delivered_mwh": D, "curtailed_mwh": C, "other_shortfall_mwh": O,
           "curtailment_share": _div(C, P),
           "realized_price_usd_mwh": _div(d_node, D), "hub_capture_actual": _div(d_hub, D),
           "basis_actual": (_div(d_node, D) - _div(d_hub, D)) if D else None,
           "node_capture_potential": _div(node_pot, P), "hub_capture_potential": _div(hub_pot, P),
           "negative_price_delivered_share": _div(d_neg, D),
           "stack_usd": stack,
           "stack_usd_per_mwh_potential": {k: _div(v, P) for k, v in stack.items()},
           "withheld_reason": None}
    if cov < min_coverage:
        out["withheld_reason"] = f"SCED coverage {cov:.1%} < {min_coverage:.0%}"
    elif P <= 0:
        out["withheld_reason"] = "no potential MWh in window"
    return out


def normalize_stack(stack_usd: dict, cap_mw: float | None, days_used: float | None) -> dict:
    """$/MW over the window, $/MW-day, and the explicitly labelled annualization ($/MW-day x 365)."""
    ok = bool(cap_mw) and bool(days_used)
    per_mw = {k: (v / cap_mw if ok else None) for k, v in stack_usd.items()}
    per_day = {k: (v / days_used if v is not None else None) for k, v in per_mw.items()}
    return {"usd_per_mw_window": per_mw, "usd_per_mw_day": per_day,
            "usd_per_mw_yr_annualized_x365_over_days": {k: (v * 365 if v is not None else None)
                                                         for k, v in per_day.items()}}


def stack_by_group(potential: dict, delivered: dict, curtailed: dict, node_price: dict, hub_price: dict,
                   group_of, hours: set | None = None, expected_hours: set | None = None,
                   min_coverage: float = 0.0) -> dict:
    """revenue_stack per group (e.g. Central month or Central hour-of-day). Expected hours per group =
    `expected_hours` (or the potential series' hours) falling in that group."""
    base = expected_hours if expected_hours is not None else set(potential)
    groups: dict = {}
    for h in base:
        groups.setdefault(group_of(h), set()).add(h)
    out = {}
    for g, hs in sorted(groups.items()):
        sel = hs if hours is None else hs & hours
        out[g] = revenue_stack(potential, delivered, curtailed, node_price, hub_price, hours=sel,
                               hours_expected=len(hs), min_coverage=min_coverage)
    return out
