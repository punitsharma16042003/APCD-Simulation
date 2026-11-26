"""Electrostatic Precipitator (ESP) simulation engine (Deutsch-Anderson)."""

import math
from typing import Any
from backend.engines.common import (
    calculate_fan_power_kw,
    calculate_operating_cost,
    clamp,
    get_air_properties,
    num,
)


def simulate_esp(params: dict[str, Any]) -> dict[str, Any]:
    H = max(0.5, num(params, "plate_height", 4.5))
    L = max(0.5, num(params, "plate_length", 5.0))
    Np = max(2, round(num(params, "num_plates", 10)))
    s = max(0.1, num(params, "plate_spacing", 0.3))
    V = max(10.0, num(params, "applied_voltage", 50.0))
    w0 = max(0.005, num(params, "migration_velocity", 0.08))
    Q = max(0.2, num(params, "gas_flow_rate", 12.0))
    T = num(params, "gas_temperature", 160.0)
    inlet_pm = max(10.0, num(params, "inlet_pm", 6000.0))
    k_exp = clamp(num(params, "deutsch_exponent", 1.0), 0.35, 1.0)

    air = get_air_properties(T)
    num_lanes = Np - 1
    area = 2.0 * num_lanes * H * L
    sca = area / Q
    gas_vel = Q / (num_lanes * s * H)

    half_spacing_cm = (s / 2.0) * 100.0
    e_field = V / half_spacing_cm
    e_ref = 50.0 / 15.0
    w_eff = w0 * (clamp(e_field / e_ref, 0.3, 2.2) ** 1.35)

    eff = clamp((1.0 - math.exp(-((w_eff * sca) ** k_exp))) * 100.0, 1.0, 99.98)
    pressure_drop = 120.0 + 0.5 * air["density"] * (gas_vel ** 2) * 18.0
    fan_kw = calculate_fan_power_kw(Q, pressure_drop)

    current_density_ma_m2 = max(0.02, 0.16 * ((e_field / e_ref) ** 2.1))
    total_amps = (current_density_ma_m2 * area) / 1000.0
    corona_kw = (V * total_amps) / 0.88
    energy_kw = fan_kw + corona_kw

    outlet_pm = inlet_pm * (1.0 - eff / 100.0)
    removal_kghr = (inlet_pm * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, 1.1)

    return {
        "deviceId": "esp",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_pm, 1),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": round(pressure_drop, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Specific Collection Area (SCA)", "value": round(sca, 1), "unit": "m²/(m³/s)"},
        "electricFieldKvCm": round(e_field, 2),
        "collectionAreaM2": round(area, 1),
    }
