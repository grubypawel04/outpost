"""Dane demonstracyjne: dwie firmy, użytkownicy z rolami i 140 dni syntetycznej historii przesyłek.

Uruchomienie:  python -m scripts.seed      (tworzy plik outpost.db)
Konta testowe (tylko do lokalnego uruchomienia, hasło dla wszystkich: Outpost2026!):
  wlasciciel@szybkikurier.pl  – owner, dispatcher (firma-a)
  dyspozytor@szybkikurier.pl  – dispatcher        (firma-a)
  kurier@szybkikurier.pl      – courier           (firma-a)
  wlasciciel@expressnowa.pl   – owner             (firma-b)
"""
import math
import os
import random
from datetime import date, timedelta

from app.data.database import create_schema, make_engine, make_session_factory
from app.data.models import DailyVolume, Tenant, User
from app.services.auth_service import hash_password

DEMO_PASSWORD = "Outpost2026!"
WEEK = [1.15, 1.10, 1.05, 1.0, 1.12, 0.70, 0.40]  # pon..niedz


def synthetic_history(start: date, days: int, base: float = 1150, seed: int = 7) -> list[tuple[date, int]]:
    rnd = random.Random(seed)
    out = []
    for i in range(days):
        d = start + timedelta(days=i)
        trend = 1 + 0.0008 * i
        value = base * trend * WEEK[d.weekday()] * (1 + rnd.gauss(0, 0.04))
        out.append((d, max(0, round(value))))
    return out


def tenants() -> list[Tenant]:
    common = dict(price_s=1800, price_m=2300, price_l=3200, remote_surcharge=500, cod_surcharge=300,
                  courier_capacity=85, courier_day_cost=310, shortage_cost=9)
    return [
        Tenant(id="firma-a", name="Szybki Kurier Kraków", local_prefixes="30,31,32", couriers_available=15,
               vans_available=12, warehouse_m2=600, **common),
        Tenant(id="firma-b", name="Express Nowa Huta", local_prefixes="31", couriers_available=6,
               vans_available=5, warehouse_m2=200, **common),
    ]


def users() -> list[User]:
    pw = hash_password(DEMO_PASSWORD)
    return [
        User(tenant_id="firma-a", email="wlasciciel@szybkikurier.pl", password_hash=pw, roles="owner,dispatcher"),
        User(tenant_id="firma-a", email="dyspozytor@szybkikurier.pl", password_hash=pw, roles="dispatcher"),
        User(tenant_id="firma-a", email="kurier@szybkikurier.pl", password_hash=pw, roles="courier"),
        User(tenant_id="firma-b", email="wlasciciel@expressnowa.pl", password_hash=pw, roles="owner"),
    ]


def seed(url: str = "sqlite:///outpost.db", history_end: date | None = None):
    engine = make_engine(url)
    create_schema(engine)
    s = make_session_factory(engine)()
    if s.get(Tenant, "firma-a"):
        print("Baza już zawiera dane demonstracyjne.")
        return
    s.add_all(tenants())
    s.flush()
    s.add_all(users())
    end = history_end or date.today() - timedelta(days=1)
    for d, n in synthetic_history(end - timedelta(days=139), 140):
        s.add(DailyVolume(tenant_id="firma-a", day=d, parcels=n))
    s.commit()
    print("Utworzono dane demonstracyjne w", url)


if __name__ == "__main__":
    seed(os.environ.get("OUTPOST_DB", "sqlite:///outpost.db"))
