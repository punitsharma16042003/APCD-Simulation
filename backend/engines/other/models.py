"""Simulation models for Settling Chamber, Packed-Bed, Carbon Adsorber, FGD, SCR, and Thermal Oxidizer."""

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
from backend.engines.cyclone.efficiency import calculate_cyclone_efficiency
from backend.engines.cyclone.pressure_drop import calculate_cyclone_pressure_drop


def simulate_cyclone(params: dict[str, Any]) -> dict[str, Any]:
    eff_res = calculate_cyclone_efficiency(params)
    dp_res = calculate_cyclone_pressure_drop(params)
    Q = max(0.05, num(params, "gas_flow_rate", 1.1))
    inlet_pm = max(1.0, num(params, "inlet_pm", 5000.0))

    eff = eff_res["collectionEfficiency"]
    dp = dp_res["pressureDropPa"]
    outlet_pm = inlet_pm * (1.0 - eff / 100.0)
    energy_kw = calculate_fan_power_kw(Q, dp)
    removal_kghr = (inlet_pm * 1e-6) * (Q * eff_res["normalFactor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, 0.45)

    return {
        "deviceId": "cyclone",
        "collectionEfficiency": eff,
        "outletConcentration": round(outlet_pm, 1),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": dp,
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Cut Diameter (d50)", "value": eff_res["d50Um"], "unit": "µm"},
        "inletVelocity": eff_res["inletVelocity"],
    }


def simulate_settling(params: dict[str, Any]) -> dict[str, Any]:
    L = max(0.5, num(params, "chamber_length", 6.0))
    W = max(0.5, num(params, "chamber_width", 2.4))
    H = max(0.5, num(params, "chamber_height", 2.2))
    n_trays = max(1, round(num(params, "num_trays", 2)))
    Q = max(0.1, num(params, "gas_flow_rate", 4.5))
    T = num(params, "gas_temperature", 120.0)
    inlet_pm = max(10.0, num(params, "inlet_pm", 6000.0))
    dp_um = max(1.0, num(params, "particle_diameter", 65.0))
    rho_p = max(200.0, num(params, "particle_density", 2200.0))

    air = get_air_properties(T)
    vel = Q / (W * H)
    tau = L / vel
    tray_gap = H / n_trays
    vt = (9.81 * ((dp_um * 1e-6) ** 2) * max(50.0, rho_p - air["density"])) / (18.0 * air["viscosity"])
    settle_num = (vt * tau) / tray_gap
    reentrain = max(0.6, 1.0 - 0.15 * (vel - 3.0)) if vel > 3.0 else 1.0
    eff = clamp((1.0 - math.exp(-1.35 * settle_num)) * reentrain * 100.0, 1.0, 99.5)

    dp = 25.0 + 0.5 * air["density"] * (vel ** 2) * (1.8 + 0.35 * n_trays)
    energy_kw = calculate_fan_power_kw(Q, dp)
    outlet_pm = inlet_pm * (1.0 - eff / 100.0)
    removal_kghr = (inlet_pm * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, 0.25)

    return {
        "deviceId": "settling",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_pm, 1),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": round(dp, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Residence Time", "value": round(tau, 2), "unit": "s"},
    }


