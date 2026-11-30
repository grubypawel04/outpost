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
from datetime import date, datetime, timedelta, timezone

from app.data.database import create_schema, make_engine, make_session_factory
from app.data.models import DailyVolume, Order, StatusHistory, Tenant, User
from app.domain.orders import tracking_number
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


WOMEN = ["Anna", "Katarzyna", "Magdalena", "Agnieszka", "Joanna", "Aleksandra", "Natalia", "Zofia", "Julia", "Monika"]
MEN = ["Piotr", "Tomasz", "Michał", "Krzysztof", "Paweł", "Marcin", "Jakub", "Bartosz", "Kamil", "Łukasz"]
SURNAMES = [("Nowak", "Nowak"), ("Kowalski", "Kowalska"), ("Wiśniewski", "Wiśniewska"), ("Lewandowski", "Lewandowska"),
            ("Zieliński", "Zielińska"), ("Szymański", "Szymańska"), ("Woźniak", "Woźniak"), ("Dąbrowski", "Dąbrowska"),
            ("Kozłowski", "Kozłowska"), ("Jankowski", "Jankowska"), ("Mazur", "Mazur"), ("Krawczyk", "Krawczyk")]
SHOPS = ["Księgarnia Pod Wawelem", "Apteka Zdrowie", "Sklep Rowerowy Kadencja", "Herbaciarnia Liść", "EkoSpiżarnia",
         "Pracownia Ceramiki Glina", "Kwiaciarnia Bukiet", "Elektro-Max"]
FLOW = ["ACCEPTED", "IN_WAREHOUSE", "OUT_FOR_DELIVERY", "DELIVERED"]


def demo_orders(tenant_id: str, count: int, seed_: int = 11) -> list[Order]:
    """Zamówienia z ostatnich 10 dni w realistycznych statusach (starsze częściej doręczone)."""
    rnd = random.Random(seed_)
    now = datetime.now(timezone.utc)
    prices = {"S": 1800, "M": 2300, "L": 3200}
    out = []
    for i in range(count):
        created = now - timedelta(days=rnd.uniform(0, 10) * (i / count) ** 0.6 + 0.02, minutes=rnd.randint(0, 50))
        age_h = (now - created).total_seconds() / 3600
        steps = min(4, 1 + int(age_h // 9))
        path = FLOW[:steps]
        if steps == 4 and rnd.random() < 0.08:
            path = FLOW[:3] + ["FAILED"] + (["RETURNED"] if rnd.random() < 0.5 else [])
        size = rnd.choice("SSMMMML")
        zip_ = rnd.choice(["30", "31", "31", "32", "34", "41"]) + f"-{rnd.randint(1, 999):03d}"
        cod = rnd.choice([0, 0, 0, 4990, 12900, 8550])
        price = prices[size] + (0 if zip_[:2] in ("30", "31", "32") else 500) + (300 if cod else 0)
        male, female = rnd.choice(SURNAMES)
        person = f"{rnd.choice(MEN)} {male}" if rnd.random() < 0.5 else f"{rnd.choice(WOMEN)} {female}"
        receiver = rnd.choice(SHOPS) if rnd.random() < 0.25 else person
        o = Order(tenant_id=tenant_id, tracking_number=f"TMP-{tenant_id}-{i}", receiver=receiver,
                  phone=f"{rnd.randint(500, 799)}{rnd.randint(100000, 999999)}", zip=zip_, size=size,
                  weight_kg=round(rnd.uniform(0.3, 18), 1), cod_grosze=cod, price_grosze=price,
                  status=path[-1], created_at=created)
        o._path = [(st, created + timedelta(hours=7 * k + rnd.uniform(0, 2))) for k, st in enumerate(path)]
        out.append(o)
    return out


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
    for d, n in synthetic_history(end - timedelta(days=139), 140, base=1020):
        s.add(DailyVolume(tenant_id="firma-a", day=d, parcels=n))
    for tenant_id, count in (("firma-a", 64), ("firma-b", 12)):
        for o in sorted(demo_orders(tenant_id, count, 11 if tenant_id == "firma-a" else 5), key=lambda x: x.created_at):
            path = o._path
            s.add(o)
            s.flush()
            o.tracking_number = tracking_number(o.created_at.year, o.id)
            for st, at in path:
                s.add(StatusHistory(order_id=o.id, status=st, changed_at=min(at, datetime.now(timezone.utc))))
    s.commit()
    print("Utworzono dane demonstracyjne w", url)


if __name__ == "__main__":
    seed(os.environ.get("OUTPOST_DB", "sqlite:///outpost.db"))
