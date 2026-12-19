# Robot Deployment Readiness & Spatial Compatibility

**Assess buildings. Match robots. Enable deployment.**

A web workspace for evaluating whether a mobile robot can navigate a building. Upload a floor plan or use an illustrative blueprint, verify spatial measurements, compare robot requirements, and explore routes before deployment.

Built for **Code Variant · Protocol 03 · Round 2 · CV-P03-042** by **Swarup Holkar**.

[Live website](https://protocol-03-round-2.vercel.app) · [GitHub repository](https://github.com/codewithswarup108/protocol-03-round-2) · [LinkedIn](https://www.linkedin.com/in/swarupholkar21/)

## What the project does

- **Capture** a PNG or JPEG floor plan, or start with the Hospital Wing B or Warehouse Zone A blueprint.
- **Analyze** visible spatial features using optional Gemini-assisted extraction or manual placement.
- **Verify** dimensions, slopes and Wi-Fi coverage. Unverified information stays **UNKNOWN**.
- **Match** robot profiles against verified constraints using deterministic rules.
- **Simulate** manual movement or autonomous route playback, including obstacle avoidance, alternate routes, robot footprints and clearance measurements.
- **Report** readiness, blockers and prioritized improvement suggestions.

The included CareBot Lite, CargoMax AMR and CleanSweep Pro profiles are illustrative. The simulator is a planning prototype and does not control physical robots or provide safety certification.

## Run locally

Requirements are Python 3.12+ and Node.js 20+.

```bash
git clone https://github.com/codewithswarup108/protocol-03-round-2.git
cd protocol-03-round-2
python -m pip install -r backend/requirements.txt
npm install
python start.py
```

Open **http://localhost:5173**. The launcher starts FastAPI on port 8000 and Vite on port 5173. The API documentation is at **http://127.0.0.1:8000/docs**.

To run the services separately:

```bash
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

From the repository root in another terminal:

```bash
npm run dev
```

## Test the workflow

### Sample blueprints

1. Open a facility and review its features in **Verify**.
2. Choose a robot in **Match** and open **Simulate**.
3. Select **Manual navigation** to drag the robot, use the arrow keys, rotate with Q/E or the heading control, and inspect the clearance panel.
4. Select **Autonomous navigation** to play, pause or step through the evaluated route. Try CargoMax AMR and the simulated available Wi-Fi scenario to explore the bypass.
5. Change the Wi-Fi scenario to project verification or unverified to see how missing evidence affects the route. Review **Report** for the assessment.

### Uploaded floor plans

1. Create a project and upload a PNG or JPEG in **Capture**.
2. In **Analyze**, calibrate the image with two points and a known distance. Extract or place features.
3. In **Verify**, confirm the relevant measurements and connectivity.
4. Open **Simulate**. Place start, destination and waypoint nodes, then connect them around bends.
5. Enter and verify each connection's clear width and slope, link relevant features and Wi-Fi coverage, and mark walls and obstacles. Confirm the obstacle survey and save the map.
6. Select the robot and endpoints, then evaluate or run the simulation.

Missing calibration, unverified connections and required Wi-Fi evidence prevent a route from passing. Replacing an image requires reviewing its navigation map. The orange distance line measures the nearest robot-body-to-obstacle separation using the map scale.

## Technology stack

| Layer | Technology |
| --- | --- |
| Interface | React, Vite, Tailwind CSS, Lucide React |
| Visualization | SVG, Three.js |
| API | Python, FastAPI, Pydantic |
| Data | SQLAlchemy, SQLite |
| Image processing | Pillow |
| Optional AI extraction | Google Gemini |
| Hosting | Vercel |

## Configuration

Local defaults require no API key. Optional backend settings can be placed in `backend/.env`, using `backend/.env.example` as a starting point.

- `GEMINI_API_KEY` enables optional AI extraction. Without it, use manual feature placement.
- `DATABASE_URL` overrides the local SQLite database.
- `UPLOAD_DIR` overrides the local upload directory.
- `CORS_ORIGINS` configures allowed frontend origins when hosting the API separately.
- `VITE_API_BASE_URL` optionally points the frontend at a separate API origin. Leave it empty for local development and the bundled Vercel deployment.

Local data is stored under `backend/data` and is excluded from Git. The Vercel configuration deploys the Vite frontend and FastAPI backend together. Its default filesystem storage is temporary and may differ between function instances. Durable multi-user storage requires a hosted database and persistent file storage.

## Tests and build

From the repository root:

```bash
python -m pytest backend/app/tests -q
node --test src/utils/spatialNavigation.test.js src/utils/simulationPlayback.test.js
npm run build
```

## Project structure

```text
backend/app/       FastAPI routes, models, assessment and navigation services
backend/app/tests/ Backend tests
src/components/    Workspace, landing page and simulation views
src/data/          Illustrative blueprint geometry
src/services/      API client and data adapters
src/utils/         Navigation, playback and compatibility utilities
vercel.json        Frontend and backend deployment routing
```

## API highlights

- `GET /api/health` checks application and database availability.
- `GET /api/projects` and `GET /api/robots` list facilities and robot profiles.
- `POST /api/projects/{id}/evaluate` evaluates selected robot profiles.
- `POST /api/projects/{id}/simulation/scene` returns the navigation scene.
- `POST /api/projects/{id}/simulation/plan` evaluates a route using a robot ID and applicable navigation options.
- `GET/PUT /api/projects/{id}/navigation-graph` retrieves or saves a manually mapped uploaded plan.

The planner evaluates mapped connections and uses conservative footprint bounds for collision checks. AI estimates and simulated Wi-Fi scenarios are not physical measurements.