def simulate_packed_bed(params: dict[str, Any]) -> dict[str, Any]:
    D = max(0.3, num(params, "tower_diameter", 1.6))
    Z = max(0.4, num(params, "packing_height", 3.5))
    Q = max(0.1, num(params, "gas_flow_rate", 3.2))
    L_m3hr = max(0.5, num(params, "liquid_flow_rate", 28.0))
    T = num(params, "gas_temperature", 45.0)
    inlet_ppm = max(1.0, num(params, "inlet_gas_ppm", 500.0))

    pack_map = {"pall_50": (102.0, 85.0), "saddle_38": (145.0, 110.0), "structured_250": (250.0, 65.0)}
    area_m2m3, fp = pack_map.get(str(params.get("packing_type", "pall_50")), (102.0, 85.0))

    air = get_air_properties(T)
    vs = Q / (math.pi * D * D / 4.0)
    lg_lm3 = ((L_m3hr / 3600.0) / Q) * 1000.0
    v_flood = clamp(3.6 / ((fp / 85.0) ** 0.35) / ((1.0 + 0.12 * lg_lm3) ** 0.5), 1.4, 5.2)
    flood_pct = (vs / v_flood) * 100.0

    wet = clamp((lg_lm3 / 2.0) ** 0.25, 0.55, 1.35)
    hog = clamp((0.88 * ((vs / 1.5) ** 0.28)) / ((area_m2m3 / 102.0) * wet), 0.25, 2.2)
    ntu = Z / hog
    eff = clamp((1.0 - math.exp(-ntu)) * 100.0, 10.0, 99.99)

    flood_mult = 1.0 + ((flood_pct - 70.0) / 25.0) ** 2 if flood_pct > 70.0 else 1.0
    dp = clamp(0.85 * fp * air["density"] * vs * vs * (1.0 + 0.14 * lg_lm3) * flood_mult * Z + 140.0, 80.0, 18000.0)
    energy_kw = calculate_fan_power_kw(Q, dp) + calculate_pump_power_kw(L_m3hr, 1.4 + Z * 0.1)
    outlet_ppm = inlet_ppm * (1.0 - eff / 100.0)
    removal_kghr = (inlet_ppm * (36.46 / 22.414) * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, L_m3hr * 0.08, 1.2 + removal_kghr * 0.35)

    return {
        "deviceId": "packed_bed",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_ppm, 2),
        "outletUnit": "ppm",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": round(dp, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": round(L_m3hr, 2),
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Transfer Units (NTU)", "value": round(ntu, 2), "unit": "NTU"},
    }


def simulate_carbon_adsorber(params: dict[str, Any]) -> dict[str, Any]:
    Hb = max(0.2, num(params, "bed_depth", 1.0))
    D = max(0.3, num(params, "vessel_diameter", 2.0))
    Q = max(0.05, num(params, "gas_flow_rate", 1.2))
    T = num(params, "gas_temperature", 32.0)
    inlet_mg = max(5.0, num(params, "inlet_voc_mg", 450.0))
    we_pct = clamp(num(params, "carbon_capacity_pct", 18.0), 2.0, 40.0)
    cb_target = clamp(num(params, "target_outlet_voc", 20.0), 1.0, inlet_mg * 0.5)

    air = get_air_properties(T)
    area = math.pi * D * D / 4.0
    bulk_density = 480.0
    carbon_mass = area * Hb * bulk_density
    vs = Q / area
    we_eff = (we_pct / 100.0) * math.exp(-0.018 * max(0.0, T - 25.0))
    kv = 12.5 * (clamp(vs / 0.35, 0.2, 2.5) ** 0.5)
    c_in = (inlet_mg * 1e-6) * air["normal_factor"]
    stoich_s = (we_eff * carbon_mass) / max(1e-9, c_in * Q)
    mtz_delay_s = ((we_eff * bulk_density) / (kv * max(1e-9, c_in))) * math.log((inlet_mg - cb_target) / cb_target)
    breakthrough_hr = max(0.5, (stoich_s - mtz_delay_s) / 3600.0)

    mtz_m = clamp((vs * 1.4) / (kv * 0.12), 0.08, 1.5)
    eff = clamp((1.0 - math.exp(-2.8 * (Hb / mtz_m)) * (2.5 if T > 55.0 else 1.0)) * 100.0, 60.0, 99.85)
    eps, dp_pellet = 0.42, 0.004
    visc_t = (150.0 * air["viscosity"] * vs * ((1.0 - eps) ** 2)) / ((eps ** 3) * (dp_pellet ** 2))
    iner_t = (1.75 * air["density"] * vs * vs * (1.0 - eps)) / ((eps ** 3) * dp_pellet)
    dp = (visc_t + iner_t) * Hb + 120.0

    energy_kw = calculate_fan_power_kw(Q, dp)
    outlet_voc = inlet_mg * (1.0 - eff / 100.0)
    removal_kghr = (inlet_mg * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, (carbon_mass * 3.2) / max(24.0, breakthrough_hr))

    return {
        "deviceId": "carbon_adsorber",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_voc, 2),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 3),
        "pressureDropPa": round(dp, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Breakthrough Time", "value": round(breakthrough_hr, 1), "unit": "hr"},
    }


