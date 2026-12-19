from contextlib import asynccontextmanager
from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import SessionLocal, check_db_connection, init_db
from app.routers import assessments, floor_plans, projects, robots, zones
from app.schemas import HealthResponse
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite schema and safely seed demonstration records on startup."""
    init_db()
    if settings.AUTO_SEED_DEMO_DATA:
        db = SessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description=(
            "Persistent backend API for **Robot Deployment Readiness & Spatial Compatibility** — "
            "Assess Buildings. Match Robots. Enable Deployment. "
            "(Phase 2: Projects, Spatial Features/Zones, Robot Profiles, and Pending Assessments.)"
        ),
        version=settings.APP_VERSION,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health", response_model=HealthResponse, tags=["Health"])
    def health_check():
        db_ok = check_db_connection()
        payload = HealthResponse(
            status="ok" if db_ok else "degraded",
            app_name=settings.APP_NAME,
            version=settings.APP_VERSION,
            database="connected" if db_ok else "disconnected",
            database_connected=db_ok,
        )
        if not db_ok:
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content=payload.model_dump(),
            )
        return payload

    app.include_router(projects.router)
    app.include_router(floor_plans.router)
    app.include_router(zones.router)
    app.include_router(robots.router)
    app.include_router(assessments.router)

    return app


app = create_app()
