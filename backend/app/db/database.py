import logging
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from app.core.config import settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    pass


def _build_engine(url: str):
    kwargs = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs = {"connect_args": {"check_same_thread": False}}
    return create_async_engine(url, **kwargs)


active_database_url = settings.normalized_database_url
engine = _build_engine(active_database_url)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_db():
    async with SessionLocal() as session:
        yield session


async def init_db():
    """Initialize tables on configured DB; gracefully fall back to offline SQLite if unreachable."""
    global engine, SessionLocal, active_database_url
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT 1"))
            await conn.run_sync(Base.metadata.create_all)
    except Exception as exc:
        if active_database_url == settings.FALLBACK_DATABASE_URL:
            raise
        logger.warning(
            "Primary DATABASE_URL unreachable (%s). Falling back to offline SQLite at %s",
            exc,
            settings.FALLBACK_DATABASE_URL,
        )
        await engine.dispose()
        active_database_url = settings.FALLBACK_DATABASE_URL
        engine = _build_engine(active_database_url)
        SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
