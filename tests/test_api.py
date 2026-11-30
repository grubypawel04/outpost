"""Testy API (serwer + baza): logowanie, role, izolacja firm, zamówienia, śledzenie, planowanie."""
from datetime import date, timedelta

from app.data.models import OutboxEvent, StatusHistory
from tests.conftest import ORDER, login


# ----------------------------------------------------------------- logowanie i uprawnienia
def test_login_wrong_password(client):
    r = client.post("/api/auth/login", json={"email": "wlasciciel@szybkikurier.pl", "password": "zle"})
    assert r.status_code == 401


def test_requires_token(client):
    assert client.get("/api/orders").status_code == 401
    assert client.get("/api/orders", headers={"Authorization": "Bearer abc"}).status_code == 401


def test_me(client, owner_a):
    r = client.get("/api/me", headers=owner_a)
    assert r.json()["tenant"] == "firma-a" and "owner" in r.json()["roles"]


def test_courier_cannot_create_order_or_plan(client, courier_a):
    assert client.post("/api/orders", json=ORDER, headers=courier_a).status_code == 403
    assert client.get("/api/planning/plan", headers=courier_a).status_code == 403


# ----------------------------------------------------------------- zamówienia
def test_create_order_and_events(client, owner_a, session):
    r = client.post("/api/orders", json=ORDER, headers=owner_a)
    assert r.status_code == 201, r.text
    o = r.json()
    assert o["price_grosze"] == 2300 and o["status"] == "ACCEPTED"
    assert o["tracking_number"].startswith(f"OP-{date.today().year}-")
    assert session.query(StatusHistory).filter_by(order_id=o["id"]).count() == 1
    assert session.query(OutboxEvent).filter_by(type="order.created").count() == 1


def test_validation_error_is_422_with_field(client, owner_a):
    r = client.post("/api/orders", json={**ORDER, "zip": "3000"}, headers=owner_a)
    assert r.status_code == 422 and r.json()["field"] == "zip"


def test_quote_endpoint(client, owner_a):
    r = client.post("/api/orders/quote", json={**ORDER, "zip": "50-100", "cod_grosze": 1000}, headers=owner_a)
    assert r.json() == {"price_grosze": 3100}


def test_two_tenants_get_unique_numbers(client, owner_a, owner_b):
    a = client.post("/api/orders", json=ORDER, headers=owner_a).json()
    b = client.post("/api/orders", json={**ORDER, "zip": "31-100"}, headers=owner_b).json()
    assert a["tracking_number"] != b["tracking_number"]


def test_tenant_isolation(client, owner_a, owner_b):
    o = client.post("/api/orders", json=ORDER, headers=owner_a).json()
    assert client.get(f"/api/orders/{o['id']}", headers=owner_b).status_code == 404
    assert client.post(f"/api/orders/{o['id']}/status", json={"status": "IN_WAREHOUSE"}, headers=owner_b).status_code == 404
    assert client.get("/api/orders", headers=owner_b).json() == []


def test_status_flow_and_tracking_without_personal_data(client, owner_a, courier_a):
    o = client.post("/api/orders", json=ORDER, headers=owner_a).json()
    for st in ("IN_WAREHOUSE", "OUT_FOR_DELIVERY", "DELIVERED"):
        r = client.post(f"/api/orders/{o['id']}/status", json={"status": st}, headers=courier_a)
        assert r.status_code == 200, r.text
    t = client.get(f"/api/tracking/{o['tracking_number']}")
    assert t.status_code == 200
    body = t.json()
    assert [h["status"] for h in body["history"]] == ["ACCEPTED", "IN_WAREHOUSE", "OUT_FOR_DELIVERY", "DELIVERED"]
    assert "Kowalski" not in t.text and "600100200" not in t.text


def test_invalid_transition_is_409(client, owner_a):
    o = client.post("/api/orders", json=ORDER, headers=owner_a).json()
    r = client.post(f"/api/orders/{o['id']}/status", json={"status": "DELIVERED"}, headers=owner_a)
    assert r.status_code == 409


def test_unknown_status_is_rejected(client, owner_a):
    o = client.post("/api/orders", json=ORDER, headers=owner_a).json()
    r = client.post(f"/api/orders/{o['id']}/status", json={"status": "LOST"}, headers=owner_a)
    assert r.status_code == 422


def test_tracking_unknown_number_is_404(client):
    assert client.get("/api/tracking/OP-2026-000999-XXXX").status_code == 404


def test_failed_order_insert_leaves_no_partial_data(client, owner_a, session, monkeypatch):
    from app.data import repositories

    def broken(self, *a, **k):
        raise RuntimeError("awaria zapisu zdarzenia")
    monkeypatch.setattr(repositories.OutboxRepository, "add", broken)
    try:
        client.post("/api/orders", json=ORDER, headers=owner_a)
    except RuntimeError:
        pass
    assert session.query(StatusHistory).count() == 0
    assert client.get("/api/orders", headers=owner_a).json() == []


# ----------------------------------------------------------------- planowanie
def test_plan_for_14_days(client, owner_a):
    r = client.get("/api/planning/plan", headers=owner_a)
    assert r.status_code == 200, r.text
    days = r.json()["days"]
    assert len(days) == 14
    assert date.fromisoformat(days[0]["day"]) == max(date(2026, 7, 1) + timedelta(days=140), date.today())
    assert all(d["couriers_opt"] >= 0 and d["area_opt"] >= d["area_min"] for d in days)


def test_what_if_increases_resources(client, owner_a):
    base = client.get("/api/planning/plan", headers=owner_a).json()["days"]
    more = client.get("/api/planning/plan?volume_factor=1.3", headers=owner_a).json()["days"]
    assert sum(d["couriers_opt"] for d in more) > sum(d["couriers_opt"] for d in base)
    assert any(d["warnings"] for d in more)


def test_accuracy_endpoint(client, owner_a):
    r = client.get("/api/planning/accuracy", headers=owner_a)
    assert r.status_code == 200 and 0 <= r.json()["mape_percent"] < 15


def test_plan_without_history_is_422(client, owner_b):
    r = client.get("/api/planning/plan", headers=owner_b)
    assert r.status_code == 422


def test_import_csv_header_errors_and_overwrite(client, owner_b):
    text = "data;liczba\n2026-01-01;100\nzly;wiersz\n2026-01-02;-5\n2026-01-01;120\n"
    r = client.post("/api/planning/history", json={"csv": text}, headers=owner_b)
    assert r.json() == {"saved": 2, "overwritten": 1, "rejected_rows": [3, 4]}


def test_gap_in_history_is_reported(client, owner_b):
    rows = [f"{date(2026, 1, 1) + timedelta(days=i)};{500 + i % 7 * 20}" for i in range(70) if i != 30]
    client.post("/api/planning/history", json={"csv": "\n".join(rows)}, headers=owner_b)
    r = client.get("/api/planning/plan", headers=owner_b)
    assert r.status_code == 422 and "luka" in r.json()["detail"]


def test_cost_curve(client, owner_a):
    r = client.get("/api/planning/cost-curve?demand=1200&sigma=150", headers=owner_a)
    costs = {p["couriers"]: round(p["expected_cost"]) for p in r.json()}
    assert costs[15] == 4917 and min(costs, key=costs.get) == 15


def test_client_page_is_served(client):
    r = client.get("/")
    assert r.status_code == 200 and "Outpost" in r.text
