from fastapi import FastAPI, HTTPException, Query
import os
import sqlite3
import time
from pathlib import Path
from typing import Literal
from contextlib import closing
from fastapi.middleware.cors import CORSMiddleware
from models import TrainStatus, CoachOccupancy
from typing import List
import uvicorn

app = FastAPI(
    title="RailVision AI Server",
    description="Educational coach occupancy monitoring prototype",
    version="2.0.0"
)

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

def generate_backend_coaches(seed: int) -> List[CoachOccupancy]:
    coaches = []
    for pos in range(1, 14):
        is_women_only = False
        is_first_class = False
        is_differently_abled = False
        
        # Layout mapping out of 13:
        # Pos 3, 4, 5: Divyangjan (D1, D2, D3)
        # Pos 6, 7: First Class (FC1, FC2)
        # Pos 8: Women's (GS3 is WOMEN only)
        if pos in [3, 4, 5]:
            coach_id = f"D{pos-2}"
            is_differently_abled = True
        elif pos in [6, 7]:
            coach_id = f"FC{pos-5}"
            is_first_class = True
        else:
            gs_idx = pos
            if pos > 8:
                gs_idx = pos - 5
            elif pos == 8:
                gs_idx = 3
                is_women_only = True
            elif pos > 5:
                gs_idx = pos - 3
            coach_id = f"GS{gs_idx}"
            
        factor = (seed + pos * 17) % 100
        if is_differently_abled:
            occupancy_percentage = int(factor * 0.3) + 5
        elif is_first_class:
            occupancy_percentage = int(factor * 0.55) + 15
        elif is_women_only:
            occupancy_percentage = int(factor * 0.5) + 25
        else:
            if pos <= 2 or pos >= 11:
                occupancy_percentage = int(factor * 0.35) + 65
            else:
                occupancy_percentage = int(factor * 0.55) + 20
                
        max_capacity = 50 if is_first_class else (30 if is_differently_abled else 100)
        passenger_count = round((occupancy_percentage / 100) * max_capacity)
        
        status = "Low"
        color = "Green"
        if occupancy_percentage >= 75:
            status = "High"
            color = "Red"
        elif occupancy_percentage >= 40:
            status = "Medium"
            color = "Yellow"
            
        coaches.append(CoachOccupancy(
            coach_id=coach_id,
            occupancy_percentage=occupancy_percentage,
            passenger_count=passenger_count,
            capacity=max_capacity,
            status=status,
            color=color,
            is_women_only=is_women_only,
            is_first_class=is_first_class,
            is_differently_abled=is_differently_abled
        ))
    return coaches

# In-memory database initialized with realistic mock data based on the hackathon requirements
train_database = {
    "12635": TrainStatus(
        train_id="12635",
        train_name="Chennai Beach - Sengottai Express (MEMU)",
        origin_station="Chennai Beach",
        departure_time="08:35 AM",
        current_station="Tambaram (Platform 1)",
        destination_station="Sengottai",
        expected_arrival_time="09:25 AM",
        halt_duration="03 Minutes",
        coaches=generate_backend_coaches(12)
    ),
    "12612": TrainStatus(
        train_id="12612",
        train_name="Chennai Central - Mangalore Central (MEMU)",
        origin_station="Chennai Central",
        departure_time="08:37 AM",
        current_station="Tambaram (Platform 2)",
        destination_station="Mangalore Central",
        expected_arrival_time="09:28 AM",
        halt_duration="02 Minutes",
        coaches=generate_backend_coaches(45)
    ),
    "17230": TrainStatus(
        train_id="17230",
        train_name="Kakinada Port - Chennai Egmore (MEMU)",
        origin_station="Kakinada Port",
        departure_time="08:40 AM",
        current_station="Tambaram (Platform 3)",
        destination_station="Chennai Egmore",
        expected_arrival_time="09:30 AM",
        halt_duration="04 Minutes",
        coaches=generate_backend_coaches(87)
    ),
    "12685": TrainStatus(
        train_id="12685",
        train_name="Kanniyakumari - Chennai Central (MEMU)",
        origin_station="Kanniyakumari",
        departure_time="08:42 AM",
        current_station="Tambaram (Platform 4)",
        destination_station="Chennai Central",
        expected_arrival_time="09:32 AM",
        halt_duration="02 Minutes",
        coaches=generate_backend_coaches(99)
    )
}

