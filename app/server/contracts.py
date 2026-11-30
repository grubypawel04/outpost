"""Server.Contracts: obiekty DTO wymieniane przez API (Pydantic). Oddzielają model bazy od formatu API."""
from datetime import date, datetime

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    tenant: str
    roles: list[str]


class MeResponse(BaseModel):
    email: str
    tenant: str
    tenant_name: str
    roles: list[str]


class OrderIn(BaseModel):
    receiver: str = Field(max_length=120)
    phone: str
    zip: str
    size: str
    weight_kg: float
    cod_grosze: int = 0


class QuoteOut(BaseModel):
    price_grosze: int


class OrderOut(BaseModel):
    id: int
    tracking_number: str
    receiver: str
    zip: str
    size: str
    weight_kg: float
    cod_grosze: int
    price_grosze: int
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class StatusChangeIn(BaseModel):
    status: str


class HistoryItem(BaseModel):
    status: str
    changed_at: datetime

    model_config = {"from_attributes": True}


class TrackingOut(BaseModel):
    """Publiczne śledzenie – celowo bez danych odbiorcy."""
    tracking_number: str
    status: str
    history: list[HistoryItem]


class ImportIn(BaseModel):
    csv: str


class ImportOut(BaseModel):
    saved: int
    overwritten: int
    rejected_rows: list[int]


class DayPlanOut(BaseModel):
    day: date
    forecast: float
    couriers_min: int
    couriers_opt: int
    vans_min: int
    vans_opt: int
    area_min: float
    area_opt: float
    warnings: list[str]


class PlanOut(BaseModel):
    volume_factor: float
    days: list[DayPlanOut]


class CostPoint(BaseModel):
    couriers: int
    expected_cost: float


class SeriesPoint(BaseModel):
    day: date
    parcels: int


class ForecastPoint(BaseModel):
    day: date
    value: float
    low: float
    high: float


class ForecastOut(BaseModel):
    history: list[SeriesPoint]
    forecast: list[ForecastPoint]
    sigma: float


class TenantSettings(BaseModel):
    """Cennik i zasoby firmy (kwoty w groszach)."""
    name: str = Field(min_length=2, max_length=120)
    price_s: int = Field(ge=0)
    price_m: int = Field(ge=0)
    price_l: int = Field(ge=0)
    local_prefixes: str = Field(pattern=r"^\s*\d{2}(\s*,\s*\d{2})*\s*$")
    remote_surcharge: int = Field(ge=0)
    cod_surcharge: int = Field(ge=0)
    couriers_available: int = Field(ge=0, le=1000)
    vans_available: int = Field(ge=0, le=1000)
    warehouse_m2: float = Field(ge=0, le=100000)
    courier_capacity: int = Field(ge=1, le=1000)
    courier_day_cost: float = Field(ge=0)
    shortage_cost: float = Field(ge=0)

    model_config = {"from_attributes": True}


class TomorrowOut(BaseModel):
    day: date
    forecast: float
    couriers_min: int
    couriers_opt: int
    vans_opt: int
    area_opt: float
    warnings: list[str]


class DashboardOut(BaseModel):
    tenant_name: str
    orders_total: int
    by_status: dict[str, int]
    orders_30d: int
    revenue_30d_grosze: int
    cod_30d_grosze: int
    delivery_success_rate: float | None
    couriers_available: int
    vans_available: int
    warehouse_m2: float
    tomorrow: TomorrowOut | None
    days_with_warnings: int
    mape_percent: float | None
    recent: list[OrderOut]


class ErrorOut(BaseModel):
    detail: str
    field: str | None = None
