def test_zone_crud_and_independent_verification(client):
    project_id = "hospital-wing-b"

    # List existing seeded zones
    list_resp = client.get(f"/api/projects/{project_id}/zones")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 7

    # Create unverified doorway zone (missing verified_measurement stays None, NEVER 0)
    create_resp = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "code": "D8",
            "name": "Lab Doorway D8",
            "feature_type": "doorway",
            "zone_label": "East Lab Partition",
            "x_coordinate": 420.0,
            "y_coordinate": 180.0,
            "estimated_measurement": 86.0,
            "measurement_unit": "cm",
            "measurement_verified": False,
            "slope_verified": False,
            "wifi_verified": False,
        },
    )
    assert create_resp.status_code == 201
    zone = create_resp.json()
    zone_id = zone["id"]
    assert zone["verified_measurement"] is None
    assert zone["measurement_verified"] is False
    assert zone["verification_status"] == "unverified"
    assert zone["wifi_status"] == "unknown"

    # Update verified measurement & verify ONLY measurement_verified
    patch_resp = client.patch(
        f"/api/zones/{zone_id}",
        json={
            "verified_measurement": 82.0,
            "measurement_verified": True,
        },
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["verified_measurement"] == 82.0
    assert updated["measurement_verified"] is True
    assert updated["slope_verified"] is False
    assert updated["wifi_verified"] is False
    assert updated["verification_status"] == "verified"

    # Retrieve single zone
    get_resp = client.get(f"/api/zones/{zone_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["name"] == "Lab Doorway D8"

    # Delete zone
    del_resp = client.delete(f"/api/zones/{zone_id}")
    assert del_resp.status_code == 204
    assert client.get(f"/api/zones/{zone_id}").status_code == 404


def test_zone_invalid_measurements_rejected(client):
    project_id = "hospital-wing-b"

    # Negative or zero clearance must be rejected
    bad_zero = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "name": "Bad Door",
            "feature_type": "doorway",
            "x_coordinate": 100,
            "y_coordinate": 100,
            "estimated_measurement": 0,
        },
    )
    assert bad_zero.status_code == 422

    bad_neg = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "name": "Bad Door Neg",
            "feature_type": "doorway",
            "x_coordinate": 100,
            "y_coordinate": 100,
            "verified_measurement": -15,
        },
    )
    assert bad_neg.status_code == 422

    # Slope outside physically meaningful range (0..45 degrees)
    bad_slope = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "name": "Impossible Ramp",
            "feature_type": "ramp",
            "x_coordinate": 100,
            "y_coordinate": 100,
            "verified_slope": 75.0,
        },
    )
    assert bad_slope.status_code == 422


def test_zone_invalid_feature_type_and_wifi_status_rejected(client):
    project_id = "hospital-wing-b"

    bad_type = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "name": "Unknown Kind",
            "feature_type": "teleporter",
            "x_coordinate": 10,
            "y_coordinate": 20,
        },
    )
    assert bad_type.status_code == 422

    bad_wifi = client.post(
        f"/api/projects/{project_id}/zones",
        json={
            "name": "Bad Wi-Fi",
            "feature_type": "wifi_zone",
            "x_coordinate": 10,
            "y_coordinate": 20,
            "wifi_status": "excellent",
        },
    )
    assert bad_wifi.status_code == 422


def test_zone_unknown_project_returns_404(client):
    resp = client.post(
        "/api/projects/does-not-exist/zones",
        json={
            "name": "Orphan Door",
            "feature_type": "doorway",
            "x_coordinate": 50,
            "y_coordinate": 50,
        },
    )
    assert resp.status_code == 404