def simulate_fgd(params: dict[str, Any]) -> dict[str, Any]:
    D = max(0.8, num(params, "tower_diameter", 4.5))
    Hs = max(2.0, num(params, "spray_zone_height", 9.0))
    lg = max(1.0, num(params, "lg_ratio", 14.0))
    ph = clamp(num(params, "slurry_ph", 5.6), 3.8, 7.2)
    Q = max(1.0, num(params, "gas_flow_rate", 50.0))
    inlet_so2 = max(10.0, num(params, "inlet_so2_ppm", 1200.0))
    T = num(params, "gas_temperature", 140.0)

    air = get_air_properties(T)
    vs = Q / (math.pi * D * D / 4.0)
    slurry_m3hr = (Q * lg * 3600.0) / 1000.0
    ph_factor = clamp(0.45 + 0.55 / (1.0 + math.exp(-(ph - 5.05) * 3.0)), 0.35, 1.15)
    load_factor = (1200.0 / max(300.0, inlet_so2)) ** 0.14
    ntu = 2.45 * ((lg / 10.0) ** 0.72) * (Hs / 8.0) * ph_factor * load_factor * ((3.2 / clamp(vs, 1.5, 6.0)) ** 0.25)
    eff = clamp((1.0 - math.exp(-ntu)) * 100.0, 35.0, 99.3)

    dp = 720.0 + 0.5 * air["density"] * vs * vs * (6.5 + 0.75 * lg)
    energy_kw = calculate_fan_power_kw(Q, dp) + calculate_pump_power_kw(slurry_m3hr, 2.2) + 18.0
    outlet_so2 = inlet_so2 * (1.0 - eff / 100.0)
    so2_removed_kghr = (inlet_so2 * (64.06 / 22.414) * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * (eff / 100.0)
    ca_s = 1.02 + max(0.0, ph - 5.2) * 0.08
    limestone_kghr = so2_removed_kghr * (100.09 / 64.06) * ca_s
    makeup_water = (Q * air["density"] * 3600.0 * 0.00045 * max(10.0, T - 52.0)) / 20.0
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, makeup_water, limestone_kghr * 0.045 + 3.5)

    return {
        "deviceId": "fgd",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_so2, 1),
        "outletUnit": "ppm",
        "removalRateKgHr": round(so2_removed_kghr, 2),
        "pressureDropPa": round(dp, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": round(makeup_water, 2),
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Reagent Ratio (Ca/S)", "value": round(ca_s, 2), "unit": "mol/mol"},
    }


def simulate_scr(params: dict[str, Any]) -> dict[str, Any]:
    Vcat = max(0.2, num(params, "catalyst_volume", 8.5))
    W = max(0.5, num(params, "reactor_width", 3.0))
    layers = max(1, round(num(params, "catalyst_layers", 2)))
    T = num(params, "gas_temperature", 350.0)
    alpha = clamp(num(params, "nh3_nox_ratio", 0.94), 0.3, 1.3)
    Q = max(0.5, num(params, "gas_flow_rate", 25.0))
    inlet_nox = max(5.0, num(params, "inlet_nox_ppm", 320.0))

    air = get_air_properties(T)
    sv = (Q * air["normal_factor"] * 3600.0) / Vcat
    face_vel = Q / (W * W)
    temp_diff = T - 360.0
    act = math.exp(-((temp_diff / 88.0) ** 2)) if T < 360.0 else math.exp(-((temp_diff / 110.0) ** 2))
    kin = 1.0 - math.exp(-(14500.0 * act) / max(200.0, sv))
    eff_frac = clamp(min(kin, alpha * 0.992) * (1.0 - 0.02 * math.exp(-3.0 * (alpha - kin + 0.2))), 0.05, 0.975)
    eff = eff_frac * 100.0
    outlet_nox = inlet_nox * (1.0 - eff_frac)
    nh3_slip = max(0.2, (alpha - eff_frac) * inlet_nox)

    bed_depth = Vcat / (W * W)
    dp = 180.0 + layers * 95.0 + 0.5 * air["density"] * face_vel * face_vel * (3.2 + 8.5 * bed_depth)
    energy_kw = calculate_fan_power_kw(Q, dp) + 2.5
    nox_mol_hr = (inlet_nox * 1e-6) * (Q * air["normal_factor"] * 3600.0 / 0.022414)
    nh3_kghr = nox_mol_hr * alpha * 0.01703
    removal_kghr = (inlet_nox * (46.01 / 22.414) * 1e-6) * (Q * air["normal_factor"]) * 3600.0 * eff_frac
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, nh3_kghr * 0.85 + Vcat * 0.35)

    return {
        "deviceId": "scr",
        "collectionEfficiency": round(eff, 2),
        "outletConcentration": round(outlet_nox, 1),
        "outletUnit": "ppm",
        "removalRateKgHr": round(removal_kghr, 2),
        "pressureDropPa": round(dp, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "NH₃ Slip", "value": round(nh3_slip, 1), "unit": "ppm"},
    }


