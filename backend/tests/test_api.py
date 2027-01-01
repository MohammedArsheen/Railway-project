import copy
import unittest

from fastapi.testclient import TestClient
from main import app, train_database


class RailVisionAPITest(unittest.TestCase):
    def setUp(self):
        self.original = copy.deepcopy(train_database)
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        train_database.clear()
        train_database.update(self.original)

    def test_known_train(self):
        response = self.client.get("/api/train/12635")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["train_id"], "12635")
        self.assertTrue(response.json()["coaches"])

    def test_unknown_train(self):
        self.assertEqual(self.client.get("/api/train/NOT-A-TRAIN").status_code, 404)

    def test_update_and_readback(self):
        path = "/api/train/12635/coach/PORTFOLIO-TEST"
        response = self.client.post(path, params={"occupancy": 65, "passenger_count": 65})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "Medium")
        coaches = self.client.get("/api/train/12635").json()["coaches"]
        coach = next(coach for coach in coaches if coach["coach_id"] == "PORTFOLIO-TEST")
        self.assertEqual(coach["occupancy_percentage"], 65)

    def test_reject_invalid_input(self):
        coach = train_database["12635"].coaches[0].coach_id
        path = f"/api/train/12635/coach/{coach}"
        before = self.client.get("/api/train/12635").json()
        for occupancy, count in [(-1, 0), (101, 3), (40, -1)]:
            response = self.client.post(path, params={"occupancy": occupancy, "passenger_count": count})
            self.assertEqual(response.status_code, 422)
        self.assertEqual(self.client.get("/api/train/12635").json(), before)
