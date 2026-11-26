"""SQLAlchemy ORM models for saved APCD projects and simulation history."""

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, Integer, JSON, String
from backend.database.database import Base


class SavedProject(Base):
    __tablename__ = "saved_projects"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    device_id = Column(String(64), nullable=False, index=True)
    params = Column(JSON, nullable=False)
    results = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), nullable=False, index=True)
    efficiency = Column(Float, nullable=False)
    pressure_drop_pa = Column(Float, nullable=False)
    params = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
