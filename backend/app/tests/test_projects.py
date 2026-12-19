from sqlalchemy.orm import sessionmaker

from app.database import Base, create_db_engine
from app.main import create_app
from app.models import Project
from app.seed import seed_demo_data
from fastapi.testclient import TestClient


def test_list_seeded_projects_no_duplicates(client_and_engine):
    client, _, session_factory = client_and_engine
    resp = client.get("/api/projects")
    assert resp.status_code == 200
    projects = resp.json()
    assert len(projects) == 2
    ids = {p["id"] for p in projects}
    assert ids == {"hospital-wing-b", "warehouse-zone-a"}

    # Re-running seed must NOT duplicate projects or zones
    db = session_factory()
    try:
        stats = seed_demo_data(db)
        assert stats["projects_created"] == 0
        assert stats["robots_created"] == 0
        assert stats["zones_created"] == 0
        assert db.query(Project).count() == 2
    finally:
        db.close()


def test_project_crud_lifecycle(client):
    # Create
    create_resp = client.post(
        "/api/projects",
        json={
            "name": "Hotel Atrium Pilot",
            "subtitle": "Lobby Delivery Trial",
            "facility_type": "Hospitality",
            "description": "Main lobby and elevator transfer corridor.",
            "location": "North Tower · Floor 1",
            "area_sqm": 420.5,
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    project_id = created["id"]
    assert created["name"] == "Hotel Atrium Pilot"
    assert created["zone_count"] == 0
    assert created["zones"] == []

    # Retrieve
    get_resp = client.get(f"/api/projects/{project_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["location"] == "North Tower · Floor 1"

    # Update
    patch_resp = client.patch(
        f"/api/projects/{project_id}",
        json={"name": "Hotel Atrium Floor 1", "owner": "Ops Team"},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["name"] == "Hotel Atrium Floor 1"
    assert updated["owner"] == "Ops Team"

    # Create a zone inside project to verify cascade deletion
    zone_resp = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "code": "D9",
            "name": "Atrium Door D9",
            "feature_type": "doorway",
            "x_coordinate": 120,
            "y_coordinate": 240,
            "estimated_measurement": 98,
        },
    )
    assert zone_resp.status_code == 201
    zone_id = zone_resp.json()["id"]

    # Delete project (must cascade delete zone)
    del_resp = client.delete(f"/api/projects/{project_id}")
    assert del_resp.status_code == 204
    assert client.get(f"/api/projects/{project_id}").status_code == 404
    assert client.get(f"/api/zones/{zone_id}").status_code == 404


def test_unknown_project_id_returns_404(client):
    assert client.get("/api/projects/nonexistent-id").status_code == 404
    assert client.patch("/api/projects/nonexistent-id", json={"name": "X"}).status_code == 404
    assert client.delete("/api/projects/nonexistent-id").status_code == 404


def test_blank_project_name_rejected(client):
    resp = client.post(
        "/api/projects",
        json={"name": "   ", "facility_type": "Hospital"},
    )
    assert resp.status_code == 422


def test_database_persistence_across_restart(tmp_path):
    db_file = tmp_path / "persist.db"
    url = f"sqlite:///{db_file.as_posix()}"

    # Session 1: initialize, seed, write a project
    eng1 = create_db_engine(url)
    Base.metadata.create_all(bind=eng1)
    S1 = sessionmaker(bind=eng1, autoflush=False, autocommit=False, future=True)
    db1 = S1()
    seed_demo_data(db1)
    db1.close()

    from app.database import get_db

    class _Noop:
        async def __aenter__(self):
            return None

        async def __aexit__(self, *args):
            return False

    app1 = create_app()
    app1.router.lifespan_context = lambda _a: _Noop()
    app1.dependency_overrides[get_db] = lambda: (yield from _yield_session(S1))

    with TestClient(app1) as c1:
        r = c1.post(
            "/api/projects",
            json={"name": "Persistent Lab Facility", "facility_type": "Research Lab"},
        )
        assert r.status_code == 201
        created_id = r.json()["id"]
    eng1.dispose()

    # Session 2: brand new engine & app instance pointing to same SQLite file
    eng2 = create_db_engine(url)
    S2 = sessionmaker(bind=eng2, autoflush=False, autocommit=False, future=True)
    db2 = S2()
    # Confirm re-seeding does not duplicate or wipe the user project
    stats = seed_demo_data(db2)
    assert stats["projects_created"] == 0
    db2.close()

    app2 = create_app()
    app2.router.lifespan_context = lambda _a: _Noop()
    app2.dependency_overrides[get_db] = lambda: (yield from _yield_session(S2))

    with TestClient(app2) as c2:
        r2 = c2.get(f"/api/projects/{created_id}")
        assert r2.status_code == 200
        assert r2.json()["name"] == "Persistent Lab Facility"
    eng2.dispose()


def _yield_session(session_factory):
    s = session_factory()
    try:
        yield s
    finally:
        s.close()
