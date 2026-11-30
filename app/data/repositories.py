"""Repozytoria: jedyne miejsce z zapytaniami do bazy. Każde zapytanie firmowe filtruje po tenant_id."""
import json
from datetime import date, datetime

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from .models import DailyVolume, Order, OutboxEvent, StatusHistory, Tenant, User


class TenantRepository:
    def __init__(self, session: Session):
        self.s = session

    def get(self, tenant_id: str) -> Tenant | None:
        return self.s.get(Tenant, tenant_id)


class UserRepository:
    def __init__(self, session: Session):
        self.s = session

    def by_email(self, email: str) -> User | None:
        return self.s.scalar(select(User).where(User.email == email))

    def get(self, user_id: int) -> User | None:
        return self.s.get(User, user_id)


class OrderRepository:
    def __init__(self, session: Session):
        self.s = session

    def add(self, order: Order) -> Order:
        self.s.add(order)
        self.s.flush()  # nadaje order.id
        return order

    def get(self, tenant_id: str, order_id: int) -> Order | None:
        return self.s.scalar(select(Order).where(Order.tenant_id == tenant_id, Order.id == order_id))

    def _filtered(self, tenant_id: str, status: str | None = None, text: str | None = None):
        q = select(Order).where(Order.tenant_id == tenant_id)
        if status:
            q = q.where(Order.status == status)
        if text:
            like = f"%{text.strip()}%"
            q = q.where(or_(Order.tracking_number.ilike(like), Order.receiver.ilike(like), Order.zip.ilike(like)))
        return q

    def list(self, tenant_id: str, limit: int = 100, offset: int = 0, status: str | None = None,
             text: str | None = None) -> list[Order]:
        q = self._filtered(tenant_id, status, text).order_by(Order.id.desc()).limit(limit).offset(offset)
        return list(self.s.scalars(q))

    def count(self, tenant_id: str, status: str | None = None, text: str | None = None) -> int:
        sub = self._filtered(tenant_id, status, text).subquery()
        return self.s.scalar(select(func.count()).select_from(sub)) or 0

    def status_counts(self, tenant_id: str) -> dict[str, int]:
        rows = self.s.execute(select(Order.status, func.count()).where(Order.tenant_id == tenant_id).group_by(Order.status))
        return {s: n for s, n in rows}

    def sums_since(self, tenant_id: str, since: datetime) -> tuple[int, int, int]:
        """(liczba zamówień, suma cen, suma pobrań) od podanej chwili."""
        n, price, cod = self.s.execute(
            select(func.count(), func.coalesce(func.sum(Order.price_grosze), 0), func.coalesce(func.sum(Order.cod_grosze), 0))
            .where(Order.tenant_id == tenant_id, Order.created_at >= since)).one()
        return int(n), int(price), int(cod)

    def by_tracking_number(self, number: str) -> Order | None:
        return self.s.scalar(select(Order).where(Order.tracking_number == number))

    def set_status_if(self, tenant_id: str, order_id: int, old: str, new: str) -> bool:
        """Zmienia status tylko wtedy, gdy nadal jest równy `old` (blokada optymistyczna)."""
        res = self.s.execute(
            update(Order)
            .where(Order.tenant_id == tenant_id, Order.id == order_id, Order.status == old)
            .values(status=new))
        return res.rowcount == 1

    def add_history(self, order_id: int, status: str, at: datetime):
        self.s.add(StatusHistory(order_id=order_id, status=status, changed_at=at))

    def history(self, order_id: int) -> list[StatusHistory]:
        q = select(StatusHistory).where(StatusHistory.order_id == order_id).order_by(StatusHistory.id)
        return list(self.s.scalars(q))


class OutboxRepository:
    def __init__(self, session: Session):
        self.s = session

    def add(self, tenant_id: str, type_: str, payload: dict, at: datetime):
        self.s.add(OutboxEvent(tenant_id=tenant_id, type=type_, payload=json.dumps(payload), created_at=at))

    def pending(self) -> list[OutboxEvent]:
        return list(self.s.scalars(select(OutboxEvent).where(OutboxEvent.published_at.is_(None))))


class VolumeRepository:
    def __init__(self, session: Session):
        self.s = session

    def upsert(self, tenant_id: str, day: date, parcels: int) -> bool:
        """Zapisuje liczbę przesyłek dnia. Zwraca True, gdy nadpisano istniejący dzień."""
        row = self.s.get(DailyVolume, (tenant_id, day))
        if row is None:
            self.s.add(DailyVolume(tenant_id=tenant_id, day=day, parcels=parcels))
            return False
        row.parcels = parcels
        return True

    def series(self, tenant_id: str) -> list[DailyVolume]:
        q = select(DailyVolume).where(DailyVolume.tenant_id == tenant_id).order_by(DailyVolume.day)
        return list(self.s.scalars(q))
