# RailVision | Coach Occupancy Monitoring

A full-stack educational prototype for exploring coach occupancy monitoring. Numeric telemetry from an explicitly selected edge source is sent to a local API, durably stored in SQLite and displayed in a React dashboard.

**Status:** local software prototype, not an official railway service. Train details and timetables are illustrative. No actual railway CCTV connection, production deployment, camera coverage, or real-world person-counting accuracy is claimed.

## Functional workflow

```mermaid
flowchart LR
  A[Authorized video or camera] --> B[YOLO person detections]
  B --> C[Count, source, model, latency]
  D[Explicit synthetic demo] --> C
  C --> E[Validated FastAPI endpoint]
  E --> F[SQLite observation store]
  F --> G[React dashboard]
  G --> H[Fresh or stale source label]
```

- All 13 configured coaches per train are mapped from the API response; no fixed 22-coach requirement.
- Counts and occupancy are validated against configured capacity. Unknown coach IDs and inconsistent inputs are rejected.
- Telemetry persists across API restarts. Reports older than 20 seconds are marked stale.
- API mode defaults to unavailable values until a report is received; connection failure never substitutes random data.
- The explicit illustrative demo mode is separate from API mode and does not overwrite persisted observations.
- Camera, recorded-video, manual and synthetic reports are labeled. Camera availability is inferred only from fresh camera-source reports; model and latency fields are reported by the client and are not independently attested.
- Zone crowd density, luggage density, passenger flow, exact seat positions and railway schedules are not measured by the current system.

**Stack:** Python, FastAPI, Pydantic, SQLite, OpenCV, Ultralytics YOLO, React, Vite, REST APIs.

## Run locally

Requirements: Python 3.10+ and Node.js 22.12+ (see Vite requirements). Use a Python virtual environment.

```bash
git clone https://github.com/MohammedArsheen/Railway-project.git
cd Railway-project/backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

From the repository root in a second terminal:

```bash
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173/. The dev server proxies API requests to port 8000. Backend interactive documentation is at http://127.0.0.1:8000/docs. All demo trains have illustrative schedules.

## Test data flow deliberately

From the repository root using the same Python environment, first send an explicitly synthetic observation:

```bash
python edge_ai/inference.py --demo --once
```

The dashboard should show a labeled **synthetic test** report for train 12635, coach GS1, at 25% occupancy. A manual API request is also possible:

```bash
curl -X POST "http://127.0.0.1:8000/api/train/12635/coach/GS1?occupancy=65&passenger_count=65&source=synthetic"
```

The value 65% should appear after the next poll. Without another update it becomes unavailable after the freshness window. In **Illustrative demo** mode, use peak/off-peak controls; they do not write to the database.

### Authorized video or camera

For recorded video, use `python edge_ai/inference.py --video /path/to/authorized-video.mp4`. Use a video you have permission to process. The first use may need to download YOLO weights. Only successful model results are sent.

For a real authorized camera, copy `edge_ai/config.yaml` to `edge_ai/config.local.yaml`, configure the camera source and matching train/coach/capacity locally, then run `python edge_ai/inference.py --config edge_ai/config.local.yaml --camera`. Alternatively use the local `RAILVISION_CAMERA` environment variable. Do not commit camera credentials or identifiable footage. Missing camera or model never falls back to simulation.

## Verified tests

Run from the repository root after installation (do not start other servers on ports 8000/5173 while running integration tests).

```bash
cd backend
python -m pip install httpx
python -m unittest discover -s tests -v
cd ../frontend
node --test src/telemetry.test.js
npm run build
cd ..
python tests/run_dom_integration.py
```

The local React DOM integration uses the actual FastAPI server and Vite proxy; synthetic input is sent to the backend and rendered by React. It exercises 13-coach mapping, coach source, platform filter, demo mode isolation, controlled connection loss and recovery. The runner then checks SQLite persistence across an actual API restart and verifies the explicit edge demo/missing-camera paths.

**January 2, 2027 verification:** seven backend tests, five frontend data-logic tests, the React DOM integration regression, process-restart/edge checks, and the production frontend build passed. A full Chromium browser regression is provided separately at `tests/e2e_browser.py`; browser execution was unavailable in the test environment. The tests do not establish real CCTV inference accuracy.

Optional real-browser test on a machine with a working Playwright Chromium installation:

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/e2e_browser.py
```

## Repository structure

- `backend/` — FastAPI, SQLite observation store and API tests
- `edge_ai/` — explicitly selected synthetic, recorded-video or camera telemetry client
- `frontend/` — React dashboard, source/status logic and tests
- `tests/` — local DOM/HTTP integration and optional full-browser regression

## Deployment and next steps

This application is restricted to local development by default. Add authentication, transport security, user authorization, secure camera configuration, retention controls, and operational monitoring before any network deployment. Validate counts against annotated, consented video from actual coach viewpoints; report count error and failure cases. Validate camera-origin trust before accepting camera-labelled telemetry in production.
