from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes import orders, products

app = FastAPI(title="Acme API", version="1.4.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://store.acme.dev", "https://admin.acme.dev"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(products.router, prefix="/products", tags=["products"])
app.include_router(orders.router, prefix="/orders", tags=["orders"])


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
