"""Isolated tests for certificate integrity, scoped sharing and practice tools."""
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
import unittest

os.environ.update(PYTHON_DOTENV_DISABLED="1", APP_ENV="development", MONGO_URI="",
                  OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", MKL_NUM_THREADS="1",
                  JWT_SECRET=secrets.token_hex(32), RATELIMIT_STORAGE_URI="memory://")

from app import create_app
from app.repositories.workspace_repository import WorkspaceRepository
from app.services.certificate_service import CertificateService
from app.services.preparation_service import interview_cues
from app.services.errors import StorageUnavailable


class ReadinessTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        root = Path(cls.temp.name)
        cls.app = create_app({"TESTING": True, "DATA_DIR": root, "MODEL_STORAGE": "local",
            "MONGO_URI": "", "USERS_PATH": root / "users.json", "STUDENTS_PATH": root / "students.json",
            "SECRET_KEY": secrets.token_hex(32), "ADMIN_BOOTSTRAP_KEY": "test-admin-" * 5,
            "RATELIMIT_ENABLED": False})
        cls.client = cls.app.test_client()
        cls.ids, cls.headers = [], []
        for i in range(4):
            r = cls.client.post("/api/auth/signup", json={"name": f"Student {i}",
                "email": f"student{i}@example.test", "password": "test-password-123"}).json
            cls.ids.append(r["user"]["id"])
            cls.headers.append({"Authorization": "Bearer " + r["token"]})
        r = cls.client.post("/api/auth/signup", json={"name": "Officer", "email": "officer@example.test",
            "password": "test-password-123", "admin_code": "test-admin-" * 5}).json
        cls.admin = {"Authorization": "Bearer " + r["token"]}

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def call(self, method, path, actor=0, data=None):
        headers = self.admin if actor == "admin" else self.headers[actor]
        with self.app.test_client() as client:
            return getattr(client, method)("/api" + path, headers=headers, json=data)

    def start(self, actor=0):
        return self.call("post", "/certificates/start", actor, {"topic": "Python"}).json

    def answers(self, attempt):
        with self.app.app_context():
            row = WorkspaceRepository().get("certificate_attempts", attempt["id"])
        return {k: q["correct"] for k, q in row["questions"].items()}

    def test_certificate_integrity_and_holder(self):
        self.assertEqual(self.call("post", "/certificates/start", data={"topic": "Python", "count": 1}).status_code, 400)
        self.assertEqual(self.call("get", "/certificates", "admin").status_code, 403)
        a = self.start()
        self.assertEqual(len(a["questions"]), 10)
        self.assertNotIn("correct", a["questions"][0])
        path = "/certificates/" + a["id"] + "/submit"
        answers = self.answers(a)
        self.assertEqual(self.call("post", path, 1, {"answers": answers}).status_code, 404)
        self.assertEqual(self.call("post", path, data={"answers": dict(list(answers.items())[:1])}).status_code, 400)
        self.assertEqual(self.call("post", path, data={"answers": answers, "score": 10}).status_code, 400)
        self.assertEqual(self.call("post", path, data={"answers": {**answers, next(iter(answers)): True}}).status_code, 400)
        failed = {k: (v + 1) % 4 for k, v in answers.items()}
        result = self.call("post", path, data={"answers": failed}).json
        self.assertFalse(result["passed"])
        self.assertIsNone(result["certificate"])
        self.assertEqual(self.call("post", path, data={"answers": answers}).status_code, 409)
        b = self.start(1)
        result = self.call("post", "/certificates/" + b["id"] + "/submit", 1, {"answers": self.answers(b)}).json
        code = result["certificate"]["public_code"]
        client = self.app.test_client()
        wrong = client.post("/api/certificates/verify", json={"code": code, "holder": "Another Person"}).json
        right = client.post("/api/certificates/verify", json={"code": code, "holder": " student 1 "}).json
        self.assertFalse(wrong["match"])
        self.assertNotIn("topic", wrong)
        self.assertTrue(right["match"])
        self.assertNotIn("holder_name", right)
        self.assertNotIn("user_id", right)
        self.assertEqual(self.call("post", "/certificates/start", 1, {"topic": "Python"}).status_code, 409)

    def test_recovery_after_issuance_failure_and_concurrent_retries(self):
        a = self.start(2)
        answers = self.answers(a)
        path = "/certificates/" + a["id"]
        with patch.object(CertificateService, "issue", side_effect=StorageUnavailable()), patch.object(self.app.logger, "exception"):
            self.assertEqual(self.call("post", path + "/submit", 2, {"answers": answers}).status_code, 503)
        self.assertEqual(self.call("post", path + "/recover", 0).status_code, 404)
        def retry(_):
            return self.call("post", path + "/recover", 2)
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(retry, range(4)))
        self.assertTrue(all(r.status_code == 200 for r in results))
        self.assertEqual(len({r.json["certificate"]["public_code"] for r in results}), 1)
        self.assertEqual(len(self.call("get", "/certificates", 2).json["records"]), 1)
        self.assertEqual(self.call("post", path + "/submit", 2, {"answers": answers}).status_code, 200)

    def test_certificate_threshold_and_short_attempt_cannot_recover(self):
        a = self.start(3)
        answers = self.answers(a)
        wrong = dict(list(answers.items())[:3])
        failed = {k: (v + 1) % 4 if k in wrong else v for k, v in answers.items()}
        path = "/certificates/" + a["id"]
        self.assertEqual(self.call("post", path + "/submit", 3, {"answers": failed}).json["score"], 7)
        self.assertFalse(self.call("post", path + "/recover", 3).json["passed"])
        b = self.start(3)
        answers = self.answers(b)
        passed = {k: (v + 1) % 4 if i < 2 else v for i, (k, v) in enumerate(answers.items())}
        result = self.call("post", "/certificates/" + b["id"] + "/submit", 3, {"answers": passed}).json
        self.assertEqual(result["score"], 8)
        self.assertTrue(result["passed"])

    def test_public_verification_rate_limit(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            app = create_app({"TESTING": True, "DATA_DIR": root, "MONGO_URI": "",
                "MODEL_STORAGE": "local", "RATELIMIT_ENABLED": True,
                "SECRET_KEY": secrets.token_hex(32), "RATELIMIT_STORAGE_URI": "memory://"})
            client = app.test_client()
            for _ in range(20):
                self.assertEqual(client.post("/api/certificates/verify", json={"code": "x", "holder": "x"},
                    environ_base={"REMOTE_ADDR": "192.0.2.25"}).status_code, 200)
            self.assertEqual(client.post("/api/certificates/verify", json={"code": "x", "holder": "x"},
                environ_base={"REMOTE_ADDR": "192.0.2.25"}).status_code, 429)

    def test_prediction_report_is_admin_only_paginated_and_minimal(self):
        from app.repositories.student_repository import StudentRepository
        with self.app.app_context():
            StudentRepository().create({"id": "test-report-row", "user_id": self.ids[0],
                "email": "private@example.test", "prediction": "Not Placed", "probability": .3,
                "model_version": "demo-test", "demo_model": True, "created_at": "2026-01-01T00:00:00+00:00"})
        self.assertEqual(self.call("get", "/admin/prediction-report", 0).status_code, 403)
        self.assertEqual(self.call("get", "/admin/prediction-report?size=101", "admin").status_code, 400)
        report = self.call("get", "/admin/prediction-report?page=1&size=1", "admin").json
        self.assertEqual(report["records"][0]["demo_model"], True)
        self.assertNotIn("email", report["records"][0])
        self.assertNotIn("user_id", report["records"][0])
        self.assertIn("not verified", report["notice"])

    def test_scoped_grants_memberships_and_sharing_revocation(self):
        def grant(actor, role, cohort, active=True):
            return self.call("post", "/admin/staff-grants", "admin",
                {"user_id": self.ids[actor], "role": role, "cohort": cohort, "active": active})
        self.assertEqual(self.call("post", "/admin/staff-grants", 0, {}).status_code, 403)
        self.assertEqual(self.call("get", "/staff/dashboard", 0).status_code, 403)
        grant(0, "recruiter", "A")
        grant(1, "member", "A")
        grant(2, "member", "B")
        grant(3, "faculty", "B")
        self.call("post", "/career-sharing", 1, {"enabled": True})
        self.call("post", "/career-sharing", 2, {"enabled": True})
        view = lambda: self.call("get", "/staff/dashboard", 0).json["views"][0]["shared_portfolios"]
        self.assertEqual([p["name"] for p in view()], ["Student 1"])
        self.call("post", "/career-sharing", 1, {"enabled": False})
        self.assertEqual(view(), [])
        self.call("post", "/career-sharing", 1, {"enabled": True})
        grant(1, "member", "A", False)
        self.assertEqual(view(), [])
        grant(1, "member", "A", True)
        grant(0, "recruiter", "A", False)
        self.assertEqual(self.call("get", "/staff/dashboard", 0).status_code, 403)
        self.assertEqual(self.call("get", "/staff/access", 0).json["roles"], [])
        faculty = self.call("get", "/staff/dashboard", 3).json["views"][0]
        self.assertEqual(faculty["students"], 1)
        self.assertNotIn("shared_portfolios", faculty)

    def test_faculty_topic_aggregates_suppress_small_groups(self):
        for actor in range(3):
            self.call("post", "/admin/staff-grants", "admin", {"user_id": self.ids[actor],
                "role": "member", "cohort": "Aggregate", "active": True})
            with self.app.app_context():
                WorkspaceRepository().create("assessment_attempts", {"user_id": self.ids[actor],
                    "status": "complete", "category": "Aggregate SQL", "score": actor, "total": 2})
        self.call("post", "/admin/staff-grants", "admin", {"user_id": self.ids[3],
            "role": "faculty", "cohort": "Aggregate", "active": True})
        views = self.call("get", "/staff/dashboard", 3).json["views"]
        view = next(v for v in views if v["cohort"] == "Aggregate")
        self.assertEqual(view["practice_gaps"], [{"topic": "Aggregate SQL", "assessed": 3, "below_threshold": 2}])
        self.assertNotIn("user_id", str(view))
        self.call("post", "/admin/staff-grants", "admin", {"user_id": self.ids[0],
            "role": "member", "cohort": "Aggregate", "active": False})
        views = self.call("get", "/staff/dashboard", 3).json["views"]
        self.assertEqual(next(v for v in views if v["cohort"] == "Aggregate")["practice_gaps"], [])

    def test_cues_coding_daily_schedule_preferences_and_reporting(self):
        terms = ["http", "server", "response"]
        for answer in ("http server response", "http http http server response " * 5,
                       "The server does not provide a response over HTTP in this example at all.",
                       "HTTP is not a protocol and the server sends a response to the client in this example."):
            cue = interview_cues(answer, terms)
            self.assertIsNone(cue["coverage"])
            self.assertTrue(cue["review_flags"])
        self.assertIsNone(interview_cues("The servers respond to requests.", terms)["coverage"])
        coding = self.call("get", "/coding-practice").json
        self.assertIn("Python", coding["exercises"])
        self.assertEqual(self.call("post", "/coding-practice", data={"language": "Python", "exercise": 0,
            "choice": 1, "code": "untrusted"}).status_code, 400)
        self.assertTrue(self.call("post", "/coding-practice", data={"language": "Python", "exercise": 0, "choice": 1}).json["correct"])
        self.assertEqual(self.call("post", "/daily-challenge", data={"choice": 9}).status_code, 400)
        self.assertEqual(self.call("post", "/daily-challenge", data={"choice": 1}).status_code, 200)
        self.assertEqual(self.call("post", "/daily-challenge", data={"choice": 1}).status_code, 409)
        self.assertEqual(self.call("post", "/interview-schedule", data={"role": "Data analyst", "starts_at": "2000-01-01"}).status_code, 400)
        from datetime import datetime, timedelta, timezone
        schedule = self.call("post", "/interview-schedule", data={"role": "Data analyst",
            "starts_at": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()}).json
        self.assertEqual(self.call("post", "/interview-schedule/" + schedule["id"] + "/cancel", 1).status_code, 404)
        self.assertEqual(self.call("post", "/interview-schedule/" + schedule["id"] + "/cancel").json["status"], "cancelled")
        self.assertEqual(self.call("post", "/notification-preferences", data={"email_opt_in": True}).json["delivery"], "disabled")
        self.assertEqual(self.call("get", "/admin/readiness-report", 0).status_code, 403)
        self.assertEqual(self.call("get", "/admin/readiness-report?page=0", "admin").status_code, 400)
        report = self.call("get", "/admin/readiness-report?page=1&size=1", "admin").json
        self.assertLessEqual(len(report["records"]), 1)
        self.assertNotIn("user_id", report["records"][0] if report["records"] else {})


class DemoLockTests(unittest.TestCase):
    def test_subprocess_and_thread_lifetime(self):
        with tempfile.TemporaryDirectory() as folder:
            from app.repositories.demo_lock import acquire_demo_directory
            import threading
            errors = []
            def acquire():
                try:
                    acquire_demo_directory(Path(folder))
                except Exception as e:
                    errors.append(str(e))
            thread = threading.Thread(target=acquire)
            thread.start(); thread.join()
            self.assertEqual(errors, [])
            script = "from pathlib import Path; from app.repositories.demo_lock import acquire_demo_directory; import sys; acquire_demo_directory(Path(sys.argv[1]))"
            result = subprocess.run([sys.executable, "-c", script, folder], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("already in use", result.stderr)

    @unittest.skipUnless(hasattr(os, "fork"), "POSIX fork only")
    def test_forked_app_refuses_requests(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            app = create_app({"DATA_DIR": root, "MONGO_URI": ""})
            pid = os.fork()
            if pid == 0:
                response = app.test_client().get("/api/health")
                os._exit(0 if response.status_code == 503 else 1)
            _, status = os.waitpid(pid, 0)
            self.assertEqual(os.waitstatus_to_exitcode(status), 0)
