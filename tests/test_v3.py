"""Testy funkcji wersji 0.3: pulpit, filtry zamówień, prognoza do wykresu, ustawienia firmy, routing klienta."""
from datetime import date, timedelta

from app.data.models import DailyVolume
from app.services.planning_service import PlanningService
from tests.conftest import ORDER


def _orders(client, headers, n=5):
    ids = []
    for i in range(n):
        ids.append(client.post("/api/orders", json={**ORDER, "receiver": f"Odbiorca {i}", "zip": "30-00" + str(i)}, headers=headers).json()["id"])
    return ids


def test_dashboard(client, owner_a):
    ids = _orders(client, owner_a, 3)
    client.post(f"/api/orders/{ids[0]}/status", json={"status": "IN_WAREHOUSE"}, headers=owner_a)
    d = client.get("/api/dashboard", headers=owner_a).json()
    assert d["orders_total"] == 3 and d["by_status"] == {"ACCEPTED": 2, "IN_WAREHOUSE": 1}
    assert d["orders_30d"] == 3 and d["revenue_30d_grosze"] == 3 * 2300
    assert d["tomorrow"]["couriers_opt"] > 0 and d["mape_percent"] is not None
    assert len(d["recent"]) == 3 and d["delivery_success_rate"] is None


def test_dashboard_without_history_still_works(client, owner_b):
    d = client.get("/api/dashboard", headers=owner_b).json()
    assert d["tomorrow"] is None and d["orders_total"] == 0


def test_dashboard_forbidden_for_courier(client, courier_a):
    assert client.get("/api/dashboard", headers=courier_a).status_code == 403


def test_order_filters_and_total(client, owner_a):
    ids = _orders(client, owner_a, 5)
    client.post(f"/api/orders/{ids[1]}/status", json={"status": "IN_WAREHOUSE"}, headers=owner_a)
    r = client.get("/api/orders?limit=2&offset=0", headers=owner_a)
    assert r.headers["X-Total-Count"] == "5" and len(r.json()) == 2
    r = client.get("/api/orders?status=IN_WAREHOUSE", headers=owner_a)
    assert r.headers["X-Total-Count"] == "1" and r.json()[0]["id"] == ids[1]
    r = client.get("/api/orders?q=odbiorca 3", headers=owner_a)
    assert [o["receiver"] for o in r.json()] == ["Odbiorca 3"]
    assert client.get("/api/orders?status=ZGUBIONA", headers=owner_a).status_code == 422


def test_order_history_endpoint_and_isolation(client, owner_a, owner_b):
    oid = _orders(client, owner_a, 1)[0]
    client.post(f"/api/orders/{oid}/status", json={"status": "IN_WAREHOUSE"}, headers=owner_a)
    h = client.get(f"/api/orders/{oid}/history", headers=owner_a).json()
    assert [x["status"] for x in h] == ["ACCEPTED", "IN_WAREHOUSE"]
    assert client.get(f"/api/orders/{oid}/history", headers=owner_b).status_code == 404


def test_forecast_chart_data(client, owner_a):
    f = client.get("/api/planning/forecast?days_back=28&horizon=14", headers=owner_a).json()
    assert len(f["history"]) == 28 and len(f["forecast"]) == 14
    assert all(p["low"] <= p["value"] <= p["high"] for p in f["forecast"])
    assert date.fromisoformat(f["forecast"][0]["day"]) >= date.today()


def test_plan_starts_today_when_history_is_old(session):
    svc = PlanningService(session, today=lambda: date(2026, 11, 30))
    plan = svc.plan("firma-a", 14)
    assert plan[0].day == date(2026, 11, 30) and len(plan) == 14


def test_plan_refuses_very_old_history(session):
    svc = PlanningService(session, today=lambda: date(2027, 6, 1))
    try:
        svc.plan("firma-a", 14)
        assert False, "oczekiwano błędu"
    except ValueError as e:
        assert "aktualne dane" in str(e)


def test_settings_read_and_owner_update(client, owner_a, courier_a):
    s = client.get("/api/tenant", headers=owner_a).json()
    assert s["couriers_available"] == 15
    s.update(couriers_available=20, price_m=2500, local_prefixes="30, 31")
    r = client.put("/api/tenant", json=s, headers=owner_a)
    assert r.status_code == 200 and r.json()["local_prefixes"] == "30,31"
    assert client.post("/api/orders/quote", json=ORDER, headers=owner_a).json()["price_grosze"] == 2500
    assert client.put("/api/tenant", json=s, headers=courier_a).status_code == 403


def test_settings_validation(client, owner_a):
    s = client.get("/api/tenant", headers=owner_a).json()
    assert client.put("/api/tenant", json={**s, "local_prefixes": "abc"}, headers=owner_a).status_code == 422
    assert client.put("/api/tenant", json={**s, "price_s": -1}, headers=owner_a).status_code == 422


def test_settings_change_affects_plan(client, owner_a):
    s = client.get("/api/tenant", headers=owner_a).json()
    client.put("/api/tenant", json={**s, "couriers_available": 1, "vans_available": 1}, headers=owner_a)
    days = client.get("/api/planning/plan", headers=owner_a).json()["days"]
    assert all(any("kurierów" in w for w in d["warnings"]) for d in days)


def test_spa_fallback_and_api_404(client):
    assert client.get("/sledzenie/OP-2026-000001-ABCD").status_code == 200
    assert "Outpost" in client.get("/planowanie").text
    assert client.get("/api/nie-ma-takiego").status_code == 404
