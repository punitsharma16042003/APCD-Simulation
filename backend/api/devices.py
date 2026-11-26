"""Devices metadata endpoint."""

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/devices", tags=["devices"])

DEVICES_SUMMARY = [
    {"id": "cyclone", "name": "Cyclone Separator", "category": "particulate"},
    {"id": "baghouse", "name": "Baghouse Fabric Filter", "category": "particulate"},
    {"id": "esp", "name": "Electrostatic Precipitator (ESP)", "category": "particulate"},
    {"id": "venturi", "name": "Venturi Wet Scrubber", "category": "particulate"},
    {"id": "settling", "name": "Gravity Settling Chamber", "category": "particulate"},
    {"id": "packed_bed", "name": "Packed-Bed Absorption Tower", "category": "gaseous"},
    {"id": "carbon_adsorber", "name": "Activated Carbon Adsorber", "category": "gaseous"},
    {"id": "fgd", "name": "Flue Gas Desulfurization (FGD)", "category": "gaseous"},
    {"id": "scr", "name": "Selective Catalytic Reduction (SCR)", "category": "gaseous"},
    {"id": "thermal_oxidizer", "name": "Thermal Oxidizer (TO / RTO)", "category": "gaseous"},
]


@router.get("")
def list_devices():
    return {"devices": DEVICES_SUMMARY}


@router.get("/{device_id}")
def get_device(device_id: str):
    for d in DEVICES_SUMMARY:
        if d["id"] == device_id:
            return d
    raise HTTPException(status_code=404, detail=f"Unknown device '{device_id}'")
