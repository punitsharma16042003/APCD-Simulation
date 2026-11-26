"""Simulation API endpoints dispatching to per-APCD engineering solvers."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database.database import get_db
from backend.database.models import SimulationRun
from backend.engines.baghouse.model import simulate_baghouse
from backend.engines.esp.model import simulate_esp
from backend.engines.other.models import (
    simulate_carbon_adsorber,
    simulate_cyclone,
    simulate_fgd,
    simulate_packed_bed,
    simulate_scr,
    simulate_settling,
    simulate_thermal_oxidizer,
)
from backend.engines.venturi.model import simulate_venturi
from backend.validation.parameter_validation import validate_parameters

router = APIRouter(prefix="/api/simulations", tags=["simulations"])

SOLVERS = {
    "cyclone": simulate_cyclone,
    "baghouse": simulate_baghouse,
    "esp": simulate_esp,
    "venturi": simulate_venturi,
    "settling": simulate_settling,
    "packed_bed": simulate_packed_bed,
    "carbon_adsorber": simulate_carbon_adsorber,
    "fgd": simulate_fgd,
    "scr": simulate_scr,
    "thermal_oxidizer": simulate_thermal_oxidizer,
}


class SimulationRequest(BaseModel):
    device_id: str = Field(..., description="APCD device identifier")
    params: dict[str, Any] = Field(default_factory=dict)
    strict_validation: bool = False


@router.post("/run")
def run_simulation_endpoint(req: SimulationRequest, db: Session = Depends(get_db)):
    solver = SOLVERS.get(req.device_id)
    if not solver:
        raise HTTPException(status_code=404, detail=f"Unsupported device_id '{req.device_id}'")

    errors = validate_parameters(req.device_id, req.params)
    if req.strict_validation and errors:
        raise HTTPException(status_code=422, detail={"validation_errors": errors})

    result = solver(req.params)
    result["validationErrors"] = errors

    run_record = SimulationRun(
        device_id=req.device_id,
        efficiency=float(result["collectionEfficiency"]),
        pressure_drop_pa=float(result["pressureDropPa"]),
        params=req.params,
    )
    db.add(run_record)
    db.commit()

    return result
