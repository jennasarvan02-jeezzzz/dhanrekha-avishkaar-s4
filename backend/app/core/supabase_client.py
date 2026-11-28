from typing import Optional
from supabase import Client, create_client
from app.core.config import settings

_supabase_client: Optional[Client] = None


def get_supabase_client() -> Optional[Client]:
    """Return an initialized Supabase client if configured, else None for offline mode."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client
    if settings.SUPABASE_URL and settings.SUPABASE_KEY:
        _supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
        return _supabase_client
    return None
