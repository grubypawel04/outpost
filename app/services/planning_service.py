"""Przypadki użycia planowania (F11): import historii, prognoza i plan zasobów na kolejne dni."""
import csv
import io
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.data.repositories import TenantRepository, VolumeRepository
from app.domain.forecast import MIN_DAYS, forecast, mape
from app.domain.orders import NotFound
from app.domain.resources import Available, ResourceParams, ResourcePlan, expected_cost, plan_day


@dataclass
class ImportResult:
    saved: int
    overwritten: int
    rejected_rows: list[int]


@dataclass
class DayPlan:
    day: date
    forecast: float
    plan: ResourcePlan


class PlanningService:
    def __init__(self, session: Session, today=date.today):
        self.s = session
        self.today = today
        self.volumes = VolumeRepository(session)
        self.tenants = TenantRepository(session)

    def import_csv(self, tenant_id: str, text: str) -> ImportResult:
        """Wczytuje wiersze 'RRRR-MM-DD;liczba'. Pierwszy wiersz może być nagłówkiem."""
        saved = overwritten = 0
        rejected = []
        for number, row in enumerate(csv.reader(io.StringIO(text), delimiter=";"), 1):
            if not row or not "".join(row).strip():
                continue
            try:
                day, parcels = date.fromisoformat(row[0].strip()), int(row[1])
                if parcels < 0:
                    raise ValueError("liczba ujemna")
            except (ValueError, IndexError):
                if number == 1:
                    continue  # nagłówek
                rejected.append(number)
                continue
            overwritten += self.volumes.upsert(tenant_id, day, parcels)
            saved += 1
        self.s.commit()
        return ImportResult(saved, overwritten, rejected)

    def _params(self, tenant_id: str) -> tuple[ResourceParams, Available]:
        t = self.tenants.get(tenant_id)
        if t is None:
            raise NotFound(f"firma {tenant_id}")
        p = ResourceParams(capacity=t.courier_capacity, courier_day_cost=t.courier_day_cost, shortage_cost=t.shortage_cost)
        return p, Available(t.couriers_available, t.vans_available, t.warehouse_m2)

    def _series(self, tenant_id: str) -> tuple[list[date], list[int]]:
        rows = self.volumes.series(tenant_id)
        days = [r.day for r in rows]
        for prev, cur in zip(days, days[1:]):
            if cur - prev != timedelta(days=1):
                raise ValueError(f"luka w historii między {prev} a {cur}; brakujący dzień zaimportuj z wartością 0")
        return days, [r.parcels for r in rows]

    MAX_STALE_DAYS = 60

    def _future(self, days: list[date], values: list[int], horizon: int):
        """Prognoza na `horizon` dni od dziś (lub od dnia po ostatniej historii, jeśli historia sięga dalej)."""
        if len(values) < MIN_DAYS:
            raise ValueError(f"wymagane co najmniej {MIN_DAYS} dni historii przesyłek, jest {len(values)}")
        start = max(days[-1] + timedelta(days=1), self.today())
        skip = (start - days[-1]).days - 1
        if skip > self.MAX_STALE_DAYS:
            raise ValueError(f"historia przesyłek kończy się {days[-1]} – zaimportuj aktualne dane, aby planować od dziś")
        f = forecast(values, horizon + skip)
        return f, [(days[-1] + timedelta(days=skip + i), v) for i, v in enumerate(f.values[skip:], 1)]

    def plan(self, tenant_id: str, horizon: int = 14, volume_factor: float = 1.0) -> list[DayPlan]:
        """Plan zasobów od dziś; volume_factor ≠ 1 to symulacja „co jeśli” (np. 1.2 = +20% wolumenu)."""
        p, available = self._params(tenant_id)
        days, values = self._series(tenant_id)
        f, future = self._future(days, values, horizon)
        return [DayPlan(d, v * volume_factor, plan_day(v * volume_factor, f.sigma * volume_factor, p, available))
                for d, v in future]

    def forecast_view(self, tenant_id: str, days_back: int = 56, horizon: int = 14, volume_factor: float = 1.0) -> dict:
        """Historia ostatnich dni i prognoza z przedziałem 80% (±1,28·σ) – dane do wykresu."""
        days, values = self._series(tenant_id)
        f, future = self._future(days, values, horizon)
        hist = [{"day": d, "parcels": v} for d, v in zip(days[-days_back:], values[-days_back:])]
        fc = [{"day": d, "value": v * volume_factor,
               "low": max(0.0, (v - 1.28 * f.sigma) * volume_factor), "high": (v + 1.28 * f.sigma) * volume_factor}
              for d, v in future]
        return {"history": hist, "forecast": fc, "sigma": f.sigma, "params": f.params}

    def backtest(self, tenant_id: str, weeks: int = 4) -> float:
        """MAPE prognozy na ostatnie `weeks` tygodni, liczonej z wcześniejszej historii."""
        _, values = self._series(tenant_id)
        h = 7 * weeks
        f = forecast(values[:-h], h)
        return mape(values[-h:], f.values)

    def cost_curve(self, tenant_id: str, demand: float, sigma: float, around: int = 2) -> list[tuple[int, float]]:
        p, _ = self._params(tenant_id)
        n0 = round(demand / p.capacity)
        return [(n, expected_cost(n, demand, sigma, p)) for n in range(max(0, n0 - around), n0 + around + 1)]
