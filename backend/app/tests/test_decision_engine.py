def test_evaluate_hospital_wing_b_authoritative_matrix(client):
    resp = client.post(
        "/api/projects/hospital-wing-b/evaluate",
        json={"robot_ids": ["carebot-lite", "cargomax-amr", "cleansweep-pro"]},
    )
    assert resp.status_code == 200
    body = resp.json()

    assert body["project_id"] == "hospital-wing-b"
    assert len(body["assessment_ids"]) == 3
    assert body["overall_readiness"]["state"] == "BLOCKED"
    assert "applicable checks" in body["overall_readiness"]["calculation_note"]

    # Map checks by (feature_code, robot_id)
    idx = {(c["feature_code"], c["robot_id"]): c for c in body["checks"]}

    # D1 = 110 cm -> all PASS
    assert idx[("D1", "carebot-lite")]["status"] == "PASS"
    assert idx[("D1", "cargomax-amr")]["status"] == "PASS"
    assert idx[("D1", "cleansweep-pro")]["status"] == "PASS"

    # D2 = 80 cm -> CareBot PASS (+10), CargoMax BLOCKER (-15), CleanSweep PASS (0)
    assert idx[("D2", "carebot-lite")]["status"] == "PASS"
    assert idx[("D2", "cargomax-amr")]["status"] == "BLOCKER"
    assert idx[("D2", "cargomax-amr")]["delta"] == -15.0
    assert idx[("D2", "cleansweep-pro")]["status"] == "PASS"

    # R1 = 2.5° -> CareBot PASS, CargoMax BLOCKER, CleanSweep PASS
    assert idx[("R1", "carebot-lite")]["status"] == "PASS"
    assert idx[("R1", "cargomax-amr")]["status"] == "BLOCKER"
    assert idx[("R1", "cleansweep-pro")]["status"] == "PASS"

    # W1 = unverified Wi-Fi -> CareBot UNKNOWN, CargoMax UNKNOWN, CleanSweep N/A
    assert idx[("W1", "carebot-lite")]["status"] == "UNKNOWN"
    assert idx[("W1", "cargomax-amr")]["status"] == "UNKNOWN"
    assert idx[("W1", "cleansweep-pro")]["status"] == "N/A"

    # Verify BFS route findings exist for primary and alternate routes
    routes = {r["route_id"]: r for r in body["route_findings"]}
    assert "route-primary" in routes
    assert "route-alt" in routes

    alt_by_robot = {p["robot_id"]: p for p in routes["route-alt"]["per_robot"]}
    # Both routes share the destination's unverified Wi-Fi zone.
    assert alt_by_robot["carebot-lite"]["viable"] is False
    assert alt_by_robot["carebot-lite"]["status"] == "UNKNOWN"
    # The bypass avoids the ramp, but W1 remains unverified.
    assert alt_by_robot["cargomax-amr"]["viable"] is False
    assert alt_by_robot["cargomax-amr"]["status"] == "UNKNOWN"
    assert "W1" in alt_by_robot["cargomax-amr"]["unknown_codes"]

    # Primary route is NOT viable for CareBot because W1 is UNKNOWN
    prim_by_robot = {p["robot_id"]: p for p in routes["route-primary"]["per_robot"]}
    assert prim_by_robot["carebot-lite"]["viable"] is False
    assert prim_by_robot["carebot-lite"]["status"] == "UNKNOWN"
    assert "W1" in prim_by_robot["carebot-lite"]["unknown_codes"]

    # Verify recommendations generated without invented dollar costs
    assert len(body["recommendations"]) > 0
    for rec in body["recommendations"]:
        assert "$" not in rec["recommended_action"]
        assert rec["priority"] in ("HIGH", "MEDIUM")

    # Verify persisted report retrieval
    rep = client.get("/api/projects/hospital-wing-b/report")
    assert rep.status_code == 200
    assert rep.json()["project_id"] == "hospital-wing-b"
    assert rep.json()["totals"] == body["totals"]
    assert "assessment_id" in rep.json()


def test_evaluate_overall_readiness_ready_and_needs_verification(client):
    # Create a clean project with 1 verified passing doorway -> READY
    proj = client.post(
        "/api/projects",
        json={"name": "Clean Ready Bay", "facility_type": "Warehouse"},
    ).json()
    pid = proj["id"]

    # Unverified zone -> NEEDS VERIFICATION (never READY!)
    z = client.post(
        f"/api/projects/{pid}/zones",
        json={
            "code": "E1",
            "name": "Entry E1",
            "feature_type": "entrance",
            "x_coordinate": 100,
            "y_coordinate": 100,
            "estimated_measurement": 150,
            "measurement_verified": False,
        },
    ).json()

    ev1 = client.post(f"/api/projects/{pid}/evaluate", json={"robot_ids": ["carebot-lite"]}).json()
    assert ev1["overall_readiness"]["state"] == "NEEDS VERIFICATION"
    assert ev1["totals"]["passed"] == 0
    assert ev1["totals"]["unknowns"] == 1

    # Verify measurement -> READY
    client.patch(
        f"/api/zones/{z['id']}",
        json={"verified_measurement": 150, "measurement_verified": True},
    )
    ev2 = client.post(f"/api/projects/{pid}/evaluate", json={"robot_ids": ["carebot-lite"]}).json()
    assert ev2["overall_readiness"]["state"] == "READY"
    assert ev2["totals"]["passed"] == 1
    assert ev2["overall_readiness"]["pass_percentage"] == 100.0


def test_evaluate_wifi_pass_and_blocker(client):
    proj = client.post(
        "/api/projects",
        json={"name": "Wi-Fi Test Site", "facility_type": "Office"},
    ).json()
    pid = proj["id"]

    w = client.post(
        f"/api/projects/{pid}/zones",
        json={
            "code": "W1",
            "name": "Lobby Wi-Fi",
            "feature_type": "wifi_zone",
            "x_coordinate": 200,
            "y_coordinate": 200,
            "wifi_status": "missing",
            "wifi_verified": True,
        },
    ).json()

    ev_block = client.post(
        f"/api/projects/{pid}/evaluate",
        json={"robot_ids": ["carebot-lite", "cleansweep-pro"]},
    ).json()
    idx_b = {c["robot_id"]: c for c in ev_block["checks"]}
    assert idx_b["carebot-lite"]["status"] == "BLOCKER"
    assert idx_b["cleansweep-pro"]["status"] == "N/A"

    # Switch to verified available -> PASS for CareBot, N/A for CleanSweep
    client.patch(
        f"/api/zones/{w['id']}",
        json={"wifi_status": "available", "wifi_verified": True},
    )
    ev_pass = client.post(
        f"/api/projects/{pid}/evaluate",
        json={"robot_ids": ["carebot-lite", "cleansweep-pro"]},
    ).json()
    idx_p = {c["robot_id"]: c for c in ev_pass["checks"]}
    assert idx_p["carebot-lite"]["status"] == "PASS"
    assert idx_p["cleansweep-pro"]["status"] == "N/A"


def test_evaluate_invalid_inputs_and_missing_report(client):
    assert client.get("/api/projects/hospital-wing-b/report").status_code == 404
    assert client.post("/api/projects/no-such-project/evaluate", json={"robot_ids": ["carebot-lite"]}).status_code == 404
    assert client.post("/api/projects/hospital-wing-b/evaluate", json={"robot_ids": ["unknown-bot"]}).status_code == 404
    assert client.post("/api/projects/hospital-wing-b/evaluate", json={"robot_ids": []}).status_code == 422
