"""Project save/load persistence endpoints."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database.database import get_db
from backend.database.models import SavedProject

router = APIRouter(prefix="/api/projects", tags=["projects"])


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    device_id: str
    params: dict[str, Any]
    results: dict[str, Any]


@router.get("")
def list_projects(db: Session = Depends(get_db)):
    items = db.query(SavedProject).order_by(SavedProject.created_at.desc()).limit(50).all()
    return [
        {
            "id": p.id,
            "name": p.name,
            "device_id": p.device_id,
            "params": p.params,
            "results": p.results,
            "created_at": p.created_at.isoformat(),
        }
        for p in items
    ]


@router.post("")
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    proj = SavedProject(
        name=payload.name,
        device_id=payload.device_id,
        params=payload.params,
        results=payload.results,
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return {
        "id": proj.id,
        "name": proj.name,
        "device_id": proj.device_id,
        "created_at": proj.created_at.isoformat(),
    }


@router.delete("/{project_id}")
def delete_project(project_id: int, db: Session = Depends(get_db)):
    proj = db.query(SavedProject).filter(SavedProject.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(proj)
    db.commit()
    return {"deleted": project_id}
