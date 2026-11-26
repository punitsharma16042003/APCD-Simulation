"""APCD LAB FastAPI Backend Entrypoint."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.devices import router as devices_router
from backend.api.projects import router as projects_router
from backend.api.simulations import router as simulations_router
from backend.database.database import Base, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="APCD LAB — Industrial Air Pollution Control Simulator API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(devices_router)
app.include_router(simulations_router)
app.include_router(projects_router)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "apcd-lab-backend", "devices": 10}
