import os
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine
from .routers import (
    ai,
    auth,
    bank_sync,
    budgets,
    goals,
    subscriptions,
    transactions,
)

load_dotenv()

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Spendly API",
    description="Secure backend API for Spendly Personal Finance Management",
    version="1.0.0",
)

raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
allowed_origins = [
    origin.strip() for origin in raw_origins.split(",") if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


app.include_router(auth.router)
app.include_router(transactions.router)
app.include_router(budgets.router)
app.include_router(subscriptions.router)
app.include_router(goals.router)
app.include_router(ai.router)
app.include_router(bank_sync.router)


@app.get("/", tags=["Root"])
def read_root():
    return {
        "message": "Spendly API is running",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "Spendly API", "database": "sqlite"}
