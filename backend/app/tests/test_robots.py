def test_list_robots_and_get_single_robot(client):
    resp = client.get("/api/robots")
    assert resp.status_code == 200
    robots = resp.json()
    assert len(robots) == 3

    by_id = {r["id"]: r for r in robots}
    assert set(by_id.keys()) == {"carebot-lite", "cargomax-amr", "cleansweep-pro"}

    # Physical width kept strictly distinct from required operating clearance
    assert by_id["carebot-lite"]["required_clearance_cm"] == 70.0
    assert by_id["carebot-lite"]["physical_width_cm"] == 52.0
    assert by_id["carebot-lite"]["maximum_slope_degrees"] == 3.0
    assert by_id["carebot-lite"]["wifi_required"] is True

    assert by_id["cargomax-amr"]["required_clearance_cm"] == 95.0
    assert by_id["cargomax-amr"]["physical_width_cm"] == 78.0
    assert by_id["cargomax-amr"]["maximum_slope_degrees"] == 2.0
    assert by_id["cargomax-amr"]["wifi_required"] is True

    assert by_id["cleansweep-pro"]["required_clearance_cm"] == 80.0
    assert by_id["cleansweep-pro"]["physical_width_cm"] == 62.0
    assert by_id["cleansweep-pro"]["maximum_slope_degrees"] == 4.0
    assert by_id["cleansweep-pro"]["wifi_required"] is False

    single = client.get("/api/robots/cargomax-amr")
    assert single.status_code == 200
    assert single.json()["name"] == "CargoMax AMR"

    missing = client.get("/api/robots/unknown-bot")
    assert missing.status_code == 404


def test_assessment_creation_pending_status(client):
    project_id = "hospital-wing-b"

    # Initial history empty
    hist0 = client.get(f"/api/projects/{project_id}/assessments")
    assert hist0.status_code == 200
    assert hist0.json() == []

    # Create assessment record — must remain strictly pending
    create_resp = client.post(
        f"/api/projects/{project_id}/assessments",
        json={
            "robot_id": "cargomax-amr",
            "result_data": {"requested_by": "pytest"},
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["project_id"] == project_id
    assert created["robot_id"] == "cargomax-amr"
    assert created["status"] == "pending"
    assert created["result_data"]["requested_by"] == "pytest"

    # History contains created record
    hist1 = client.get(f"/api/projects/{project_id}/assessments")
    assert hist1.status_code == 200
    assert len(hist1.json()) == 1

    # Invalid robot returns 404
    bad_robot = client.post(
        f"/api/projects/{project_id}/assessments",
        json={"robot_id": "nonexistent-robot"},
    )
    assert bad_robot.status_code == 404

    # Invalid project returns 404
    bad_project = client.post(
        "/api/projects/nonexistent-project/assessments",
        json={"robot_id": "cargomax-amr"},
    )
    assert bad_project.status_code == 404
