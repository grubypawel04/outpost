"""Data.Models: tabele bazy danych (SQLAlchemy ORM).

Każda tabela biznesowa ma tenant_id (firma kurierska-dzierżawca). Kwoty są w groszach.
"""
from datetime import date, datetime, timezone

from sqlalchemy import CheckConstraint, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.types import TypeDecorator
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class UTCDateTime(TypeDecorator):
    """Znacznik czasu przechowywany jako UTC i zawsze zwracany ze strefą UTC.

    SQLite nie przechowuje strefy czasowej; bez tej klasy odczytany czas był „naiwny”
    i klient interpretował go jako czas lokalny (BUG-02)."""
    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("znacznik czasu musi mieć strefę czasową")
        return value.astimezone(timezone.utc).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        return None if value is None else value.replace(tzinfo=timezone.utc)


class Tenant(Base):
    """Firma kurierska korzystająca z platformy: cennik i zasoby."""
    __tablename__ = "tenants"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    # cennik (grosze)
    price_s: Mapped[int] = mapped_column(Integer)
    price_m: Mapped[int] = mapped_column(Integer)
    price_l: Mapped[int] = mapped_column(Integer)
    local_prefixes: Mapped[str] = mapped_column(String(200))  # np. "30,31,32"
    remote_surcharge: Mapped[int] = mapped_column(Integer)
    cod_surcharge: Mapped[int] = mapped_column(Integer)
    # zasoby firmy i parametry planowania
    couriers_available: Mapped[int] = mapped_column(Integer)
    vans_available: Mapped[int] = mapped_column(Integer)
    warehouse_m2: Mapped[float] = mapped_column(Float)
    courier_capacity: Mapped[int] = mapped_column(Integer, default=85)
    courier_day_cost: Mapped[float] = mapped_column(Float, default=310)
    shortage_cost: Mapped[float] = mapped_column(Float, default=9)

    users: Mapped[list["User"]] = relationship(back_populates="tenant")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"))
    email: Mapped[str] = mapped_column(String(120), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    roles: Mapped[str] = mapped_column(String(200))  # np. "owner,dispatcher"

    tenant: Mapped[Tenant] = relationship(back_populates="users")

    def role_set(self) -> set[str]:
        return {r.strip() for r in self.roles.split(",") if r.strip()}


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("size IN ('S','M','L')", name="ck_orders_size"),
        Index("ix_orders_tenant_created", "tenant_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True)
    tracking_number: Mapped[str] = mapped_column(String(40), unique=True)
    receiver: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(9))
    zip: Mapped[str] = mapped_column(String(6))
    size: Mapped[str] = mapped_column(String(1))
    weight_kg: Mapped[float] = mapped_column(Float)
    cod_grosze: Mapped[int] = mapped_column(Integer, default=0)
    price_grosze: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)

    history: Mapped[list["StatusHistory"]] = relationship(back_populates="order", order_by="StatusHistory.id")


class StatusHistory(Base):
    __tablename__ = "status_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    status: Mapped[str] = mapped_column(String(20))
    changed_at: Mapped[datetime] = mapped_column(UTCDateTime)

    order: Mapped[Order] = relationship(back_populates="history")


class DailyVolume(Base):
    """Dzienna liczba przesyłek firmy: szereg czasowy do prognozy."""
    __tablename__ = "daily_volume"
    __table_args__ = (CheckConstraint("parcels >= 0", name="ck_volume_nonneg"),)

    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id"), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    parcels: Mapped[int] = mapped_column(Integer)


class OutboxEvent(Base):
    """Zdarzenia zapisywane w tej samej transakcji co dane (wzorzec outbox)."""
    __tablename__ = "outbox"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[str] = mapped_column(String(40))
    type: Mapped[str] = mapped_column(String(60))
    payload: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime)
    published_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