DB_PATH = Path(os.environ.get("RAILVISION_DB", Path(__file__).with_name("railvision.sqlite3")))
FRESH_SECONDS = 20


def db_connection():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("""
        CREATE TABLE IF NOT EXISTS observations (
            train_id TEXT NOT NULL, coach_id TEXT NOT NULL,
            passenger_count INTEGER NOT NULL, occupancy INTEGER NOT NULL,
            source TEXT NOT NULL, observed_at REAL NOT NULL,
            model_name TEXT, inference_ms REAL,
            PRIMARY KEY(train_id, coach_id)
        )
    """)
    return db


def occupancy_band(value: int):
    return ("High", "Red") if value >= 75 else ("Medium", "Yellow") if value >= 40 else ("Low", "Green")


def observed_train(train_id: str, db, now: float | None = None) -> TrainStatus:
    if train_id not in train_database:
        raise HTTPException(status_code=404, detail="Train not found")
    now = time.time() if now is None else now
    train = train_database[train_id].model_copy(deep=True)
    rows = {
        row["coach_id"]: row
        for row in db.execute("SELECT * FROM observations WHERE train_id=?", (train_id,))
    }
    for coach in train.coaches:
        row = rows.get(coach.coach_id)
        if row:
            coach.passenger_count = row["passenger_count"]
            coach.occupancy_percentage = row["occupancy"]
            coach.source = row["source"]
            coach.observed_at = row["observed_at"]
            coach.model_name = row["model_name"]
            coach.inference_ms = row["inference_ms"]
            coach.telemetry_status = "fresh" if now - coach.observed_at <= FRESH_SECONDS else "stale"
            coach.status, coach.color = occupancy_band(coach.occupancy_percentage)
    return train


@app.get("/")
def read_root():
    return {"message": "RailVision API is running", "timetable": "illustrative"}


@app.get("/api/health")
def health():
    with closing(db_connection()) as db:
        db.execute("SELECT 1").fetchone()
    return {"api": "online", "database": "online", "fresh_seconds": FRESH_SECONDS,
            "timetable": "illustrative", "camera_availability": "reported_by_edge_clients"}


@app.get("/api/trains", response_model=List[TrainStatus])
def list_trains():
    with closing(db_connection()) as db:
        now = time.time()
        return [observed_train(train_id, db, now) for train_id in train_database]


@app.get("/api/train/{train_id}", response_model=TrainStatus)
def get_train_status(train_id: str):
    with closing(db_connection()) as db:
        return observed_train(train_id, db)


@app.post("/api/train/{train_id}/coach/{coach_id}", response_model=CoachOccupancy)
def update_coach_occupancy(
    train_id: str, coach_id: str,
    occupancy: int = Query(..., ge=0, le=100),
    passenger_count: int = Query(..., ge=0, le=10000),
    source: Literal["synthetic", "manual", "recorded", "camera"] = "manual",
    model_name: str | None = Query(None, max_length=100),
    inference_ms: float | None = Query(None, ge=0, le=60000),
):
    if train_id not in train_database:
        raise HTTPException(404, "Train not found")
    configured = next((c for c in train_database[train_id].coaches if c.coach_id == coach_id), None)
    if configured is None:
        raise HTTPException(404, "Unknown coach; use configured train and coach IDs")
    expected = min(100, round(100 * passenger_count / configured.capacity))
    if abs(expected - occupancy) > 1:
        raise HTTPException(422, "Occupancy is inconsistent with count and configured capacity")
    # Manual/synthetic telemetry is never classified as a camera observation.
    if source in ("synthetic", "manual"):
        model_name = None
        inference_ms = None
    now = time.time()
    with closing(db_connection()) as db:
        with db:
            db.execute("""
                INSERT INTO observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(train_id, coach_id) DO UPDATE SET
                    passenger_count=excluded.passenger_count, occupancy=excluded.occupancy,
                    source=excluded.source, observed_at=excluded.observed_at,
                    model_name=excluded.model_name, inference_ms=excluded.inference_ms
            """, (train_id, coach_id, passenger_count, expected, source, now, model_name, inference_ms))
        train = observed_train(train_id, db, now)
    return next(c for c in train.coaches if c.coach_id == coach_id)


if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000)
