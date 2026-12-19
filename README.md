# Robot Deployment Readiness & Spatial Compatibility

**Assess Buildings. Match Robots. Enable Deployment.**

Protocol 03 — National-Level Hackathon Build (`CV-P03-042`).

An interactive architectural intelligence workspace that evaluates building floor plans against autonomous robot clearance, slope, and Wi-Fi requirements — flagging every unverified AI estimate as `UNKNOWN` until human confirmation.

---

## Deployment workflow

The overview compares building constraints with a selected robot. The workflow includes Capture, Analyze, Verify, Match, Simulate, and Report. The Hospital Wing B simulation uses a connected illustrative schematic with project measurements and a selectable simulated Wi-Fi verification. CargoMax stops before D2, searches the verified graph, and takes the bypass when feasible. Select **Unverified (demo)** or **Project verification** to see the no-route outcome with the default seed data.

The backend uses Dijkstra on independently evaluated edges. Corridor containment and obstacle checks use a conservative bounding circle derived from the robot footprint. Doorway clearance, slope and Wi-Fi are evaluated from the project or the explicitly selected demo scenario. The Hospital Wing B schematic is illustrative. Uploaded plans support a manually mapped navigation graph. All robot specifications and seeded measurements are demonstration data. This is a planning prototype, not a physical controller or safety certification.

The simulation endpoint is `POST /api/projects/hospital-wing-b/simulation/plan` with `robot_id` and `wifi_scenario` (`project`, `available`, or `unknown`). Planning does not change stored verification.

## Simulate an uploaded floor plan

1. Create or open a project and upload a PNG or JPEG floor plan in Capture.
2. In Analyze, calibrate the image using two points and a known distance. Run AI extraction when configured, or place features manually.
3. In Verify, confirm measurements and Wi-Fi coverage for the relevant features.
4. Open Simulate. Place start, goal and waypoint nodes on the image. Connect them with straight segments, adding waypoints around bends.
5. For each connection, enter its minimum clear width and maximum slope, link applicable features and the verified Wi-Fi zone, then confirm the connection.
6. Draw walls and obstacles as rectangles. Confirm the complete wall and obstacle survey, then save the navigation map.
7. Select a robot, start and destination. Evaluate the route and start playback.

Unknown measurements, missing Wi-Fi verification, unverified connections, missing calibration and footprint collisions prevent a route from being cleared. Replacing the image requires reviewing the map and verifying measurements again. Mapping and verification are manual. The image alone cannot establish physical dimensions or connectivity.

Uploaded projects use `GET/PUT /api/projects/{id}/navigation-graph` and `POST /api/projects/{id}/simulation/plan` with `robot_id`, `start_id` and `goal_id`.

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

For a single-command launch from the repository root, install dependencies and run

```powershell
python -m pip install -r backend/requirements.txt
npm install
python start.py
```

Open `http://localhost:5173`. Select **Launch simulation** on the overview. The launcher expects ports 8000 and 5173 to be free.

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
cd backend
python -m pytest app/tests -v
```

### Frontend Production Build
```bash
npm run build
node --test src/utils/simulationPlayback.test.js
```

## Manual navigation workspace

Open a facility's simulation workspace and select **Manual navigation**. Choose a robot, start and destination, then start a trial. Drag the robot or focus the map and use the arrow keys. Rotate with the handle, Q/E or the heading field. The workspace supports touch dragging, zoom, pan, undo, reset and JSON trial export.

Hospital Wing B includes the D2 clearance conflict and a bypass. Choose CargoMax AMR and the simulated available Wi-Fi scenario to explore the bypass. Choose unverified Wi-Fi to demonstrate a route that cannot be completed with verified constraints.

Uploaded plans require calibration, mapped connections with verified widths and slopes, linked feature and Wi-Fi verification where applicable, and a confirmed obstacle survey. Unmapped or unverified areas cannot be accepted as deployment-ready. Coordinates are shown in pixels when calibration is unavailable.

The simulation uses SVG map coordinates, oriented operating envelopes for passage width and conservative swept bounds for obstacle collision. Turns use a conservative envelope. Speed comes from pointer timing and is simulated. The app has no physical robot or live sensor connection and does not certify safety.

The manual workspace can display a recalculated route guide over verified connections. The orange measurement line joins the nearest points on the physical robot body and mapped obstacle. The distance panel also shows the operating envelope and center-to-obstacle distance. Measurements use the calibrated map scale.

Run the navigation tests with `node --test src/utils/spatialNavigation.test.js src/utils/simulationPlayback.test.js`. Backend tests also check playback against the shared validator when Node.js is installed.
