"""Integration checks using isolated local storage and synthetic accounts."""
import base64
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import os
import secrets
from unittest.mock import patch

os.environ.update(PYTHON_DOTENV_DISABLED="1", APP_ENV="development", MONGO_URI="",
                  JWT_SECRET=secrets.token_hex(32), RATELIMIT_STORAGE_URI="memory://")

import jwt
import pymupdf
import tempfile
import unittest
from pathlib import Path

from app import create_app
from app.services.analytics_service import training_summary
from app.services.errors import StorageUnavailable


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

    def test_profile_validation_and_audit(self):
        headers = self.headers[0]
        profile = dict(cgpa=4.67, tenth_percentage=45, twelfth_percentage=45, projects=0,
                       internships=0, backlogs=0, degree="Computer Science", technical_skills="Python")
        def predict(**updates):
            return self.client.post("/api/predict", headers=headers, json={**profile, **updates})
        for invalid in (dict(cgpa=True), dict(backlogs=0.1), dict(cgpa="nan"),
                        dict(internships=101), dict(technical_skills="random text"), dict(degree="")):
            self.assertEqual(predict(**invalid).status_code, 400)
        result = predict().json
        self.assertEqual(result["prediction"], "Inconclusive")
        self.assertTrue(result["warnings"])
        self.assertEqual(result["probability"], predict(aptitude_score=62, communication_score=99).json["probability"])
        self.assertNotIn("confidence", result)
        self.assertTrue(any("training range" in w for w in predict(projects=90).json["warnings"]))
        self.assertGreater(predict(cgpa=9, projects=5, internships=3).json["probability"], result["probability"])

    def test_resume_matching_corrections_and_privacy(self):
        first, second = self.headers
        def upload(text, description="Python and SQL", consent="true"):
            with pymupdf.open() as doc:
                page = doc.new_page()
                page.insert_text((30, 30), text)
                return self.client.post("/api/resumes/analyze", headers=first, data={
                    "consent": consent, "description": description, "file": (BytesIO(doc.tobytes()), "test.pdf")})
        resume = "Education: Demo University\nSkills: Python, SQLite\nProjects: Data import"
        for response in (upload(""), upload(resume, consent="false"), upload("arbitrary " * 5),
                         upload(resume, "no recognizable requirements here")):
            self.assertEqual(response.status_code, 400)
        report = upload(resume).json
        self.assertEqual(report["match_percent"], 50)
        self.assertFalse(report["raw_retained"])
        self.assertEqual(report["requirements"][1]["evidence"], "")
        self.assertEqual(upload(resume, "CSS, React").json["match_percent"], 0)
        path = "/api/resume-reports/" + report["id"]
        change = {"profile": {"skills": ["Python", "SQL"]}}
        self.assertEqual(self.client.patch(path, headers=second, json=change).status_code, 404)
        edited = self.client.patch(path, headers=first, json=change).json
        self.assertEqual(edited["match_percent"], 100)
        self.assertEqual(edited["requirements"][1]["evidence"], "Student confirmed")
        self.assertTrue(edited["profile"]["education"])
        self.assertEqual(self.client.get("/api/resume-reports", headers=second).json["reports"], [])

    def test_resume_skill_aliases(self):
        headers = self.headers[0]

        def analyze(skills, role="Frontend developer", description=""):
            with pymupdf.open() as doc:
                doc.new_page().insert_text((30, 30), "Technical skills and project experience\n" + skills)
                response = self.client.post("/api/resumes/analyze", headers=headers, data={
                    "consent": "true", "role": role, "description": description,
                    "file": (BytesIO(doc.tobytes()), "skills.pdf")})
            self.assertEqual(response.status_code, 201, response.json)
            return response.json

        web = analyze("HTML5, CSS3, JS, ReactJS, a11y, Jest")
        self.assertEqual(web["match_percent"], 100)
        self.assertIn("HTML5", web["requirements"][0]["evidence"])
        web = analyze("HTML, CSS, JavaScript", description="HTML5, HTML, CSS 3, JS")
        self.assertEqual(len(web["requirements"]), 3)
        self.assertEqual(web["match_percent"], 100)
        ml = analyze("Python3, stats, Pandas, sklearn, pytest, Docker", "ML engineer")
        self.assertEqual(ml["match_percent"], 100)
        report = analyze("Machine Learning, HTML, SQLite", description="ML, scikit learn, SQL")
        self.assertEqual(report["match_percent"], 33)
        self.assertEqual([r["skill"] for r in report["requirements"] if r["matched"]], ["Machine learning"])
        corrected = self.client.patch("/api/resume-reports/" + report["id"], headers=headers,
            json={"profile": {"skills": ["ML", "scikit-learn", "SQL"]}})
        self.assertEqual(corrected.json["match_percent"], 100)

    @patch("app.services.portfolio_service.github")
    def test_portfolio(self, github):
        def analyze(url):
            return self.client.post("/api/portfolio/analyze", headers=self.headers[0], json={"url": url})
        for invalid in ("https://example.org/sample", "http://github.com/example", "https://github.com/demo/../file"):
            self.assertEqual(analyze(invalid).status_code, 400)
        github.assert_not_called()
        github.side_effect = [[{"full_name": "example/demo", "private": False}],
            {"size": 1, "language": "Python", "default_branch": "main"},
            {"tree": [{"path": p, "type": "blob"} for p in ["README.md", "tests/check.py", "requirements.txt"]]},
            {"content": base64.b64encode(b"Installation, usage and testing").decode()}]
        url = analyze("https://github.com/example").json["repositories"][0]
        report = analyze(url).json
        self.assertEqual([len(c["paths"]) for c in report["checks"]], [1, 1, 1])
        self.assertEqual(self.client.get("/api/portfolio-reports", headers=self.headers[1]).json["reports"], [])

    def test_portfolio_provider_errors(self):
        from urllib.error import HTTPError
        with patch("app.services.portfolio_service.build_opener") as opener:
            for exc, status in ((TimeoutError(), 503), (HTTPError("", 404, "", {}, None), 404),
                                (HTTPError("", 403, "", {}, None), 429)):
                opener.return_value.open.side_effect = exc
                response = self.client.post("/api/portfolio/analyze", headers=self.headers[0],
                                            json={"url": "https://github.com/example/demo"})
                self.assertEqual(response.status_code, status)

    def test_timeout_and_concurrent_grading(self):
        first = self.headers[0]
        def start():
            return self.client.post("/api/assessments/start", headers=first,
                json={"category": "Quantitative", "difficulty": "Medium", "count": 1}).json
        def submit(attempt):
            q = attempt["questions"][0]
            with self.app.test_client() as client:
                return client.post("/api/assessments/"+attempt["id"]+"/submit", headers=first,
                    json={"score": 0, "answers": {q["id"]: q["options"].index("40")}})
        attempt = start()
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(submit, [attempt, attempt]))
        self.assertEqual(sorted(r.status_code for r in responses), [200, 409])
        self.assertEqual(next(r.json["score"] for r in responses if r.status_code == 200), 1)
        from app.repositories.workspace_repository import WorkspaceRepository
        expired = start()
        with self.app.app_context():
            WorkspaceRepository().update("assessment_attempts", expired["id"],
                                         {"expires_at": "2000-01-01T00:00:00+00:00"})
        self.assertEqual(submit(expired).status_code, 409)
        self.assertEqual(len(self.client.get("/api/assessments/history", headers=first).json["attempts"]), 1)

    def test_expired_token_and_storage_failure(self):
        token = self.headers[0]["Authorization"].split()[1]
        claims = jwt.decode(token, options={"verify_signature": False})
        claims["exp"] = 1
        expired = jwt.encode(claims, self.app.config["SECRET_KEY"], algorithm="HS256")
        response = self.client.get("/api/progress", headers={"Authorization": "Bearer "+expired})
        self.assertEqual(response.status_code, 401)
        with patch("app.repositories.student_repository.StudentRepository.list_for_user",
                   side_effect=StorageUnavailable()), patch.object(self.app.logger, "exception"):
            self.assertEqual(self.client.get("/api/students", headers=self.headers[0]).status_code, 503)

    def test_unique_gaps_and_decisions(self):
        rows = [{"user_id": "a", "aptitude_score": 75}, {"user_id": "a", "aptitude_score": 20},
                {"user_id": "b", "aptitude_score": 65}, {"user_id": "c"}]
        apps = [{"stage": "Offer Received", "user_id": "a"}, {"stage": "Placed", "user_id": "b"},
                {"stage": "Rejected", "user_id": "b"}, {"stage": "Rejected", "user_id": "c"}]
        result = training_summary(rows, apps, [], [])
        self.assertEqual((result["predictions"], result["unique_students"]), (4, 3))
        self.assertEqual(result["skill_gaps"]["Legacy aptitude below 70"], 1)
        self.assertEqual(result["assessed"]["Legacy aptitude below 70"], 2)
        self.assertEqual(result["verified_rate"], .5)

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

    def test_invalid_training_data_and_retraining(self):
        import pandas as pd
        from app.services.model_service import ModelService
        from app.services.errors import ValidationError
        with self.app.app_context():
            frame = pd.read_csv(self.app.config["SAMPLE_DATASET_PATH"])
            service = ModelService()
            original = service.get_model()
            repeated = pd.concat([frame, frame.iloc[:1]])
            for bad in (repeated, frame.assign(projects=1.5), frame.assign(cgpa=11), frame.assign(placed=1)):
                with self.assertRaises(ValidationError):
                    service.train(bad, "synthetic test")
            self.assertEqual(service.get_model()["version"], original["version"])
            frame.loc[0, "cgpa"] = float("nan")
            frame.loc[1, "degree"] = None
            updated = service.train(frame, "synthetic missing inputs")
            self.assertNotEqual(updated["version"], original["version"])
            self.assertEqual(len(updated["metrics"]["cv_brier"]), 3)
            self.assertEqual(sum(b["count"] for b in updated["metrics"]["calibration"]), 66)
            self.assertTrue(service.repository.activate(original["version"]))
            self.assertEqual(service.get_model()["version"], original["version"])

    def test_interview_student_history(self):
        first, other = self.headers
        url = "/api/interviews"
        self.assertEqual(self.client.get(url, headers=first).json["sessions"], [])
        settings = {"role": "Data analyst", "kind": "HR", "difficulty": "Medium", "count": 3}
        session = self.client.post(url, headers=first, json=settings).json
        path = f"{url}/{session['id']}/answers"
        answer = {"answer": "My team reviewed the result.", "question_index": 0}
        self.assertEqual(self.client.post(path, headers=other, json=answer).status_code, 404)
        self.assertEqual(self.client.post(path, headers=first, json=answer).status_code, 200)
        self.assertEqual(self.client.post(path, headers=first, json=answer).status_code, 409)
        saved = self.client.get(url, headers=first).json["sessions"][0]
        self.assertEqual(len(saved["answers"]), 1)
        self.assertNotIn("rubric_terms", saved)
        self.assertEqual(self.client.get(url, headers=other).json["sessions"], [])
        for index in (1, 2):
            answer["question_index"] = index
            response = self.client.post(path, headers=first, json=answer)
            self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["status"], "complete")
        self.assertEqual(self.client.get(url, headers=first).json["sessions"][0], response.json)
        self.assertEqual(self.client.post(path, headers=first, json=answer).status_code, 409)

    def test_drive_eligibility_missing_profile_and_isolation(self):
        from app.services.placement_service import PlacementService
        first, other = self.headers
        with self.app.app_context():
            service = PlacementService()
            drive = service.drive({"title": "Practice", "company": "Example", "role": "Backend developer",
                                   "deadline": "2099-01-01", "min_cgpa": 7.5, "max_backlogs": 0})
        url = "/api/drives/" + drive["id"]
        def check(headers):
            result = self.client.get(url + "/eligibility", headers=headers)
            self.assertEqual(result.status_code, 200)
            return result.json

        empty = check(first)
        self.assertEqual(empty["status"], "Insufficient information")
        self.assertEqual(empty["missing_fields"], ["cgpa", "backlogs"])
        self.assertIn("No placement check", empty["note"])
        self.assertEqual(self.client.post(url + "/apply", headers=first, json={"cgpa": 9, "backlogs": 0}).status_code, 409)
        profile = {"cgpa": 7.5, "tenth_percentage": 70, "twelfth_percentage": 72, "projects": 0,
                   "internships": 0, "backlogs": 0, "technical_skills": "Python", "degree": "Computer Science"}
        saved = self.client.post("/api/students", headers=first, json=profile)
        self.assertEqual(saved.status_code, 201)
        owner = saved.json["student"]["user_id"]
        with self.app.app_context():
            service.repo.create("resume_reports", {"user_id": owner, "profile": {"skills": ["Docker"]}})
            service.repo.create("resume_reports", {"user_id": owner, "profile": {"skills": ["SQL", "flask"]}})
        result = check(first)
        self.assertEqual(result["status"], "Eligible")
        self.assertEqual(result["missing_fields"], [])
        checks = {c["criterion"]: c for c in result["checks"]}
        self.assertEqual(checks["backlogs"]["actual"], 0)
        self.assertTrue(checks["backlogs"]["met"])
        self.assertEqual(checks["Python"]["sources"], ["Placement check"])
        self.assertEqual(checks["SQL"]["sources"], ["Resume"])
        self.assertTrue(checks["Flask"]["met"])
        self.assertFalse(checks["Docker"]["met"])
        self.assertEqual(check(other), empty)
        self.assertEqual(self.client.post(url + "/apply", headers=first).status_code, 201)
        self.assertEqual(check(first)["application_stage"], "Applied")
        self.assertIsNone(check(other)["application_stage"])
        for cgpa, backlogs in [(7.49, 0), (8.1, 1)]:
            response = self.client.post("/api/students", headers=other, json={**profile, "cgpa": cgpa, "backlogs": backlogs})
            self.assertEqual(response.status_code, 201)
            self.assertEqual(check(other)["status"], "Not eligible")
            self.assertEqual(self.client.post(url + "/apply", headers=other).status_code, 409)

        with self.app.app_context():
            service.students.create({"user_id": owner, "features": {"cgpa": "7.5", "backlogs": "0"}})
            self.assertEqual(check(first)["status"], "Eligible")
            for invalid in [None, "", "NaN", -1, 0.5, False]:
                service.students.create({"user_id": owner, "cgpa": 8, "backlogs": invalid})
                partial = check(first)
                self.assertEqual(partial["missing_fields"], ["backlogs"])
                self.assertEqual(partial["status"], "Insufficient information")
            service.students.create({"user_id": owner, "sgpa": 9, "backlogs": 0})
            self.assertEqual(check(first)["missing_fields"], ["cgpa"])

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
