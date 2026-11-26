"""Shared thermophysical air/flue gas properties and energy/cost helpers."""

import math
from typing import Any


def get_air_properties(temp_c: float) -> dict[str, float]:
    """Return air/flue-gas density, Sutherland viscosity, and normal conversion factor."""
    T = max(150.0, float(temp_c) + 273.15)
    T0 = 273.15
    P = 101325.0
    R_air = 287.058

    density = P / (R_air * T)
    mu0 = 1.716e-5
    c_suth = 110.4
    viscosity = mu0 * ((T / T0) ** 1.5) * ((T0 + c_suth) / (T + c_suth))
    mean_free_path = 6.6e-8 * (T / 293.15)

    return {
        "temp_k": T,
        "density": density,
        "viscosity": viscosity,
        "mean_free_path": mean_free_path,
        "normal_factor": 273.15 / T,
    }


def calculate_fan_power_kw(flow_m3s: float, pressure_drop_pa: float, fan_eff: float = 0.65) -> float:
    return (max(0.0, flow_m3s) * max(0.0, pressure_drop_pa)) / (1000.0 * max(0.2, fan_eff))


def calculate_pump_power_kw(water_m3hr: float, head_bar: float = 2.5, pump_eff: float = 0.68) -> float:
    flow_m3s = max(0.0, water_m3hr) / 3600.0
    return (flow_m3s * head_bar * 1e5) / (1000.0 * max(0.2, pump_eff))


def calculate_operating_cost(
    energy_kw: float,
    water_m3hr: float = 0.0,
    consumable_usd_hr: float = 0.0,
    elec_rate: float = 0.11,
    water_rate: float = 1.25,
    hours_yr: int = 8000,
) -> tuple[float, float]:
    hourly = energy_kw * elec_rate + water_m3hr * water_rate + consumable_usd_hr
    return hourly, hourly * hours_yr


def clamp(val: float, lo: float, hi: float) -> float:
    return min(hi, max(lo, val))


def num(params: dict[str, Any], key: str, default: float) -> float:
    v = params.get(key, default)
    try:
        val = float(v)
        return val if math.isfinite(val) else default
    except (TypeError, ValueError):
        return default
