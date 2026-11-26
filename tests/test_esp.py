from backend.engines.esp.model import simulate_esp


def test_esp_deutsch_anderson_monotonicity():
    base = {
        "plate_height": 4.5,
        "plate_length": 5.0,
        "num_plates": 10,
        "plate_spacing": 0.3,
        "applied_voltage": 50.0,
        "migration_velocity": 0.08,
        "gas_flow_rate": 12.0,
        "gas_temperature": 160.0,
        "inlet_pm": 6000.0,
    }
    r10 = simulate_esp(base)
    r18 = simulate_esp({**base, "num_plates": 18})
    r_high_v = simulate_esp({**base, "applied_voltage": 62.0})

    assert 90.0 < r10["collectionEfficiency"] < 97.0
    assert r18["collectionEfficiency"] > r10["collectionEfficiency"]
    assert r_high_v["collectionEfficiency"] > r10["collectionEfficiency"]
