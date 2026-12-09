from datetime import datetime
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()


class OrderIn(BaseModel):
    product_ids: list[str]
    customer_email: str


class Order(OrderIn):
    id: UUID
    status: str = "pending"
    created_at: datetime


_orders: dict[UUID, Order] = {}


@router.post("/", response_model=Order, status_code=201)
def create_order(payload: OrderIn) -> Order:
    if not payload.product_ids:
        raise HTTPException(status_code=422, detail="An order needs at least one product")
    order = Order(id=uuid4(), created_at=datetime.utcnow(), **payload.model_dump())
    _orders[order.id] = order
    return order


@router.get("/{order_id}", response_model=Order)
def get_order(order_id: UUID) -> Order:
    order = _orders.get(order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order
