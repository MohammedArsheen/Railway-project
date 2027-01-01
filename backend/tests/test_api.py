import tempfile
import unittest
import time
import sqlite3
from pathlib import Path
from fastapi.testclient import TestClient
import main


class RailVisionAPITest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.original_path = main.DB_PATH
        main.DB_PATH = Path(self.tmp.name) / "telemetry.sqlite3"
        self.client = TestClient(main.app)
        self.path = "/api/train/12635/coach/GS1"

    def tearDown(self):
        self.client.close()
        main.DB_PATH = self.original_path
        self.tmp.cleanup()

    def post(self, **params):
        return self.client.post(self.path, params=params)

    def test_known_train_coach_count_and_seed_provenance(self):
        response = self.client.get("/api/train/12635")
        self.assertEqual(response.status_code, 200)
        coaches = response.json()["coaches"]
        self.assertEqual(len(coaches), 13)
        self.assertTrue(all(c["source"] == "seeded_demo" and c["observed_at"] is None for c in coaches))

    def test_all_trains_and_health(self):
        data = self.client.get("/api/trains").json()
        self.assertEqual(len(data), 4)
        self.assertEqual(self.client.get("/api/health").json()["database"], "online")

    def test_unknown_train_and_coach(self):
        self.assertEqual(self.client.get("/api/train/NOT-A-TRAIN").status_code, 404)
        self.assertEqual(self.client.post("/api/train/12635/coach/UNKNOWN", params={"occupancy": 65, "passenger_count": 65}).status_code, 404)

    def test_update_readback_and_provenance(self):
        r = self.post(occupancy=65, passenger_count=65, source="synthetic")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "Medium")
        self.assertEqual(r.json()["source"], "synthetic")
        coaches = self.client.get("/api/train/12635").json()["coaches"]
        coach = next(c for c in coaches if c["coach_id"] == "GS1")
        self.assertEqual(coach["occupancy_percentage"], 65)
        self.assertEqual(coach["telemetry_status"], "fresh")

    def test_reject_invalid_input_and_inconsistent_counts(self):
        before = self.client.get("/api/train/12635").json()
        for occupancy, count in [(-1, 0), (101, 3), (40, -1), (65, 5)]:
            r = self.post(occupancy=occupancy, passenger_count=count)
            self.assertEqual(r.status_code, 422)
        self.assertEqual(self.client.get("/api/train/12635").json(), before)

    def test_staleness_persistence_and_no_fake_live_values(self):
        self.assertEqual(self.post(occupancy=17, passenger_count=17, source="camera", model_name="test-model", inference_ms=12).status_code, 200)
        with sqlite3.connect(main.DB_PATH) as db:
            db.execute("UPDATE observations SET observed_at=?", (time.time() - 30,))
        # A fresh client opens the same persisted state.
        with TestClient(main.app) as other:
            coach = other.get("/api/train/12635").json()["coaches"][0]
        self.assertEqual(coach["passenger_count"], 17)
        self.assertEqual(coach["telemetry_status"], "stale")
        self.assertEqual(coach["source"], "camera")

    def test_capacity_and_bounds_including_over_capacity(self):
        r = self.client.post("/api/train/12635/coach/D1", params={"occupancy": 100, "passenger_count": 36, "source": "manual"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["capacity"], 30)
        self.assertEqual(r.json()["occupancy_percentage"], 100)
