from fastapi import APIRouter, Depends
from pydantic import BaseModel

router = APIRouter(prefix="/orders")

class OrderRequest(BaseModel):
    itemId: str
    quantity: int

def get_current_user():
    return {"id": "u-1"}

@router.get("/")
def list_orders(user = Depends(get_current_user)):
    return []

@router.post("/")
def create_order(body: OrderRequest, user = Depends(get_current_user)):
    return body
