import io
from pathlib import Path
from PIL import Image
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.database import Base, create_db_engine, get_db
from app.main import create_app
from app.models import FloorPlan, Zone
from app.seed import seed_demo_data


def _make_image_bytes(fmt: str = "PNG", size: tuple[int, int] = (400, 300), color=(240, 244, 248)) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", size, color=color)
    img.save(buf, format=fmt)
    return buf.getvalue()


def test_upload_retrieve_metadata_and_replace_floor_plan(client_and_engine, tmp_path, monkeypatch):
    client, _, session_factory = client_and_engine
    upload_root = tmp_path / "uploads"
    monkeypatch.setattr(settings, "UPLOAD_DIR", upload_root.resolve())

    project_id = "hospital-wing-b"
    png_bytes = _make_image_bytes("PNG", (640, 480))

    # 1. Valid PNG upload
    resp = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("hospital plan.png", png_bytes, "image/png")},
    )
    assert resp.status_code == 201
    meta = resp.json()
    assert meta["project_id"] == project_id
    assert meta["original_filename"] == "hospital plan.png"
    assert meta["mime_type"] == "image/png"
    assert meta["image_width"] == 640
    assert meta["image_height"] == 480
    assert meta["file_size_bytes"] == len(png_bytes)
    assert meta["stored_filename"].endswith(".png")
    assert "/" not in meta["stored_filename"]
    assert "\\" not in meta["stored_filename"]
    first_stored = meta["stored_filename"]

    # Ensure raw filesystem path is NOT exposed
    assert "relative_path" not in meta
    assert str(upload_root) not in str(meta)

    # 2. Metadata endpoint
    meta_resp = client.get(f"/api/projects/{project_id}/floor-plan/metadata")
    assert meta_resp.status_code == 200
    assert meta_resp.json()["sha256"] == meta["sha256"]

    # 3. Controlled image retrieval endpoint
    img_resp = client.get(f"/api/projects/{project_id}/floor-plan")
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"] == "image/png"
    assert img_resp.headers["x-content-type-options"] == "nosniff"
    assert img_resp.content == png_bytes

    # 4. Duplicate filename upload replaces safely & removes old file from disk
    jpg_bytes = _make_image_bytes("JPEG", (800, 600), color=(220, 235, 250))
    resp2 = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("hospital plan.jpg", jpg_bytes, "image/jpeg")},
    )
    assert resp2.status_code == 201
    meta2 = resp2.json()
    second_stored = meta2["stored_filename"]
    assert second_stored != first_stored
    assert meta2["mime_type"] == "image/jpeg"
    assert meta2["image_width"] == 800
    assert meta2["image_height"] == 600

    # Old file cleaned up, new file present
    proj_dir = upload_root / project_id
    assert not (proj_dir / first_stored).exists()
    assert (proj_dir / second_stored).exists()

    # 5. Calibration reset when image dimensions change
    cal_set = client.put(
        f"/api/projects/{project_id}/calibration",
        json={
            "point1": {"x": 0.1, "y": 0.5},
            "point2": {"x": 0.6, "y": 0.5},
            "distance": 10.0,
            "unit": "m",
        },
    )
    assert cal_set.status_code == 200
    assert cal_set.json()["status"] == "CALIBRATED"

    png_new_dims = _make_image_bytes("PNG", (1024, 512))
    resp3 = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("new_dims.png", png_new_dims, "image/png")},
    )
    assert resp3.status_code == 201
    cal_after = client.get(f"/api/projects/{project_id}/calibration")
    assert cal_after.status_code == 200
    assert cal_after.json()["status"] == "UNCALIBRATED"

    # 6. Delete floor plan removes DB record & file
    del_resp = client.delete(f"/api/projects/{project_id}/floor-plan")
    assert del_resp.status_code == 204
    assert client.get(f"/api/projects/{project_id}/floor-plan").status_code == 404
    assert client.get(f"/api/projects/{project_id}/floor-plan/metadata").status_code == 404
    assert not (proj_dir / resp3.json()["stored_filename"]).exists()


def test_upload_validation_and_security_rejections(client, tmp_path, monkeypatch):
    upload_root = tmp_path / "uploads"
    monkeypatch.setattr(settings, "UPLOAD_DIR", upload_root.resolve())
    project_id = "hospital-wing-b"

    # Empty file -> 400
    r_empty = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("empty.png", b"", "image/png")},
    )
    assert r_empty.status_code == 400

    # Unsupported extension -> 415
    r_txt = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert r_txt.status_code == 415

    # SVG rejected for security -> 415 with clear explanation
    r_svg = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("plan.svg", b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "image/svg+xml")},
    )
    assert r_svg.status_code == 415
    assert "SVG" in r_svg.json()["detail"]

    # Fake PNG containing arbitrary text -> 400
    r_fake = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("malware.png", b"not really an image", "image/png")},
    )
    assert r_fake.status_code == 400

    # Oversized file -> 413
    monkeypatch.setattr(settings, "MAX_UPLOAD_BYTES", 512)
    big_png = _make_image_bytes("PNG", (300, 300))
    r_big = client.post(
        f"/api/projects/{project_id}/upload",
        files={"file": ("huge.png", big_png, "image/png")},
    )
    assert r_big.status_code == 413

    # Unknown project -> 404
    monkeypatch.setattr(settings, "MAX_UPLOAD_BYTES", 15 * 1024 * 1024)
    r_missing_proj = client.post(
        "/api/projects/no-such-project/upload",
        files={"file": ("ok.png", _make_image_bytes("PNG"), "image/png")},
    )
    assert r_missing_proj.status_code == 404


