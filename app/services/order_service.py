"""Przypadki użycia zamówień (F1). Dane i zdarzenie zapisywane są w jednej transakcji (outbox)."""
from datetime import datetime, timezone
from typing import Callable

from sqlalchemy.orm import Session

from app.data.models import Order, Tenant
from app.data.repositories import OrderRepository, OutboxRepository, TenantRepository
from app.domain.orders import (Conflict, NewOrder, NotFound, PriceList, Status, check_transition,
                               tracking_number)


def price_list_of(t: Tenant) -> PriceList:
    return PriceList(base={"S": t.price_s, "M": t.price_m, "L": t.price_l},
                     local_prefixes=tuple(p.strip() for p in t.local_prefixes.split(",") if p.strip()),
                     remote_surcharge=t.remote_surcharge, cod_surcharge=t.cod_surcharge)


class OrderService:
    def __init__(self, session: Session, clock: Callable[[], datetime] = lambda: datetime.now(timezone.utc)):
        self.s = session
        self.orders = OrderRepository(session)
        self.outbox = OutboxRepository(session)
        self.tenants = TenantRepository(session)
        self.clock = clock

    def _tenant(self, tenant_id: str) -> Tenant:
        t = self.tenants.get(tenant_id)
        if t is None:
            raise NotFound(f"firma {tenant_id}")
        return t

    def quote(self, tenant_id: str, order: NewOrder) -> int:
        order.validate()
        return price_list_of(self._tenant(tenant_id)).quote(order)

    def create(self, tenant_id: str, order: NewOrder) -> Order:
        price = self.quote(tenant_id, order)
        now = self.clock()
        with self.s.begin_nested() if self.s.in_transaction() else self.s.begin():
            o = self.orders.add(Order(
                tenant_id=tenant_id, tracking_number=f"TMP-{now.timestamp()}", receiver=order.receiver.strip(),
                phone=order.phone, zip=order.zip, size=order.size, weight_kg=order.weight_kg,
                cod_grosze=order.cod_grosze, price_grosze=price, status=Status.ACCEPTED.value, created_at=now))
            o.tracking_number = tracking_number(now.year, o.id)
            self.orders.add_history(o.id, Status.ACCEPTED.value, now)
            self.outbox.add(tenant_id, "order.created", {"orderId": o.id, "number": o.tracking_number}, now)
        self.s.commit()
        return o

    def get(self, tenant_id: str, order_id: int) -> Order:
        o = self.orders.get(tenant_id, order_id)
        if o is None:
            raise NotFound(f"zamówienie {order_id}")
        return o

    def list(self, tenant_id: str, limit: int = 100, offset: int = 0, status: str | None = None,
             text: str | None = None) -> tuple[list[Order], int]:
        if status:
            Status(status)  # nieznany status -> ValueError (422)
        return (self.orders.list(tenant_id, limit, offset, status, text),
                self.orders.count(tenant_id, status, text))

    def history(self, tenant_id: str, order_id: int):
        self.get(tenant_id, order_id)
        return self.orders.history(order_id)

    def change_status(self, tenant_id: str, order_id: int, new: str) -> Order:
        o = self.get(tenant_id, order_id)
        old = o.status
        new_status = check_transition(old, new)
        now = self.clock()
        if not self.orders.set_status_if(tenant_id, order_id, old, new_status.value):
            self.s.rollback()
            raise Conflict("status zmienił się w międzyczasie, odśwież dane")
        self.orders.add_history(order_id, new_status.value, now)
        self.outbox.add(tenant_id, "order.status_changed", {"orderId": order_id, "status": new_status.value}, now)
        self.s.commit()
        self.s.refresh(o)
        return o

    def track(self, number: str) -> tuple[Order, list]:
        """Śledzenie publiczne: zwraca tylko numer, status i historię (bez danych osobowych)."""
        o = self.orders.by_tracking_number(number)
        if o is None:
            raise NotFound(number)
        return o, self.orders.history(o.id)
