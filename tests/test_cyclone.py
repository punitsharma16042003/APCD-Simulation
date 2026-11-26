from backend.engines.cyclone.efficiency import calculate_cyclone_efficiency
from backend.engines.cyclone.pressure_drop import calculate_cyclone_pressure_drop
from backend.engines.other.models import simulate_cyclone


def test_cyclone_efficiency_and_trends():
    base = {
        "body_diameter": 0.6,
        "body_height": 1.2,
        "cone_height": 1.5,
        "inlet_width": 0.15,
        "inlet_height": 0.3,
        "outlet_diameter": 0.25,
        "gas_flow_rate": 1.1,
        "gas_temperature": 150.0,
        "inlet_pm": 5000.0,
        "particle_diameter": 10.0,
        "particle_density": 1800.0,
    }
    res = calculate_cyclone_efficiency(base)
    dp = calculate_cyclone_pressure_drop(base)
    full = simulate_cyclone(base)

    assert 70.0 < res["collectionEfficiency"] < 99.0
    assert 500.0 < dp["pressureDropPa"] < 4000.0
    assert full["outletConcentration"] < base["inlet_pm"]

    wider = calculate_cyclone_efficiency({**base, "body_diameter": 1.0})
    assert wider["d50Um"] > res["d50Um"]