def simulate_thermal_oxidizer(params: dict[str, Any]) -> dict[str, Any]:
    D = max(0.4, num(params, "chamber_diameter", 1.6))
    L = max(0.8, num(params, "chamber_length", 5.0))
    Tcomb = clamp(num(params, "combustion_temp", 820.0), 500.0, 1200.0)
    o2_pct = clamp(num(params, "oxygen_pct", 6.0), 0.5, 21.0)
    hr_pct = clamp(num(params, "heat_recovery_pct", 70.0), 0.0, 96.0)
    q_norm = max(0.2, num(params, "inlet_flow_nm3s", 2.5))
    inlet_voc = max(20.0, num(params, "inlet_voc_mg", 2200.0))

    T_in = 45.0
    T_K = Tcomb + 273.15
    area = math.pi * D * D / 4.0
    vol = area * L
    hot_flow = q_norm * (T_K / 273.15)
    tau = vol / hot_flow

    k_rate = 5.8e7 * ((o2_pct / 6.0) ** 0.55) * math.exp(-148000.0 / (8.314 * T_K))
    eff = clamp((1.0 - math.exp(-k_rate * tau)) * 100.0, 15.0, 99.99)
    outlet_voc = inlet_voc * (1.0 - eff / 100.0)

    preheat = T_in + (hr_pct / 100.0) * (Tcomb - T_in)
    gross_kw = q_norm * 1.293 * 1.08 * max(0.0, Tcomb - preheat) * 1.06
    voc_credit = (inlet_voc * 1e-6) * q_norm * (eff / 100.0) * 42000.0
    fuel_kw = max(0.0, gross_kw - voc_credit)
    fuel_nm3hr = (fuel_kw * 3600.0) / 36500.0

    air_hot = get_air_properties(Tcomb)
    vel_hot = hot_flow / area
    dp = (350.0 + hr_pct * 14.0) + 0.5 * air_hot["density"] * vel_hot * vel_hot * 3.5
    energy_kw = calculate_fan_power_kw(q_norm, dp)
    removal_kghr = (inlet_voc * 1e-6) * q_norm * 3600.0 * (eff / 100.0)
    hourly_cost, annual_cost = calculate_operating_cost(energy_kw, 0.0, fuel_nm3hr * 0.38 + 1.2)

    return {
        "deviceId": "thermal_oxidizer",
        "collectionEfficiency": round(eff, 3),
        "outletConcentration": round(outlet_voc, 2),
        "outletUnit": "mg/Nm³",
        "removalRateKgHr": round(removal_kghr, 2),
        "pressureDropPa": round(dp, 1),
        "energyConsumptionKw": round(energy_kw, 2),
        "waterConsumptionM3Hr": 0.0,
        "operatingCostUsdHr": round(hourly_cost, 2),
        "annualOperatingCostUsdYr": round(annual_cost, 0),
        "specificMetric": {"label": "Residence Time (τ)", "value": round(tau, 2), "unit": "s"},
    }
