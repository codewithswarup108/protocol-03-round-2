from app.database import check_db_connection


def test_health_endpoint(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["database_connected"] is True
    assert "version" in body


def test_database_connection_direct(client_and_engine):
    _, engine, _ = client_and_engine
    assert check_db_connection(engine) is True
