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


class ErrorOut(BaseModel):
    detail: str
    field: str | None = None
