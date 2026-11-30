"""Pulpit firmy i ustawienia firmy (cennik, zasoby, parametry planowania)."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.data.repositories import OrderRepository, TenantRepository
from app.domain.orders import NotFound
from app.server.contracts import DashboardOut, OrderOut, TenantSettings, TomorrowOut
from app.server.deps import CurrentUser, get_session, require_roles
from app.services.planning_service import PlanningService

router = APIRouter(prefix="/api", tags=["pulpit i ustawienia"])
VIEW_ROLES = ("owner", "dispatcher", "customer_service", "warehouse")


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(user: CurrentUser = Depends(require_roles(*VIEW_ROLES)), s: Session = Depends(get_session)):
    tenant = TenantRepository(s).get(user.tenant)
    orders = OrderRepository(s)
    by_status = orders.status_counts(user.tenant)
    n30, revenue30, cod30 = orders.sums_since(user.tenant, datetime.now(timezone.utc) - timedelta(days=30))
    finished = by_status.get("DELIVERED", 0) + by_status.get("FAILED", 0) + by_status.get("RETURNED", 0)
    success = round(100 * by_status.get("DELIVERED", 0) / finished, 1) if finished else None

    tomorrow, warn_days, mape = None, 0, None
    planning = PlanningService(s)
    try:
        days = planning.plan(user.tenant, 14)
        d0 = days[0]
        tomorrow = TomorrowOut(day=d0.day, forecast=round(d0.forecast, 1), couriers_min=d0.plan.couriers_min,
                               couriers_opt=d0.plan.couriers_opt, vans_opt=d0.plan.vans_opt,
                               area_opt=d0.plan.area_opt, warnings=d0.plan.warnings)
        warn_days = sum(1 for d in days if d.plan.warnings)
        mape = round(planning.backtest(user.tenant, 4), 2)
    except ValueError:
        pass  # za mało historii lub luka w danych – pulpit pokazuje resztę informacji

    return DashboardOut(
        tenant_name=tenant.name, orders_total=sum(by_status.values()), by_status=by_status,
        orders_30d=n30, revenue_30d_grosze=revenue30, cod_30d_grosze=cod30, delivery_success_rate=success,
        couriers_available=tenant.couriers_available, vans_available=tenant.vans_available,
        warehouse_m2=tenant.warehouse_m2, tomorrow=tomorrow, days_with_warnings=warn_days, mape_percent=mape,
        recent=[OrderOut.model_validate(o) for o in orders.list(user.tenant, limit=6)])


@router.get("/tenant", response_model=TenantSettings)
def get_settings(user: CurrentUser = Depends(require_roles(*VIEW_ROLES)), s: Session = Depends(get_session)):
    t = TenantRepository(s).get(user.tenant)
    if t is None:
        raise NotFound(user.tenant)
    return t


@router.put("/tenant", response_model=TenantSettings)
def update_settings(body: TenantSettings, user: CurrentUser = Depends(require_roles("owner")),
                    s: Session = Depends(get_session)):
    t = TenantRepository(s).get(user.tenant)
    if t is None:
        raise NotFound(user.tenant)
    data = body.model_dump()
    data["local_prefixes"] = ",".join(p.strip() for p in data["local_prefixes"].split(","))
    for k, v in data.items():
        setattr(t, k, v)
    s.commit()
    return t
