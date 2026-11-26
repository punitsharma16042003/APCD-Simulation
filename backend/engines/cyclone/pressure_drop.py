"""Cyclone separator pressure drop (Shepherd & Lapple)."""

from typing import Any
from backend.engines.common import get_air_properties, num


def calculate_cyclone_pressure_drop(params: dict[str, Any]) -> dict[str, float]:
    b = max(0.02, num(params, "inlet_width", 0.15))
    a = max(0.05, num(params, "inlet_height", 0.3))
    De = max(0.05, num(params, "outlet_diameter", 0.25))
    Q = max(0.05, num(params, "gas_flow_rate", 2.0))
    T = num(params, "gas_temperature", 150.0)

    air = get_air_properties(T)
    inlet_velocity = Q / (a * b)
    K = 16.0
    velocity_heads = (K * a * b) / (De * De)
    pressure_drop_pa = 0.5 * air["density"] * (inlet_velocity ** 2) * velocity_heads

    return {
        "pressureDropPa": round(pressure_drop_pa, 1),
        "velocityHeads": round(velocity_heads, 2),
    }
