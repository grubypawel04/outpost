"""Endpointy zamówień (F1) i publicznego śledzenia."""
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.domain.orders import NewOrder
from app.server.contracts import (HistoryItem, OrderIn, OrderOut, QuoteOut, StatusChangeIn, TrackingOut)
from app.server.deps import CurrentUser, get_session, require_roles
from app.services.order_service import OrderService

router = APIRouter(prefix="/api", tags=["zamówienia"])

CREATE_ROLES = ("owner", "dispatcher", "customer_service", "shop")
STATUS_ROLES = ("owner", "dispatcher", "warehouse", "courier")


def _new(body: OrderIn) -> NewOrder:
    return NewOrder.from_input(body.receiver, body.phone, body.zip, body.size, body.weight_kg, body.cod_grosze)


@router.post("/orders/quote", response_model=QuoteOut)
def quote(body: OrderIn, user: CurrentUser = Depends(require_roles(*CREATE_ROLES)), s: Session = Depends(get_session)):
    return QuoteOut(price_grosze=OrderService(s).quote(user.tenant, _new(body)))


@router.post("/orders", response_model=OrderOut, status_code=201)
def create(body: OrderIn, user: CurrentUser = Depends(require_roles(*CREATE_ROLES)), s: Session = Depends(get_session)):
    return OrderService(s).create(user.tenant, _new(body))


@router.get("/orders", response_model=list[OrderOut])
def list_orders(response: Response, status: str | None = None, q: str | None = Query(None, max_length=60),
                limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0),
                user: CurrentUser = Depends(require_roles(*CREATE_ROLES, *STATUS_ROLES)), s: Session = Depends(get_session)):
    items, total = OrderService(s).list(user.tenant, limit, offset, status, q)
    response.headers["X-Total-Count"] = str(total)
    return items


@router.get("/orders/{order_id}/history", response_model=list[HistoryItem])
def order_history(order_id: int, user: CurrentUser = Depends(require_roles(*CREATE_ROLES, *STATUS_ROLES)),
                  s: Session = Depends(get_session)):
    return OrderService(s).history(user.tenant, order_id)


@router.get("/orders/{order_id}", response_model=OrderOut)
def get_order(order_id: int, user: CurrentUser = Depends(require_roles(*CREATE_ROLES, *STATUS_ROLES)),
              s: Session = Depends(get_session)):
    return OrderService(s).get(user.tenant, order_id)


@router.post("/orders/{order_id}/status", response_model=OrderOut)
def change_status(order_id: int, body: StatusChangeIn, user: CurrentUser = Depends(require_roles(*STATUS_ROLES)),
                  s: Session = Depends(get_session)):
    return OrderService(s).change_status(user.tenant, order_id, body.status)


@router.get("/tracking/{number}", response_model=TrackingOut)
def track(number: str, s: Session = Depends(get_session)):
    order, history = OrderService(s).track(number)
    return TrackingOut(tracking_number=order.tracking_number, status=order.status,
                       history=[HistoryItem.model_validate(h) for h in history])
