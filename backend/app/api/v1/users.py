from __future__ import annotations

from fastapi import APIRouter, Response, status

from app.api.deps import CurrentUser, DbSession, RealUser
from app.models.user import User
from app.schemas.user import UserOut, UserUpdate
from app.services import demo_service

router = APIRouter(tags=["profile"])


def _user_out(user: User, owner: User) -> UserOut:
    out = UserOut.model_validate(user)
    # Demo accounts get no mail, so this is always the real account's choice.
    out.email_updates = owner.email_updates
    if user.is_demo:
        out.email = demo_service.DEMO_EMAIL
        out.phone = demo_service.DEMO_PHONE
    return out


@router.get("/me", response_model=UserOut)
async def get_me(current_user: CurrentUser, owner: RealUser) -> UserOut:
    return _user_out(current_user, owner)


@router.patch("/me", response_model=UserOut)
async def update_me(
    payload: UserUpdate, db: DbSession, current_user: CurrentUser, owner: RealUser
) -> UserOut:
    data = payload.model_dump(exclude_unset=True)
    if "display_name" in data:
        current_user.display_name = data["display_name"] or None
    if "theme" in data and data["theme"]:
        current_user.theme = data["theme"]
    if "currency" in data and data["currency"]:
        current_user.currency = data["currency"]
    if data.get("email_updates") is not None:
        owner.email_updates = data["email_updates"]
    await db.flush()
    return _user_out(current_user, owner)


@router.post("/demo", status_code=status.HTTP_204_NO_CONTENT)
async def start_demo(db: DbSession, owner: RealUser) -> Response:
    """Create the caller's demo account, or reset it to fresh data."""
    await demo_service.reset_demo(db, owner)
    # Saved before replying: the app reloads into the demo account straight away.
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
