# APCD LAB — Industrial Air Pollution Control 3D Simulator

**DESIGN · SIMULATE · ANALYZE · OPTIMIZE**

## TO EXPLORE CLICK HERE  https://punitsharma16042003.github.io/APCD-Simulation/

APCD LAB is a Blender-inspired interactive 3D engineering simulation platform for inspecting, sizing, analyzing, and optimizing **10 industrial Air Pollution Control Devices (APCDs)**.

## Supported APCD Equipment (10 Devices)

### Particulate Matter Control
1. **Cyclone Separator** — Lapple / Barth-adjusted cut diameter (`d50`), PSD integration, Shepherd-Lapple ΔP, 3D vortex & particle trajectories.
2. **Baghouse Fabric Filter** — Darcy-Forchheimer cake resistance, Air-to-Cloth ratio, fabric thermal limits, dynamic NxM bag array & pulse-jet animation.
3. **Electrostatic Precipitator (ESP)** — Deutsch-Anderson & modified Matts-Öhnfeldt, SCA, E-field (`kV/cm`), corona power & ionized plate drift.
4. **Venturi Wet Scrubber** — Calvert contacting-power ΔP, throat velocity, Sauter droplet size, water recirculation & spray atomization.
5. **Gravity Settling Chamber** — Stokes terminal settling velocity, multi-tray Howard baffles & parabolic settling tracks.

### Gaseous & Vapor Control
6. **Packed-Bed Absorption Tower** — HTU–NTU gas-film mass transfer, Eckert flooding % & irrigated ΔP.
7. **Activated Carbon Adsorber** — Wheeler-Jonas breakthrough time, Ergun bed ΔP & VOC adsorption front.
8. **Flue Gas Desulfurization (FGD)** — Wet limestone spray tower, L/G ratio, slurry pH factor, CaCO₃ feed & gypsum byproduct.
9. **Selective Catalytic Reduction (SCR)** — V₂O₅/TiO₂ catalyst temperature activity window, space velocity, NH₃/NOx ratio & NH₃ slip.
10. **Thermal Oxidizer (TO / RTO)** — Arrhenius VOC destruction kinetics (`DRE %`), hot residence time `τ`, heat recovery & natural gas fuel balance.

## Key Capabilities
- **Blender-Inspired 3D Workbench**: Perspective/Orthographic camera, XYZ Orientation Gizmo, subtle reference grid, component visibility outliner, Exploded View slider, real-time X/Y/Z Sectional Cutaway planes, and Level 2 illustrative particle/flow trajectories.
- **Live Parametric Geometry**: Changing dimensions (diameter, height, number of bags/plates, throat size, bed depth, etc.) updates the 3D geometry and engineering calculations instantaneously.
- **Parameter-to-Performance Relationship System**: Every parameter dynamically displays *Physical Effect*, *Performance Sensitivity* (computed via live solver perturbation), *Engineering Explanation*, and *Design Warnings*.
- **Analytics, Sensitivity & Optimization**: Interactive Plotly grade-efficiency curves, automated parameter sensitivity tornado & dual-axis sweeps, Baseline vs Modified comparison, cross-APCD benchmark, and constraint-driven design optimization.
- **Engineering Reports & Persistence**: Export printable PDF reports, CSV calculation sheets, and JSON design packages, plus SQLite/PostgreSQL persistence via FastAPI.


## Screenshots
![Main Dashboard](screenshots/1.png)
![Others APCD Devices](screenshots/2.png)
![Analytical and Sensitivity Dashboard](screenshots/3.png)
![Comparision Between Two Designs](screenshots/4.png)
![Equations and Database](screenshots/5.png)
![Electrostatic Precipitator](screenshots/6.png)

## Running the Application


### 1. Frontend (React + TypeScript + Three.js + Plotly)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 2. Backend (Python + FastAPI + SQLAlchemy, optional for local calculations)
```bash
uv run --with fastapi --with uvicorn --with pydantic --with sqlalchemy uvicorn backend.main:app --reload --port 8000
```
Set `DATABASE_URL=postgresql://user:pass@localhost:5432/apcd_lab` for PostgreSQL (defaults to local `apcd_lab.db` SQLite).

### 3. Tests
```bash
# Frontend simulation engine tests
cd frontend && npm test

# Backend API & physics tests
uv run --with pytest --with httpx --with fastapi --with sqlalchemy --with pydantic pytest tests/
```

## Deploying to GitHub Pages
This repository includes a ready-to-run GitHub Actions workflow at `.github/workflows/deploy-pages.yml` that runs tests, builds `frontend/dist` with relative asset paths, and deploys to GitHub Pages (with all 10 APCD 3D models and calculation engines running 100% client-side).

1. Push the `main` branch to GitHub (`origin`).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Once the workflow completes, the live app will be available at:
   `https://punitsharma16042003.github.io/APCD-Simulation/`
