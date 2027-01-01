# RailVision | Coach Occupancy Monitoring

A computer-vision and dashboard prototype for helping passengers and railway operators understand coach occupancy. The design separates video processing from the dashboard: the edge component can send numeric occupancy metadata to the API rather than uploading frames.

> **Project status:** educational prototype. The backend starts with seeded demonstration train/coach data; the edge client has simulation fallbacks. Read-only camera access and real railway deployment have not been independently validated. The displayed train schedules are illustrative rather than a live timetable.

## What it demonstrates

- YOLO and OpenCV-based person counting, with camera and simulated telemetry paths.
- FastAPI endpoints for train/coach status and occupancy updates.
- React/Vite dashboard showing coach occupancy and color-coded capacity bands.
- An edge-to-server architecture in which the dashboard receives counts and percentages.

## Architecture

```mermaid
flowchart LR
    V[Authorized camera or demo input] --> E[Python edge client]
    E --> Y[YOLO person detection]
    Y --> M[Coach count and occupancy estimate]
    M --> A[FastAPI server]
    A --> D[React dashboard]
    S[Simulation fallback] --> M
```

**Stack:** Python, FastAPI, Pydantic, OpenCV, Ultralytics YOLO, React, Vite, REST APIs.

## Run locally

Clone the repository; use Python 3.10+ and a supported Node.js version.

```bash
git clone https://github.com/MohammedArsheen/Railway-project.git
cd Railway-project/backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

In a second terminal from the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL printed by the terminal. The backend documentation is at http://127.0.0.1:8000/docs. Example demo train: `GET /api/train/12635`.

To send a **synthetic occupancy update** for a demonstration (not real passenger data):

```bash
curl -X POST "http://127.0.0.1:8000/api/train/12635/coach/DEMO?occupancy=65&passenger_count=65"
```

For an authorized camera, configure `edge_ai/config.yaml` with a local source and valid model weights. Run `python inference.py --config config.yaml` from `edge_ai/` in the prepared Python environment. Use an authorized source only; do not commit camera credentials, identifiable footage, or private video.

## Verification

The API smoke tests exercise seeded train retrieval, a missing train, coach update/readback, and invalid occupancy values. Run in the backend Python environment:

```bash
python -m pip install httpx
python -m unittest discover -s tests -v
```

**Local verification (January 2, 2027): 4/4 offline checks passed with Python 3.12.**

These tests use in-memory synthetic data. They do not establish detection accuracy, passenger privacy compliance, or production performance. For real-video validation, measure occupancy-count error against annotated, consented footage, and report false counts and FPS.

## Repository structure

- `backend/` — REST API and Pydantic schemas
- `edge_ai/` — camera inference client and configuration
- `frontend/` — React dashboard

## Next engineering steps

Persist state in a database, distinguish simulated and live telemetry explicitly, restrict origins and authenticate update endpoints, benchmark inference on fixed test clips, and add end-to-end dashboard tests. Deploy only after security and operational validation.
