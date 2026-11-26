"""Parameter range and engineering validity validation."""

from typing import Any

PARAMETER_BOUNDS: dict[str, dict[str, tuple[float, float]]] = {
    "cyclone": {
        "body_diameter": (0.2, 3.0),
        "body_height": (0.3, 5.0),
        "cone_height": (0.4, 6.0),
        "inlet_width": (0.05, 0.8),
        "inlet_height": (0.1, 1.5),
        "outlet_diameter": (0.08, 1.5),
        "gas_flow_rate": (0.2, 25.0),
        "gas_temperature": (20.0, 650.0),
        "inlet_pm": (100.0, 50000.0),
        "particle_diameter": (1.0, 100.0),
        "particle_density": (500.0, 6000.0),
    },
    "baghouse": {
        "num_bags": (4.0, 120.0),
        "bag_diameter": (0.1, 0.25),
        "bag_length": (1.5, 7.5),
        "gas_flow_rate": (0.2, 15.0),
        "gas_temperature": (20.0, 280.0),
        "cleaning_interval": (2.0, 60.0),
        "inlet_pm": (100.0, 30000.0),
    },
    "esp": {
        "plate_height": (1.5, 12.0),
        "plate_length": (1.5, 14.0),
        "num_plates": (4.0, 30.0),
        "plate_spacing": (0.18, 0.45),
        "applied_voltage": (20.0, 85.0),
        "migration_velocity": (0.02, 0.25),
        "gas_flow_rate": (1.0, 80.0),
    },
    "venturi": {
        "throat_diameter": (0.12, 1.2),
        "throat_length": (0.2, 2.0),
        "gas_flow_rate": (0.5, 25.0),
        "liquid_gas_ratio": (0.4, 4.0),
        "nozzle_pressure": (1.0, 6.0),
    },
}


def validate_parameters(device_id: str, params: dict[str, Any]) -> list[str]:
    """Return a list of validation errors if parameters fall outside safe numerical bounds."""
    errors: list[str] = []
    bounds = PARAMETER_BOUNDS.get(device_id, {})

    for key, (lo, hi) in bounds.items():
        if key in params:
            try:
                val = float(params[key])
            except (TypeError, ValueError):
                errors.append(f"Parameter '{key}' must be numeric.")
                continue
            if val < lo or val > hi:
                errors.append(f"Parameter '{key}' ({val}) is outside allowable range [{lo}, {hi}].")

    if device_id == "cyclone":
        D = float(params.get("body_diameter", 0.6))
        De = float(params.get("outlet_diameter", 0.25))
        if De >= D:
            errors.append(f"Vortex finder diameter ({De}) must be strictly smaller than body diameter ({D}).")

    return errors
