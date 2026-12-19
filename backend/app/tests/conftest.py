import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database import Base, create_db_engine, get_db
from app.main import create_app
from app.seed import seed_demo_data


@pytest.fixture()
def test_db_path(tmp_path):
    return tmp_path / "test_readiness.db"


@pytest.fixture()
def client_and_engine(test_db_path):
    url = f"sqlite:///{test_db_path.as_posix()}"
    eng = create_db_engine(url)
    TestingSessionLocal = sessionmaker(bind=eng, autoflush=False, autocommit=False, future=True)

    Base.metadata.create_all(bind=eng)
    db = TestingSessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()

    app = create_app()

    # Override startup lifespan to avoid touching production DB file during unit tests
    app.router.lifespan_context = lambda _a: _NoopLifespan()

    def _override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db

    with TestClient(app) as client:
        yield client, eng, TestingSessionLocal

    eng.dispose()


@pytest.fixture()
def client(client_and_engine):
    return client_and_engine[0]


class _NoopLifespan:
    async def __aenter__(self):
        return None

    async def __aexit__(self, exc_type, exc, tb):
        return False
