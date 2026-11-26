"""Cyclone separator efficiency calculations (Lapple 1951 + log-normal PSD)."""

import math
from typing import Any
from backend.engines.common import clamp, get_air_properties, num


def calculate_cyclone_efficiency(params: dict[str, Any]) -> dict[str, float]:
    D = max(0.1, num(params, "body_diameter", 0.6))
    h = max(0.1, num(params, "body_height", 1.2))
    Hc = max(0.1, num(params, "cone_height", 1.5))
    b = max(0.02, num(params, "inlet_width", 0.15))
    a = max(0.05, num(params, "inlet_height", 0.3))
    Q = max(0.05, num(params, "gas_flow_rate", 2.0))
    T = num(params, "gas_temperature", 150.0)
    dp_um = max(0.1, num(params, "particle_diameter", 10.0))
    rho_p = max(100.0, num(params, "particle_density", 1800.0))
    sigma_g = clamp(num(params, "psd_spread", 1.8), 1.0, 3.5)

    air = get_air_properties(T)
    inlet_area = a * b
    inlet_velocity = Q / inlet_area
    turns_ne = (1.0 / a) * (h + Hc / 2.0)

    delta_rho = max(50.0, rho_p - air["density"])
    swirl_dia_factor = max(0.4, D / (4.0 * b)) ** 0.45
    d50_m = (
        math.sqrt(
            (9.0 * air["viscosity"] * b)
            / (2.0 * math.pi * turns_ne * inlet_velocity * delta_rho)
        )
        * swirl_dia_factor
    )
    d50_um = d50_m * 1e6
    mono_eff = 1.0 / (1.0 + (d50_um / dp_um) ** 2)

    overall_frac = mono_eff
    if sigma_g > 1.02:
        ln_sigma = math.log(sigma_g)
        steps = 25
        sum_w = 0.0
        sum_eta = 0.0
        for i in range(steps):
            z = -2.8 + (5.6 * i) / (steps - 1)
            w = math.exp(-0.5 * z * z)
            d_sample = max(0.05, dp_um * math.exp(z * ln_sigma))
            eta_sample = 1.0 / (1.0 + (d50_um / d_sample) ** 2)
            sum_w += w
            sum_eta += w * eta_sample
        overall_frac = sum_eta / sum_w

    # Saltation / re-entrainment penalty
    w_eq = ((4.0 * 9.81 * air["viscosity"] * delta_rho) / (3.0 * air["density"] ** 2)) ** (1.0 / 3.0)
    b_ratio = min(0.6, b / D)
    saltation_vel = 4.913 * w_eq * (b_ratio ** 0.4) * ((1.0 - b_ratio) ** -0.333) * (D ** 0.067) * 6.5

    reentrain = 1.0
    if inlet_velocity > max(28.0, saltation_vel * 1.25):
        excess = (inlet_velocity - max(28.0, saltation_vel * 1.25)) / 20.0
        reentrain = max(0.75, 1.0 - 0.12 * excess)

    efficiency_pct = clamp(overall_frac * reentrain * 100.0, 0.1, 99.9)
    return {
        "collectionEfficiency": round(efficiency_pct, 2),
        "d50Um": round(d50_um, 2),
        "inletVelocity": round(inlet_velocity, 2),
        "turnsNe": round(turns_ne, 2),
        "monoEfficiency": round(mono_eff * 100.0, 2),
        "saltationVelocity": round(saltation_vel, 2),
        "normalFactor": air["normal_factor"],
        "gasDensity": air["density"],
        "gasViscosity": air["viscosity"],
    }
