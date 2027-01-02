"""Turning optional emails off (or back on) from a link in one of them.

Public on purpose: the signed token says whose setting it is, so nobody has to
sign in to unsubscribe.
"""
from __future__ import annotations

from fastapi import APIRouter, Query, Response, status

from app.api.deps import DbSession
from app.core.exceptions import AppError
from app.core.security import decode_unsubscribe_token
from app.models.user import User

router = APIRouter(prefix="/emails", tags=["emails"])


async def _set_updates(db: DbSession, token: str, on: bool) -> Response:
    user_id = decode_unsubscribe_token(token)
    user = await db.get(User, user_id) if user_id else None
    if user is None:
        raise AppError(
            "This link doesn't work any more. You can turn emails off in Settings.",
            code="bad_link",
            status_code=404,
        )
    user.email_updates = on
    await db.flush()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/unsubscribe", status_code=status.HTTP_204_NO_CONTENT)
async def unsubscribe(db: DbSession, token: str = Query(max_length=1000)) -> Response:
    """Called by our own page, and by mail apps' built-in Unsubscribe button."""
    return await _set_updates(db, token, False)


@router.post("/resubscribe", status_code=status.HTTP_204_NO_CONTENT)
async def resubscribe(db: DbSession, token: str = Query(max_length=1000)) -> Response:
    return await _set_updates(db, token, True)
