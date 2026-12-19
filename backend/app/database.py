from pathlib import Path
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker, Session

from app.config import settings, BACKEND_ROOT


def resolve_database_url(url: str) -> str:
    """Resolve relative sqlite:///./path URLs relative to backend/ directory and ensure parent folder exists."""
    if url.startswith("sqlite:///./"):
        rel = url.removeprefix("sqlite:///./")
        abs_path = (BACKEND_ROOT / rel).resolve()
        abs_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{abs_path.as_posix()}"
    if url.startswith("sqlite:///") and not url.startswith("sqlite:///:memory:"):
        raw_path = url.removeprefix("sqlite:///")
        Path(raw_path).parent.mkdir(parents=True, exist_ok=True)
    return url


RESOLVED_DATABASE_URL = resolve_database_url(settings.DATABASE_URL)


class Base(DeclarativeBase):
    """Base declarative class for SQLAlchemy ORM models."""


def create_db_engine(database_url: str) -> Engine:
    is_sqlite = database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    eng = create_engine(
        database_url,
        connect_args=connect_args,
        future=True,
        pool_pre_ping=True,
    )

    if is_sqlite:
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.close()

    return eng


engine = create_db_engine(RESOLVED_DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, class_=Session, future=True)


def _apply_sqlite_migrations(target_engine: Engine) -> None:
    """Safely add backward-compatible Phase 3 columns to existing SQLite tables without dropping data."""
    if not str(target_engine.url).startswith("sqlite"):
        return

    insp = inspect(target_engine)
    existing_tables = set(insp.get_table_names())

    project_new_cols = {
        "navigation_graph": "JSON",
        "is_calibrated": "BOOLEAN NOT NULL DEFAULT 0",
        "calibration_p1_x": "FLOAT",
        "calibration_p1_y": "FLOAT",
        "calibration_p2_x": "FLOAT",
        "calibration_p2_y": "FLOAT",
        "calibration_distance_cm": "FLOAT",
        "calibration_input_value": "FLOAT",
        "calibration_input_unit": "VARCHAR(16)",
        "calibration_px_per_cm": "FLOAT",
        "calibration_updated_at": "DATETIME",
    }

    zone_new_cols = {
        "norm_x": "FLOAT",
        "norm_y": "FLOAT",
    }

    with target_engine.begin() as conn:
        if "projects" in existing_tables:
            cols = {c["name"] for c in insp.get_columns("projects")}
            for col_name, col_ddl in project_new_cols.items():
                if col_name not in cols:
                    conn.execute(text(f"ALTER TABLE projects ADD COLUMN {col_name} {col_ddl}"))

        if "zones" in existing_tables:
            cols = {c["name"] for c in insp.get_columns("zones")}
            for col_name, col_ddl in zone_new_cols.items():
                if col_name not in cols:
                    conn.execute(text(f"ALTER TABLE zones ADD COLUMN {col_name} {col_ddl}"))

            # Backfill normalized coordinates for existing Phase 2 template zones (1000×620 reference box)
            conn.execute(
                text(
                    """
                    UPDATE zones
                    SET norm_x = MIN(1.0, MAX(0.0, x_coordinate / 1000.0)),
                        norm_y = MIN(1.0, MAX(0.0, y_coordinate / 620.0))
                    WHERE norm_x IS NULL OR norm_y IS NULL
                    """
                )
            )


def init_db(target_engine: Engine | None = None) -> None:
    """Create all database tables and apply backward-compatible column migrations safely."""
    from app import models  # noqa: F401 — ensure ORM metadata is registered

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    _apply_sqlite_migrations(eng)


def check_db_connection(target_engine: Engine | None = None) -> bool:
    """Verify active connectivity to the persistent database."""
    eng = target_engine or engine
    try:
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def get_db():
    """FastAPI dependency yielding a transactional SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
