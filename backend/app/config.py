import os

from dotenv import load_dotenv

# Load backend/.env for all entrypoints (Flask CLI, Gunicorn, Alembic, tests).
load_dotenv()


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me")
    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://model_ads:model_ads@localhost:5432/model_ads",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    API_TITLE = "Model Ads API"
    API_VERSION = "v1"
    OPENAPI_VERSION = "3.0.3"
    OPENAPI_URL_PREFIX = "/"
    OPENAPI_SWAGGER_UI_PATH = "/api/docs"
    OPENAPI_SWAGGER_UI_URL = "https://cdn.jsdelivr.net/npm/swagger-ui-dist/"
    CORS_ORIGINS = _split_csv(os.getenv("CORS_ORIGINS", "http://localhost:4200"))
    FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID")
    FIREBASE_CREDENTIALS_FILE = os.getenv("FIREBASE_CREDENTIALS_FILE")
    BUNNY_STORAGE_ZONE = os.getenv("BUNNY_STORAGE_ZONE")
    BUNNY_API_KEY = os.getenv("BUNNY_API_KEY")
    BUNNY_PULL_ZONE_URL = os.getenv("BUNNY_PULL_ZONE_URL")
    BUNNY_PRIVATE_STORAGE_ZONE = os.getenv("BUNNY_PRIVATE_STORAGE_ZONE")
    BUNNY_PRIVATE_STORAGE_PASSWORD = os.getenv("BUNNY_PRIVATE_STORAGE_PASSWORD")
    BUNNY_PRIVATE_STORAGE_REGION = os.getenv("BUNNY_PRIVATE_STORAGE_REGION") or os.getenv("BUNNY_STORAGE_REGION", "de")
    BUNNY_STORAGE_PASSWORD = os.getenv("BUNNY_STORAGE_PASSWORD") or os.getenv("BUNNY_API_KEY")
    BUNNY_STORAGE_REGION = os.getenv("BUNNY_STORAGE_REGION", "de")
    VERIFICATION_REJECTED_RETENTION_DAYS = _env_int("VERIFICATION_REJECTED_RETENTION_DAYS", 30)
    VERIFICATION_APPROVED_RETENTION_DAYS = _env_int("VERIFICATION_APPROVED_RETENTION_DAYS", 0)
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:4200").rstrip("/")
    TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    TELEGRAM_ADMIN_CHAT_IDS = _split_csv(os.getenv("TELEGRAM_ADMIN_CHAT_IDS", ""))
    TELEGRAM_TIMEOUT_SECONDS = _env_int("TELEGRAM_TIMEOUT_SECONDS", 4)
    TELEGRAM_DIGEST_HOUR_UTC = _env_int("TELEGRAM_DIGEST_HOUR_UTC", 14)
    MEDIA_WORKER_POLL_SECONDS = _env_int("MEDIA_WORKER_POLL_SECONDS", 2)
