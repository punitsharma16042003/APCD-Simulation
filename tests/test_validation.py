from fastapi.testclient import TestClient
from backend.database.database import Base, engine
from backend.main import app
from backend.validation.parameter_validation import validate_parameters

Base.metadata.create_all(bind=engine)
client = TestClient(app)


def test_parameter_validation_bounds():
    errs = validate_parameters("cyclone", {"body_diameter": 0.5, "outlet_diameter": 0.6})
    assert len(errs) >= 1

    ok = validate_parameters("cyclone", {"body_diameter": 0.6, "outlet_diameter": 0.25})
    assert ok == []


def test_api_all_10_devices_and_projects():
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["devices"] == 10

    devices = client.get("/api/devices").json()["devices"]
    assert len(devices) == 10

    for dev in devices:
        r = client.post("/api/simulations/run", json={"device_id": dev["id"], "params": {}})
        assert r.status_code == 200
        body = r.json()
        assert 0.0 < body["collectionEfficiency"] <= 100.0
        assert body["pressureDropPa"] > 0.0

    # Save & list project
    created = client.post(
        "/api/projects",
        json={
            "name": "Test Cyclone Project",
            "device_id": "cyclone",
            "params": {"body_diameter": 0.6},
            "results": {"collectionEfficiency": 88.5},
        },
    )
    assert created.status_code == 200
    pid = created.json()["id"]

    listed = client.get("/api/projects").json()
    assert any(item["id"] == pid for item in listed)

    deleted = client.delete(f"/api/projects/{pid}")
    assert deleted.status_code == 200
