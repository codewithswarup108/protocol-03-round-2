import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_ROOT / ".env")


class Settings:
    """Application configuration loaded from environment variables with safe defaults."""

    APP_NAME: str = os.getenv(
        "APP_NAME",
        "Robot Deployment Readiness & Spatial Compatibility API",
    )
    APP_VERSION: str = os.getenv("APP_VERSION", "0.3.0")

    _data_root = Path("/tmp/readiness") if os.getenv("VERCEL") else BACKEND_ROOT / "data"
    _default_db_path = (_data_root / "readiness.db").as_posix()
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{_default_db_path}")

    # Dedicated persistent upload directory (excluded from Git tracking)
    _default_upload_dir = (_data_root / "uploads").resolve()
    UPLOAD_DIR: Path = Path(os.getenv("UPLOAD_DIR", str(_default_upload_dir))).resolve()

    # Configurable max upload size (default 15 MB)
    MAX_UPLOAD_SIZE_MB: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "15"))
    MAX_UPLOAD_BYTES: int = MAX_UPLOAD_SIZE_MB * 1024 * 1024

    # Raster formats validated via Pillow content inspection.
    # SVG uploads are intentionally rejected unless sanitized server-side to prevent XSS/XXE risks.
    ALLOWED_IMAGE_EXTENSIONS: frozenset[str] = frozenset({".png", ".jpg", ".jpeg"})
    ALLOWED_IMAGE_MIME_TYPES: frozenset[str] = frozenset({"image/png", "image/jpeg"})
    ALLOWED_PIL_FORMATS: dict[str, tuple[str, str]] = {
        "PNG": (".png", "image/png"),
        "JPEG": (".jpg", "image/jpeg"),
    }

    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        ).split(",")
        if origin.strip()
    ]

    AUTO_SEED_DEMO_DATA: bool = os.getenv("AUTO_SEED_DEMO_DATA", "true").lower() in (
        "1",
        "true",
        "yes",
    )

    # Phase 4 / Spatial Intelligence Core: Gemini AI extraction (never exposed to frontend)
    GEMINI_API_KEY: str | None = os.getenv("GEMINI_API_KEY") or None
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
