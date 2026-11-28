from urllib.parse import quote, unquote
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite+aiosqlite:///./dhanreka.db"
    FALLBACK_DATABASE_URL: str = "sqlite+aiosqlite:///./dhanreka.db"
    SUPABASE_URL: str = ""
    SUPABASE_KEY: str = ""
    JWT_SECRET: str = "dhanreka-offline-forensics-jwt-secret-key"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_HOURS: int = 24
    CORS_ORIGINS: list[str] = ["*"]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def normalized_database_url(self) -> str:
        url = (self.DATABASE_URL or "").strip()
        if not url:
            return self.FALLBACK_DATABASE_URL
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
        elif url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+asyncpg://", 1)

        # Safely percent-encode passwords that contain unencoded '@' or '[...]'
        if "://" in url and "@" in url:
            scheme, rest = url.split("://", 1)
            userinfo, hostpart = rest.rsplit("@", 1)
            if ":" in userinfo:
                user, raw_pw = userinfo.split(":", 1)
                if raw_pw.startswith("[") and raw_pw.endswith("]") and len(raw_pw) > 2:
                    raw_pw = raw_pw[1:-1]
                encoded_pw = quote(unquote(raw_pw), safe="")
                url = f"{scheme}://{user}:{encoded_pw}@{hostpart}"
        return url


settings = Settings()