def test_cross_project_isolation_and_project_delete_cleanup(client, tmp_path, monkeypatch):
    upload_root = tmp_path / "uploads"
    monkeypatch.setattr(settings, "UPLOAD_DIR", upload_root.resolve())

    # Upload to Project A (Warehouse)
    proj_a = client.post(
        "/api/projects",
        json={"name": "Isolation A", "facility_type": "Warehouse"},
    ).json()["id"]
    proj_b = client.post(
        "/api/projects",
        json={"name": "Isolation B", "facility_type": "Hospital"},
    ).json()["id"]

    png_a = _make_image_bytes("PNG", (320, 240), color=(255, 220, 220))
    up = client.post(
        f"/api/projects/{proj_a}/upload",
        files={"file": ("../../etc/passwd.png", png_a, "image/png")},
    )
    assert up.status_code == 201
    stored_a = up.json()["stored_filename"]
    assert (upload_root / proj_a / stored_a).exists()

    # Project B must NOT receive Project A's image
    assert client.get(f"/api/projects/{proj_b}/floor-plan").status_code == 404

    # Delete Project A cleans up its stored upload directory
    del_a = client.delete(f"/api/projects/{proj_a}")
    assert del_a.status_code == 204
    assert not (upload_root / proj_a).exists()


def test_calibration_validation_and_never_marks_zones_verified(client_and_engine):
    client, _, session_factory = client_and_engine
    project_id = "hospital-wing-b"

    # Default state must be UNCALIBRATED
    cal0 = client.get(f"/api/projects/{project_id}/calibration")
    assert cal0.status_code == 200
    assert cal0.json()["status"] == "UNCALIBRATED"
    assert cal0.json()["is_calibrated"] is False

    # Create an unverified zone first
    zone_resp = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "code": "D99",
            "name": "Unverified Test Door",
            "feature_type": "doorway",
            "x_coordinate": 500,
            "y_coordinate": 310,
            "norm_x": 0.5,
            "norm_y": 0.5,
            "estimated_measurement": 85,
            "measurement_verified": False,
        },
    )
    assert zone_resp.status_code == 201
    zone_id = zone_resp.json()["id"]

    # Reject identical calibration points
    bad_pts = client.put(
        f"/api/projects/{project_id}/calibration",
        json={
            "point1": {"x": 0.5, "y": 0.5},
            "point2": {"x": 0.5, "y": 0.5},
            "distance": 5,
            "unit": "m",
        },
    )
    assert bad_pts.status_code == 422

    # Reject negative/zero distance
    bad_dist = client.put(
        f"/api/projects/{project_id}/calibration",
        json={
            "point1": {"x": 0.1, "y": 0.2},
            "point2": {"x": 0.6, "y": 0.2},
            "distance": -2,
            "unit": "m",
        },
    )
    assert bad_dist.status_code == 422

    # Valid calibration in feet converts to cm internally
    ok_cal = client.put(
        f"/api/projects/{project_id}/calibration",
        json={
            "point1": {"x": 0.1, "y": 0.5},
            "point2": {"x": 0.6, "y": 0.5},
            "distance": 10.0,
            "unit": "ft",
        },
    )
    assert ok_cal.status_code == 200
    body = ok_cal.json()
    assert body["is_calibrated"] is True
    assert body["status"] == "CALIBRATED"
    assert abs(body["distance_cm"] - 304.8) < 0.01
    assert body["px_per_cm"] > 0

    # CRITICAL: Calibration MUST NOT mark unverified zone as human verified
    z_check = client.get(f"/api/zones/{zone_id}").json()
    assert z_check["measurement_verified"] is False
    assert z_check["verification_status"] == "unverified"

    # Clear calibration restores UNCALIBRATED
    clr = client.delete(f"/api/projects/{project_id}/calibration")
    assert clr.status_code == 200
    assert clr.json()["status"] == "UNCALIBRATED"


def test_floor_plan_persists_across_app_restart(tmp_path, monkeypatch):
    upload_root = tmp_path / "uploads"
    monkeypatch.setattr(settings, "UPLOAD_DIR", upload_root.resolve())
    db_file = tmp_path / "persist_fp.db"
    url = f"sqlite:///{db_file.as_posix()}"

    class _Noop:
        async def __aenter__(self):
            return None

        async def __aexit__(self, *args):
            return False

    def _yield_s(sf):
        s = sf()
        try:
            yield s
        finally:
            s.close()

    eng1 = create_db_engine(url)
    Base.metadata.create_all(bind=eng1)
    S1 = sessionmaker(bind=eng1, autoflush=False, autocommit=False, future=True)
    db1 = S1()
    seed_demo_data(db1)
    db1.close()

    app1 = create_app()
    app1.router.lifespan_context = lambda _a: _Noop()
    app1.dependency_overrides[get_db] = lambda: (yield from _yield_s(S1))
    png = _make_image_bytes("PNG", (500, 350))

    with TestClient(app1) as c1:
        r = c1.post(
            "/api/projects/hospital-wing-b/upload",
            files={"file": ("persist.png", png, "image/png")},
        )
        assert r.status_code == 201
    eng1.dispose()

    # Restart with brand new engine & app
    eng2 = create_db_engine(url)
    S2 = sessionmaker(bind=eng2, autoflush=False, autocommit=False, future=True)
    app2 = create_app()
    app2.router.lifespan_context = lambda _a: _Noop()
    app2.dependency_overrides[get_db] = lambda: (yield from _yield_s(S2))

    with TestClient(app2) as c2:
        get_img = c2.get("/api/projects/hospital-wing-b/floor-plan")
        assert get_img.status_code == 200
        assert get_img.content == png
    eng2.dispose()
