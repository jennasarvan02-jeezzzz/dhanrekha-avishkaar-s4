from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.config import settings
from app.schemas.forensics import OfficerProfile

bearer_scheme = HTTPBearer(auto_error=False)


def create_officer_token(profile: OfficerProfile) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": profile.badgeId,
        "name": profile.name,
        "badgeId": profile.badgeId,
        "station": profile.station,
        "loggedInAt": profile.loggedInAt,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_officer_token(token: str) -> OfficerProfile:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
        return OfficerProfile(
            name=payload["name"],
            badgeId=payload["badgeId"],
            station=payload["station"],
            loggedInAt=payload["loggedInAt"],
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired officer session token",
        ) from exc


async def get_current_officer(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> OfficerProfile:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Officer authentication required",
        )
    return decode_officer_token(credentials.credentials)


async def get_optional_officer(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[OfficerProfile]:
    if not credentials or not credentials.credentials:
        return None
    return decode_officer_token(credentials.credentials)
