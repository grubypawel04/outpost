"""Testy logiki domenowej: walidacja, wycena, statusy, prognoza i zasoby."""
import math
from statistics import NormalDist

import pytest

from app.domain.forecast import MIN_DAYS, forecast, mape
from app.domain.orders import (InvalidTransition, NewOrder, PriceList, ValidationError, check_transition,
                               tracking_number)
from app.domain.resources import Available, ResourceParams, couriers, expected_cost, plan_day, warehouse_area

PL = PriceList({"S": 1800, "M": 2300, "L": 3200}, ("30", "31"), 500, 300)


def order(**kw):
    base = dict(receiver="Jan", phone="600100200", zip="30-001", size="M", weight_kg=2.0, cod_grosze=0)
    base.update(kw)
    return NewOrder(**base)


# ----------------------------------------------------------------- walidacja i wycena
@pytest.mark.parametrize("field,value", [
    ("receiver", "   "), ("phone", "60010020"), ("phone", "600100200\n"), ("phone", "६००१००२००"),
    ("zip", "30001"), ("zip", "30-001\n"), ("size", "XL"), ("weight_kg", 0.05), ("weight_kg", 31),
    ("weight_kg", float("nan")), ("cod_grosze", -1)])
def test_invalid_order_is_rejected(field, value):
    with pytest.raises(ValidationError) as e:
        order(**{field: value}).validate()
    assert e.value.field == field


def test_valid_order_passes():
    order().validate()


@pytest.mark.parametrize("kw,expected", [
    ({}, 2300), ({"zip": "34-100"}, 2800), ({"cod_grosze": 5000}, 2600), ({"size": "L", "zip": "40-001", "cod_grosze": 1}, 4000)])
def test_quote(kw, expected):
    assert PL.quote(order(**kw)) == expected


def test_tracking_number_has_random_part():
    a, b = tracking_number(2026, 1), tracking_number(2026, 1)
    assert a.startswith("OP-2026-000001-") and len(a) == len("OP-2026-000001-ABCD")
    assert a != b or tracking_number(2026, 1) != a  # część losowa


def test_transitions():
    assert check_transition("ACCEPTED", "IN_WAREHOUSE").value == "IN_WAREHOUSE"
    with pytest.raises(InvalidTransition):
        check_transition("ACCEPTED", "DELIVERED")
    with pytest.raises(InvalidTransition):
        check_transition("DELIVERED", "RETURNED")


# ----------------------------------------------------------------- prognoza
def weekly(n, base=1000.0, amp=300.0, slope=0.0):
    return [base + slope * t + amp * math.sin(2 * math.pi * t / 7) for t in range(n)]


def test_forecast_requires_history():
    with pytest.raises(ValueError):
        forecast(weekly(MIN_DAYS - 1))


def test_forecast_reproduces_weekly_pattern():
    series = weekly(84)
    f = forecast(series[:70], 14)
    assert mape(series[70:], f.values) < 2.0


def test_forecast_follows_trend():
    series = weekly(84, slope=5)
    f = forecast(series[:70], 14)
    assert mape(series[70:], f.values) < 5.0


def test_forecast_is_not_negative():
    series = [max(0.0, 600 - 12 * t) for t in range(70)]
    assert min(forecast(series, 14).values) >= 0


def test_mape_skips_zero_days_and_rejects_all_zero():
    assert mape([0, 100], [5, 110]) == pytest.approx(10.0)
    with pytest.raises(ValueError):
        mape([0, 0], [1, 1])


# ----------------------------------------------------------------- zasoby
def brute_force_cost(n, demand, sigma, p):
    """Niezależne obliczenie: całkowanie numeryczne E[max(0, D - c·n)] metodą trapezów."""
    nd = NormalDist(demand, sigma)
    lo, hi, steps = demand - 8 * sigma, demand + 8 * sigma, 4000
    h = (hi - lo) / steps
    total = 0.0
    for i in range(steps + 1):
        x = lo + i * h
        w = 0.5 if i in (0, steps) else 1.0
        total += w * max(0.0, x - n * p.capacity) * nd.pdf(x)
    return n * p.courier_day_cost + p.shortage_cost * total * h


@pytest.mark.parametrize("demand,sigma,shortage", [(1200, 150, 9), (1200, 150, 20), (600, 90, 6), (2100, 300, 12), (85, 5, 9)])
def test_optimum_matches_brute_force(demand, sigma, shortage):
    p = ResourceParams(shortage_cost=shortage)
    _, n_opt = couriers(demand, sigma, p)
    best = min(range(0, 60), key=lambda n: brute_force_cost(n, demand, sigma, p))
    assert n_opt == best


def test_expected_cost_matches_brute_force():
    p = ResourceParams()
    for n in range(12, 18):
        assert expected_cost(n, 1200, 150, p) == pytest.approx(brute_force_cost(n, 1200, 150, p), rel=1e-4)


def test_reference_example():
    p = ResourceParams()
    assert [round(expected_cost(n, 1200, 150, p)) for n in range(13, 18)] == [5101, 4925, 4917, 5059, 5299]
    plan = plan_day(1200, 150, p, Available(15, 12, 600))
    assert (plan.couriers_min, plan.couriers_opt, plan.vans_min, plan.vans_opt) == (15, 15, 12, 12)
    assert plan.route_fits_van and plan.warnings == []


def test_zero_sigma_and_zero_demand():
    assert couriers(850, 0) == (10, 10)
    assert couriers(0, 0) == (0, 0)


def test_warnings_when_resources_missing():
    plan = plan_day(1500, 150, ResourceParams(), Available(15, 12, 300))
    text = " ".join(plan.warnings)
    assert "kurierów" in text and "aut" in text and "magazyn" in text


def test_warehouse_area_grows_with_demand():
    assert warehouse_area(2000) > warehouse_area(1000) > warehouse_area(0) > 0
