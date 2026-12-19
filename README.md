# Robot Deployment Readiness & Spatial Compatibility

**Assess Buildings. Match Robots. Enable Deployment.**

Protocol 03 — National-Level Hackathon Build (`CV-P03-042`).

An interactive architectural intelligence workspace that evaluates building floor plans against autonomous robot clearance, slope, and Wi-Fi requirements — flagging every unverified AI estimate as `UNKNOWN` until human confirmation.

---

## Current Progress

- **Phase 1 (Complete & Committed)** — Polished enterprise React + Tailwind + native SVG UI/UX across all five workflow screens (`Capture → Analyze → Verify → Match → Report`).
- **Phase 2 (Complete)** — Modular Python **FastAPI + SQLAlchemy + SQLite** backend with persistent storage, strict Pydantic validation, idempotent demonstration seeding, REST APIs, Pytest suite, and React frontend API integration.
- **Upcoming Phases** — Server-side floor-plan capture & upload (Phase 3), Gemini Vision extraction, final backend matching engine, route intelligence, and formal report generation.

> **Disclaimer:** Illustrative demonstration robot specifications and frontend matching rules are used in this phase. This tool is a deployment assessment prototype, not a formal safety certification system.

---

## Repository Structure

```text
├── backend/
│   ├── app/
│   │   ├── config.py             # Environment configuration
│   │   ├── database.py           # SQLAlchemy engine, WAL mode, FK pragmas, session dependency
│   │   ├── main.py               # FastAPI app, CORS, lifespan init + seed, /api/health
│   │   ├── models.py             # ORM entities: Project, Zone, RobotProfile, Assessment
│   │   ├── schemas.py            # Strict Pydantic v2 request/response schemas & validators
│   │   ├── seed.py               # Idempotent seed data (3 robots, 2 demo facilities)
│   │   ├── routers/              # projects, zones, robots, assessments routers
│   │   ├── services/             # Modular DB/domain services
│   │   └── tests/                # Pytest test suite (13 tests)
│   ├── .env.example
│   └── requirements.txt
├── src/
│   ├── components/               # Header, Sidebar, FloorPlanCanvas (SVG), Inspector, Modals, Toasts
│   │   └── screens/              # Capture, Analyze, Verify, Match, Report, WorkspaceViews
│   ├── data/                     # Static SVG architectural templates & fallback types
│   ├── services/                 # api.js, projectService.js, zoneService.js, robotService.js, assessmentService.js
│   └── utils/                    # Deterministic frontend demonstration rules engine
├── .env.example
├── package.json
└── vite.config.js                # Proxies /api -> http://127.0.0.1:8000 in dev
```

---

## Environment Configuration

### Backend (`backend/.env.example`)
Copy `backend/.env.example` to `backend/.env` only if you want to override defaults:
- `DATABASE_URL` — defaults to `sqlite:///./data/readiness.db` (persisted at `backend/data/readiness.db`, git-ignored)
- `CORS_ORIGINS` — defaults to `http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173`
- `AUTO_SEED_DEMO_DATA` — defaults to `true` (safely seeds only missing robot profiles and seeds demo projects only on an empty database)

### Frontend (`.env.example`)
- `VITE_API_BASE_URL` — optional; leave blank during `npm run dev` so Vite proxies `/api/*` directly to `http://127.0.0.1:8000`.

---

## Running Locally

### 1. Start the Backend (FastAPI + SQLite)

```bash
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI docs:
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

Database file location:
- `backend/data/readiness.db` (auto-created on first startup with WAL mode and foreign key constraints enabled).

### 2. Start the Frontend (React + Vite)

In a second terminal from the repository root:

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## API Endpoint Overview

### Health
- `GET /api/health` — Application status, version, and active SQLite connection check.

### Projects
- `GET /api/projects` — List all projects with zone counts.
- `POST /api/projects` — Create a new project.
- `GET /api/projects/{project_id}` — Retrieve project details and related spatial features.
- `PATCH /api/projects/{project_id}` — Update project metadata.
- `DELETE /api/projects/{project_id}` — Delete project and cascade-delete its zones and assessments.

### Spatial Features / Zones
- `GET /api/projects/{project_id}/zones` — List all spatial features for a project.
- `POST /api/projects/{project_id}/zones` — Create a spatial feature with strict unit/range validation.
- `GET /api/zones/{zone_id}` — Retrieve spatial feature details.
- `PATCH /api/zones/{zone_id}` — Update feature details and independent verification flags (`measurement_verified`, `slope_verified`, `wifi_verified`).
- `DELETE /api/zones/{zone_id}` — Delete a spatial feature.

Supported `feature_type` values: `doorway`, `corridor`, `ramp`, `obstacle`, `wifi_zone`, `entrance`, `intersection`, `destination`.

### Robot Profiles
- `GET /api/robots` — List seeded robot profiles (`CareBot Lite`, `CargoMax AMR`, `CleanSweep Pro`).
- `GET /api/robots/{robot_id}` — Retrieve a single robot profile (keeps `physical_width_cm` distinct from `required_clearance_cm`).

### Assessments (Storage Foundation)
- `GET /api/projects/{project_id}/assessments` — Retrieve assessment history for a project.
- `POST /api/projects/{project_id}/assessments` — Create an assessment record initialized with `status: "pending"`.

---

## Running Tests & Production Build

### Backend Tests (Pytest)
```bash
python -m pytest backend/app/tests -v
```

### Frontend Production Build
```bash
npm run build
```
