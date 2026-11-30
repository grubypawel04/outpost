"""Połączenie z bazą danych. Obecnie SQLite; docelowo PostgreSQL (ten sam kod ORM)."""
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


def make_engine(url: str = "sqlite:///outpost.db"):
    if url == "sqlite://":  # baza w pamięci (testy): jedno połączenie dla wszystkich wątków
        engine = create_engine(url, connect_args={"check_same_thread": False}, poolclass=StaticPool)
    elif url.startswith("sqlite"):
        engine = create_engine(url, connect_args={"check_same_thread": False})
    else:
        engine = create_engine(url)

    if url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _):
            dbapi_conn.execute("PRAGMA foreign_keys = ON")

    return engine


def make_session_factory(engine):
    return sessionmaker(bind=engine, expire_on_commit=False)


def create_schema(engine):
    from . import models  # noqa: F401  (rejestruje tabele)
    Base.metadata.create_all(engine)
