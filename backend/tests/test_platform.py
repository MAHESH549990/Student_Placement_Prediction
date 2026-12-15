"""Integration checks using isolated local storage and synthetic accounts."""
import tempfile
import unittest
from pathlib import Path

from app import create_app


class PlatformTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        root = Path(cls.temp.name)
        cls.app = create_app({"TESTING": True, "DATA_DIR": root, "MODEL_PATH": root / "model.joblib",
            "MODEL_VERSIONS_PATH": root / "versions", "MODEL_STORAGE": "local", "MONGO_URI": "",
            "USERS_PATH": root / "users.json", "STUDENTS_PATH": root / "students.json",
            "SECRET_KEY": "test-secret-" * 5, "ADMIN_BOOTSTRAP_KEY": "test-admin-" * 5,
            "RATELIMIT_ENABLED": False})
        cls.client = cls.app.test_client()
        cls.headers = []
        for n in range(2):
            response = cls.client.post("/api/auth/signup", json={"name": f"Demo {n}",
                "email": f"demo{n}@example.test", "password": "test-password-123"})
            cls.headers.append({"Authorization": "Bearer " + response.json["token"]})

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def setUp(self):
        # Keep each workflow independent while reusing the trained test model.
        root = Path(self.temp.name)
        for path in root.glob("*.json"):
            if path.name != "users.json":
                path.unlink()

    def test_workflows(self):
        first, second = self.headers
        self.assertEqual(self.client.get("/api/progress").status_code, 401)
        self.assertEqual(self.client.get("/api/admin/analytics", headers=first).status_code, 403)
        profile = {"cgpa": 7.4, "tenth_percentage": 75, "twelfth_percentage": 72,
            "aptitude_score": 70, "communication_score": 70, "technical_skills": "Python",
            "projects": 2, "internships": 1, "backlogs": 0, "degree": "Computer Science"}
        self.assertEqual(self.client.post("/api/predict", headers=first, json={"sgpa": 7}).status_code, 400)
        self.assertEqual(self.client.post("/api/predict", headers=first, json={**profile,
            "technical_skills": "random text"}).status_code, 400)
        response = self.client.post("/api/students", headers=first, json=profile)
        self.assertEqual(response.status_code, 201, response.json)
        row = response.json["student"]
        self.assertTrue(row["demo_model"])
        self.assertNotIn("aptitude_score", row["explanation"]["contributions"])
        self.assertNotIn("communication_score", row["explanation"]["contributions"])
        self.assertAlmostEqual(row["explanation"]["baseline"] + sum(row["explanation"]["contributions"].values()),
                               row["probability"], places=2)
        scenario = self.client.post("/api/simulations", headers=first, json={"changes": {"projects": 3}})
        self.assertEqual(scenario.status_code, 200, scenario.json)
        self.assertEqual(scenario.json["model_version"], row["model_version"])
        self.assertEqual(len(self.client.get("/api/students", headers=first).json["students"]), 1)
        self.assertEqual(self.client.get("/api/students", headers=second).json["students"], [])
        plan = self.client.post("/api/career-plans", headers=first,
            json={"role": "Backend developer", "hours": 10, "duration": 60}).json["plan"]
        url = f"/api/career-plans/{plan['id']}/tasks/1"
        self.assertEqual(self.client.patch(url, headers=second, json={"status": "complete"}).status_code, 404)
        self.assertEqual(self.client.patch(url, headers=first, json={"status": "complete"}).status_code, 200)
        test = self.client.post("/api/assessments/start", headers=first,
            json={"category": "Quantitative", "difficulty": "Easy", "count": 1}).json
        self.assertNotIn("answer", test["questions"][0])
        url = f"/api/assessments/{test['id']}/submit"
        answers = {test["questions"][0]["id"]: 1}
        self.assertEqual(self.client.post(url, headers=second, json={"answers": answers}).status_code, 404)
        self.assertEqual(self.client.post(url, headers=first, json={"answers": answers}).status_code, 200)
        self.assertEqual(self.client.post(url, headers=first, json={"answers": answers}).status_code, 409)
        self.assertEqual(self.client.post(f"/api/assessments/{test['id']}/confirm", headers=first).status_code, 200)
        self.assertEqual(self.client.get("/api/reports/readiness", headers=first).status_code, 200)
        self.assertEqual(self.client.get("/api/admin/questions", headers=first).status_code, 403)
        self.assertEqual(self.client.get("/api/resume-reports", headers=second).json["reports"], [])
        interview = self.client.post("/api/interviews", headers=first,
            json={"role": "Backend developer", "kind": "technical", "difficulty": "Medium", "count": 1}).json
        answer = self.client.post(f"/api/interviews/{interview['id']}/answers", headers=first,
            json={"answer": "The HTTP server returns a response to the client."})
        self.assertEqual(answer.json["status"], "complete")

    def test_admin_drive(self):
        response = self.client.post("/api/auth/signup", json={"name": "Officer", "email": "officer@example.test",
            "password": "test-password-123", "admin_code": "test-admin-" * 5})
        admin = {"Authorization": "Bearer " + response.json["token"]}
        student = self.headers[0]
        self.client.post("/api/students", headers=student, json={"cgpa": 8, "tenth_percentage": 80,
            "twelfth_percentage": 80, "backlogs": 0, "projects": 2, "internships": 1,
            "technical_skills": "Python", "degree": "Computer Science"})
        drive = self.client.post("/api/drives", headers=admin, json={"title": "Demo drive", "company": "Example",
            "role": "Backend developer", "deadline": "2099-01-01", "min_cgpa": 7, "max_backlogs": 1}).json
        self.assertEqual(self.client.get(f"/api/drives/{drive['id']}/eligibility", headers=student).json["status"], "Eligible")
        application = self.client.post(f"/api/drives/{drive['id']}/apply", headers=student).json
        self.assertEqual(self.client.post(f"/api/drives/{drive['id']}/apply", headers=student).status_code, 409)
        self.assertEqual(self.client.patch(f"/api/admin/applications/{application['id']}", headers=student,
            json={"stage": "Shortlisted"}).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/admin/applications/{application['id']}", headers=admin,
            json={"stage": "Placed"}).status_code, 409)
        self.assertEqual(self.client.patch(f"/api/admin/applications/{application['id']}", headers=admin,
            json={"stage": "Shortlisted"}).status_code, 200)
        self.assertEqual(self.client.get("/api/admin/reports/assessments.csv", headers=admin).status_code, 200)


if __name__ == "__main__":
    unittest.main()
