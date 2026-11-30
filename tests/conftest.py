from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.data.models import DailyVolume, Tenant, User
from app.main import create_app
from scripts.seed import DEMO_PASSWORD, synthetic_history, tenants, users


@pytest.fixture()
def app():
    application = create_app("sqlite://")
    s = application.state.session_factory()
    s.add_all(tenants())
    s.flush()
    s.add_all(users())
    for d, n in synthetic_history(date(2026, 7, 1), 140):
        s.add(DailyVolume(tenant_id="firma-a", day=d, parcels=n))
    s.commit()
    s.close()
    return application


@pytest.fixture()
def client(app):
    return TestClient(app)


@pytest.fixture()
def session(app):
    s = app.state.session_factory()
    yield s
    s.close()


def login(client, email, password=DEMO_PASSWORD):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def owner_a(client):
    return login(client, "wlasciciel@szybkikurier.pl")


@pytest.fixture()
def courier_a(client):
    return login(client, "kurier@szybkikurier.pl")


@pytest.fixture()
def owner_b(client):
    return login(client, "wlasciciel@expressnowa.pl")


ORDER = {"receiver": "Jan Kowalski", "phone": "600100200", "zip": "30-001", "size": "M", "weight_kg": 2.5, "cod_grosze": 0}
