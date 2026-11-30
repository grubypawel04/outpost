"""Endpointy prognoz i planowania zasobów (F11)."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.server.contracts import CostPoint, DayPlanOut, ForecastOut, ImportIn, ImportOut, PlanOut
from app.server.deps import CurrentUser, get_session, require_roles
from app.services.planning_service import PlanningService

router = APIRouter(prefix="/api/planning", tags=["planowanie"])
PLAN_ROLES = ("owner", "dispatcher")


@router.post("/history", response_model=ImportOut)
def import_history(body: ImportIn, user: CurrentUser = Depends(require_roles(*PLAN_ROLES)), s: Session = Depends(get_session)):
    r = PlanningService(s).import_csv(user.tenant, body.csv)
    return ImportOut(saved=r.saved, overwritten=r.overwritten, rejected_rows=r.rejected_rows)


@router.get("/plan", response_model=PlanOut)
def plan(horizon: int = Query(14, ge=1, le=28), volume_factor: float = Query(1.0, gt=0, le=3),
         user: CurrentUser = Depends(require_roles(*PLAN_ROLES)), s: Session = Depends(get_session)):
    days = PlanningService(s).plan(user.tenant, horizon, volume_factor)
    return PlanOut(volume_factor=volume_factor, days=[
        DayPlanOut(day=d.day, forecast=round(d.forecast, 1), couriers_min=d.plan.couriers_min,
                   couriers_opt=d.plan.couriers_opt, vans_min=d.plan.vans_min, vans_opt=d.plan.vans_opt,
                   area_min=d.plan.area_min, area_opt=d.plan.area_opt, warnings=d.plan.warnings) for d in days])


@router.get("/forecast", response_model=ForecastOut)
def forecast_chart(days_back: int = Query(56, ge=7, le=365), horizon: int = Query(14, ge=1, le=28),
                   volume_factor: float = Query(1.0, gt=0, le=3),
                   user: CurrentUser = Depends(require_roles(*PLAN_ROLES)), s: Session = Depends(get_session)):
    return PlanningService(s).forecast_view(user.tenant, days_back, horizon, volume_factor)


@router.get("/accuracy")
def accuracy(weeks: int = Query(4, ge=1, le=8), user: CurrentUser = Depends(require_roles(*PLAN_ROLES)),
             s: Session = Depends(get_session)):
    return {"weeks": weeks, "mape_percent": round(PlanningService(s).backtest(user.tenant, weeks), 2)}


@router.get("/cost-curve", response_model=list[CostPoint])
def cost_curve(demand: float = Query(gt=0), sigma: float = Query(ge=0),
               user: CurrentUser = Depends(require_roles(*PLAN_ROLES)), s: Session = Depends(get_session)):
    return [CostPoint(couriers=n, expected_cost=round(c, 2)) for n, c in PlanningService(s).cost_curve(user.tenant, demand, sigma)]
