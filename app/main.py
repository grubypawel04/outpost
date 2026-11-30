"""Master: punkt startowy aplikacji – składa warstwę danych, serwer API i klienta web.

Uruchomienie:  uvicorn app.main:create_app --factory   (najpierw: python -m scripts.seed)
"""
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.data.database import create_schema, make_engine, make_session_factory
from app.domain.orders import Conflict, DomainError, InvalidTransition, NotFound, ValidationError
from app.server.routers import auth, dashboard, orders, planning

CLIENT_DIR = Path(__file__).parent / "client"


class SpaStaticFiles(StaticFiles):
    """Pliki klienta; nieznana ścieżka (np. /sledzenie/OP-...) zwraca index.html, żeby działał routing w przeglądarce."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code == 404 and not path.startswith("api"):
                return await super().get_response("index.html", scope)
            raise


def create_app(database_url: str | None = None) -> FastAPI:
    app = FastAPI(title="Outpost API", version="0.3.0",
                  description="Platforma SaaS dla lokalnych firm kurierskich – funkcje F1 (zamówienia) i F11 (planowanie zasobów)")
    engine = make_engine(database_url or os.environ.get("OUTPOST_DB", "sqlite:///outpost.db"))
    create_schema(engine)
    app.state.engine = engine
    app.state.session_factory = make_session_factory(engine)

    @app.exception_handler(DomainError)
    def domain_error(_: Request, exc: DomainError):
        if isinstance(exc, ValidationError):
            return JSONResponse({"detail": exc.message, "field": exc.field}, status_code=422)
        code = {NotFound: 404, InvalidTransition: 409, Conflict: 409}.get(type(exc), 400)
        return JSONResponse({"detail": str(exc)}, status_code=code)

    @app.exception_handler(ValueError)
    def value_error(_: Request, exc: ValueError):
        return JSONResponse({"detail": str(exc)}, status_code=422)

    app.include_router(auth.router)
    app.include_router(orders.router)
    app.include_router(planning.router)
    app.include_router(dashboard.router)
    app.mount("/", SpaStaticFiles(directory=CLIENT_DIR, html=True), name="client")
    return app

