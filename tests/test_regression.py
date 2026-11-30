"""Testy regresyjne dla błędów znalezionych w testach systemowych wersji 0.1 (rozdz. 9 raportu)."""
import importlib
import os
import subprocess
import sys
import warnings
from datetime import datetime, timezone
from pathlib import Path

import pytest

from app.domain.orders import NewOrder, ValidationError
from tests.conftest import ORDER

ROOT = Path(__file__).resolve().parents[1]


# BUG-02: czas w historii śledzenia musi mieć strefę czasową (UTC)
def test_tracking_times_are_utc_aware(client, owner_a):
    o = client.post("/api/orders", json=ORDER, headers=owner_a).json()
    hist = client.get(f"/api/tracking/{o['tracking_number']}").json()["history"]
    changed = datetime.fromisoformat(hist[0]["changed_at"].replace("Z", "+00:00"))
    created = datetime.fromisoformat(o["created_at"].replace("Z", "+00:00"))
    assert changed.utcoffset() is not None and changed.utcoffset().total_seconds() == 0
    assert abs((changed - created).total_seconds()) < 1
    listed = client.get("/api/orders", headers=owner_a).json()[0]["created_at"]
    assert datetime.fromisoformat(listed.replace("Z", "+00:00")).utcoffset() is not None


def test_naive_datetime_is_refused(session):
    from app.data.models import OutboxEvent
    session.add(OutboxEvent(tenant_id="firma-a", type="x", payload="{}", created_at=datetime(2026, 1, 1)))
    with pytest.raises(Exception):
        session.flush()


# BUG-03: telefon w typowym zapisie z odstępami lub z prefiksem kraju
@pytest.mark.parametrize("raw", ["600 100 200", "600-100-200", "+48 600 100 200", "0048600100200", " 600100200 "])
def test_phone_is_normalized(raw):
    from app.domain.orders import normalize_phone
    assert normalize_phone(raw) == "600100200"
    NewOrder.from_input("Jan", raw, "30-001", "m", 1.0).validate()


@pytest.mark.parametrize("raw", ["+49 600 100 200", "600 100 20", "600a100200"])
def test_bad_phone_still_rejected(raw):
    with pytest.raises(ValidationError):
        NewOrder.from_input("Jan", raw, "30-001", "M", 1.0).validate()


def test_api_accepts_phone_with_spaces(client, owner_a):
    r = client.post("/api/orders", json={**ORDER, "phone": "600 100 200"}, headers=owner_a)
    assert r.status_code == 201, r.text


# BUG-01 (strona serwera): pobranie przekazane przez API musi zmienić cenę
def test_cod_changes_price(client, owner_a):
    r = client.post("/api/orders", json={**ORDER, "cod_grosze": 4550}, headers=owner_a).json()
    assert r["cod_grosze"] == 4550 and r["price_grosze"] == 2600


# BUG-04: sekret JWT o długości wymaganej dla HS256, bez ostrzeżeń biblioteki
def test_jwt_secret_long_enough_and_no_warning():
    from app.services import auth_service
    assert len(auth_service.SECRET.encode()) >= auth_service.MIN_SECRET_BYTES
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        token = auth_service.issue_token(1, "firma-a", {"owner"})
        assert auth_service.decode_token(token)["tenant"] == "firma-a"


def test_short_secret_from_env_is_refused(monkeypatch):
    from app.services import auth_service
    monkeypatch.setenv("OUTPOST_SECRET", "za-krotki")
    with pytest.raises(RuntimeError):
        auth_service._load_secret()


# BUG-05: import modułu aplikacji nie może tworzyć pliku bazy w bieżącym katalogu
def test_import_has_no_side_effects(tmp_path):
    code = "import app.main"
    env = {**os.environ, "PYTHONPATH": str(ROOT)}
    subprocess.run([sys.executable, "-c", code], cwd=tmp_path, env=env, check=True)
    assert list(tmp_path.glob("*.db")) == []
