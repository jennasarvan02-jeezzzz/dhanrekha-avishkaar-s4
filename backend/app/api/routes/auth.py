from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from app.core.auth import create_officer_token, get_current_officer
from app.schemas.forensics import OfficerLoginRequest, OfficerLoginResponse, OfficerProfile

router = APIRouter(prefix="/api/auth", tags=["Officer Access Gate"])


@router.post("/login", response_model=OfficerLoginResponse)
async def login_officer(payload: OfficerLoginRequest):
    profile = OfficerProfile(
        name=payload.name.strip(),
        badgeId=payload.badgeId.strip(),
        station=payload.station.strip(),
        loggedInAt=datetime.now(timezone.utc).isoformat(),
    )
    token = create_officer_token(profile)
    return OfficerLoginResponse(accessToken=token, officer=profile)


@router.get("/me", response_model=OfficerProfile)
async def get_officer_me(officer: OfficerProfile = Depends(get_current_officer)):
    return officer


@router.post("/logout")
async def logout_officer():
    return {"status": "logged_out"}
