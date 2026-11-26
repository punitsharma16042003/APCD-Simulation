"""Baghouse fabric filter simulation engine (Darcy cake + pulse-jet)."""

import math
from typing import Any
from backend.engines.common import (
    calculate_fan_power_kw,
    calculate_operating_cost,
    clamp,
    get_air_properties,
    num,
)

FABRIC_PROPS = {
    "polyester": {"max_temp_c": 135.0, "k1": 1.0, "pen": 0.0045},
    "nomex": {"max_temp_c": 204.0, "k1": 1.08, "pen": 0.0038},
    "ptfe": {"max_temp_c": 260.0, "k1": 0.78, "pen": 0.0008},
    "fiberglass": {"max_temp_c": 260.0, "k1": 1.15, "pen": 0.0060},
}


def simulate_baghouse(params: dict[str, Any]) -> dict[str, Any]:
    n_bags = max(2, round(num(params, "num_bags", 24)))
    db = max(0.08, num(params, "bag_diameter", 0.15))
    lb = max(0.5, num(params, "bag_length", 3.0))
    Q = max(0.05, num(params, "gas_flow_rate", 1.2))
    T = num(params, "gas_temperature", 130.0)
    clean_min = max(1.0, num(params, "cleaning_interval", 12.0))
    inlet_pm = max(10.0, num(params, "inlet_pm", 3500.0))
    dp_um = max(0.2, num(params, "particle_diameter", 3.5))
    fabric_key = str(params.get("fabric_type", "polyester"))
    fab = FABRIC_PROPS.get(fabric_key, FABRIC_PROPS["polyester"])

    air = get_air_properties(T)
    cloth_area = n_bags * math.pi * db * lb
    vf_ms = Q / cloth_area
    ac_mmin = vf_ms * 60.0

    visc_ratio = air["viscosity"] / 1.85e-5
    K1 = 18500.0 * fab["k1"] * visc_ratio
    K2 = (1.65e5 * visc_ratio) / ((clamp(dp_um, 0.4, 25.0) / 3.5) ** 0.85)

    inlet_kg_m3 = (inlet_pm * 1e-6) * air["normal_factor"]
    avg_cake = inlet_kg_m3 * vf_ms * (clean_min * 60.0) * 0.55
    dp_clean = K1 * vf_ms
    dp_cake = K2 * avg_cake * vf_ms
    pressure_drop = dp_clean + dp_cake

    ac_pen = 1.0 + (ac_mmin - 1.8) * 1.4 if ac_mmin > 1.8 else 1.0
    size_fac = 1.5 / max(0.3, dp_um) if dp_um < 1.5 else 1.0
    penetration = fab["pen"] * ac_pen * (size_fac ** 0.45) * math.exp(-0.8 * avg_cake)
    eff = clamp((1.0 - penetration) * 100.0, 90.0, 99.98)

    outlet_pm = inlet_pm * (1.0 - eff / 100.0)
    cleaning_freq_hr = 60.0 / clean_min
    comp_kw = n_bags * cleaning_freq_hr * 0.012
    energy_kw = calculate_fan_power_kw(Q, pressure_drop) + comp_kw
    removal_kghr = (inlet_pm * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, 0.75)

    return {
        "deviceId": "baghouse",
        "collectionEfficiency": round(eff, 3),
        "outletConcentration": round(outlet_pm, 2),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": round(pressure_drop, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Air-to-Cloth Ratio", "value": round(ac_mmin, 2), "unit": "m/min"},
        "clothAreaM2": round(cloth_area, 2),
    }
