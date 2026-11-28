from fastapi import APIRouter
from app.core.supabase_client import get_supabase_client
from app.db import database as db_module

router = APIRouter(tags=["Health"])


def _status_payload() -> dict:
    is_sqlite = db_module.active_database_url.startswith("sqlite")
    supabase_active = (not is_sqlite) or (get_supabase_client() is not None and not is_sqlite)
    return {
        "service": "DHANREKHA Financial Forensics API",
        "status": "ok",
        "offlineOnly": is_sqlite,
        "supabaseSyncActive": supabase_active,
        "docsUrl": "/docs",
        "redocUrl": "/redoc",
        "healthUrl": "/health",
    }


@router.get("/")
async def root():
    return _status_payload()


@router.get("/health")
async def health_short():
    return _status_payload()


@router.get("/api/health")
async def health():
    return _status_payload()
