"""Venturi wet scrubber simulation engine (Calvert contacting-power)."""

import math
from typing import Any
from backend.engines.common import (
    calculate_fan_power_kw,
    calculate_operating_cost,
    calculate_pump_power_kw,
    clamp,
    get_air_properties,
    num,
)


def simulate_venturi(params: dict[str, Any]) -> dict[str, Any]:
    Dt = max(0.08, num(params, "throat_diameter", 0.3))
    Lt = max(0.1, num(params, "throat_length", 0.6))
    Q = max(0.2, num(params, "gas_flow_rate", 4.5))
    lg_lm3 = max(0.2, num(params, "liquid_gas_ratio", 1.4))
    p_noz = max(0.5, num(params, "nozzle_pressure", 2.5))
    T = num(params, "gas_temperature", 140.0)
    inlet_pm = max(10.0, num(params, "inlet_pm", 4000.0))
    dp_um = max(0.15, num(params, "particle_diameter", 2.5))

    air = get_air_properties(T)
    throat_area = math.pi * Dt * Dt / 4.0
    v_t = Q / throat_area
    lg_ratio = lg_lm3 / 1000.0
    water_m3hr = Q * lg_ratio * 3600.0

    friction = 0.85 + 0.08 * (Lt / Dt)
    pressure_drop = friction * 1000.0 * v_t * v_t * lg_ratio
    dp_kpa = pressure_drop / 1000.0
    d_cut = clamp(1.9 / (max(0.5, dp_kpa) ** 0.52) / ((lg_lm3 / 1.2) ** 0.2), 0.22, 5.0)
    eff = clamp((1.0 - math.exp(-((dp_um / d_cut) ** 1.35))) * 100.0, 15.0, 99.95)

    fan_kw = calculate_fan_power_kw(Q, pressure_drop)
    pump_kw = calculate_pump_power_kw(water_m3hr, p_noz + 0.5)
    energy_kw = fan_kw + pump_kw
    outlet_pm = inlet_pm * (1.0 - eff / 100.0)
    removal_kghr = (inlet_pm * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, water_m3hr * 0.12, 0.9)

    return {
        "deviceId": "venturi",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_pm, 1),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": round(pressure_drop, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": round(water_m3hr, 2),
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Throat Velocity", "value": round(v_t, 1), "unit": "m/s"},
    }
