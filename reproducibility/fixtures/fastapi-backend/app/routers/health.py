from fastapi import APIRouter

router = APIRouter(prefix="/orders")

@router.get("/health")
def orders_health():
    return {"ok": True}
