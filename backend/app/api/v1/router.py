from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    auth,
    budgets,
    categories,
    dashboard,
    emails,
    expenses,
    internal,
    loans,
    tokens,
    users,
    voice,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(categories.router)
api_router.include_router(expenses.router)
api_router.include_router(dashboard.router)
api_router.include_router(budgets.router)
api_router.include_router(emails.router)
api_router.include_router(internal.router)
api_router.include_router(loans.router)
api_router.include_router(tokens.router)
api_router.include_router(voice.router)
