"""Private readiness tools and explicitly scoped staff views."""
from datetime import datetime, timedelta, timezone
import hashlib
import re

from ..repositories.workspace_repository import WorkspaceRepository
from ..repositories.user_repository import UserRepository
from ..repositories.student_repository import StudentRepository
from .certificate_service import CertificateService, digest
from .career_service import ROLES, RESOURCES
from .errors import ValidationError
from .resume_skills import listed_skills

# Static code-reading exercises. No submitted code is evaluated or executed.
EXERCISES = {
    "Python": [
        ("len([x for x in range(4) if x % 2])", ["1", "2", "3", "4"], 1, "The odd values are 1 and 3."),
        ("len(set([1, 1, 2, 3]))", ["2", "3", "4", "5"], 1, "Sets keep unique values."),
        ("sum(range(1, 5))", ["9", "10", "15", "14"], 1, "The range contains 1 through 4."),
        ("[1, 2, 3][::-1]", ["[1, 2, 3]", "[3, 2, 1]", "[2, 1]", "Error"], 1, "A negative step reverses the slice."),
    ],
    "JavaScript": [
        ("[1, 2, 3].map(x => x * 2).join(',')", ["1,2,3", "2,4,6", "6", "Error"], 1, "map doubles each value."),
        ("[0, 1, 2].filter(Boolean).length", ["0", "1", "2", "3"], 2, "Zero is falsy."),
        ("typeof null", ["null", "undefined", "object", "number"], 2, "typeof null returns object."),
    ],
    "SQL": [
        ("SELECT COUNT(*) FROM (SELECT 1 UNION ALL SELECT 1) AS t", ["0", "1", "2", "Error"], 2, "UNION ALL preserves duplicates."),
        ("SELECT COALESCE(NULL, 4)", ["NULL", "4", "0", "Error"], 1, "COALESCE returns the first non-null value."),
    ],
}
DAILY = [
    ("What is 20% of 150?", ["20", "30", "35", "40"], 1, "Multiply 150 by 0.2."),
    ("What comes next: 3, 6, 12, 24?", ["30", "36", "48", "50"], 2, "Each number doubles."),
    ("Choose the correct sentence.", ["They is ready", "They are ready", "They be ready", "They am ready"], 1, "They takes are."),
    ("What is the average of 4, 8 and 12?", ["6", "8", "10", "12"], 1, "24 divided by 3 is 8."),
    ("All squares are rectangles. Which follows?", ["All rectangles are squares", "Squares are rectangles", "No squares are rectangles", "None"], 1, "The premise states this directly."),
]


def utcnow():
    return datetime.now(timezone.utc)


class ReadinessService:
    def __init__(self):
        self.repo = WorkspaceRepository()
        self.users = UserRepository()
        self.cert = CertificateService()

    @staticmethod
    def _question(item):
        prompt, options, correct, explanation = item
        return {"prompt": prompt, "options": options, "correct": correct, "explanation": explanation}

    @staticmethod
    def _public(q):
        return {"question": q["prompt"], "options": q["options"]}

    def coding(self, user, data=None):
        if data is None:
            return {"languages": list(EXERCISES), "exercises": self.coding_catalog(),
                    "history": self.repo.list("coding_attempts", user["id"])[:30],
                    "mode": "Code reading only. Submitted code is never executed."}
        if set(data) != {"language", "exercise", "choice"}:
            raise ValidationError("Provide language, exercise and choice.")
        language, index, choice = data["language"], data["exercise"], data["choice"]
        if (not isinstance(language, str) or language not in EXERCISES or type(index) is not int
                or not 0 <= index < len(EXERCISES[language]) or type(choice) is not int or not 0 <= choice < 4):
            raise ValidationError("Invalid exercise or choice.")
        q = self._question(EXERCISES[language][index])
        return self.repo.create("coding_attempts", {"user_id": user["id"], "language": language,
            "exercise": index, "correct": choice == q["correct"], "explanation": q["explanation"]})

    def coding_catalog(self):
        return {language: [self._public(self._question(q)) for q in items] for language, items in EXERCISES.items()}

    def daily(self, user, data=None):
        day = utcnow().date()
        q = self._question(DAILY[day.toordinal() % len(DAILY)])
        key = digest(user["id"], day.isoformat())
        existing = self.repo.get("daily_challenges", key, user["id"])
        if data is not None:
            if set(data) != {"choice"} or type(data["choice"]) is not int or not 0 <= data["choice"] < 4:
                raise ValidationError("Select one answer.")
            if existing:
                raise ValidationError("Today's challenge is already completed.", 409)
            existing = self.repo.create("daily_challenges", {"user_id": user["id"], "day": day.isoformat(),
                "correct": data["choice"] == q["correct"]}, key=key)
        days = {r["day"] for r in self.repo.list("daily_challenges", user["id"]) if r.get("correct")}
        cursor = day if day.isoformat() in days else day - timedelta(days=1)
        streak = 0
        while cursor.isoformat() in days:
            streak += 1
            cursor -= timedelta(days=1)
        return {"day": day.isoformat(), "streak": streak, "completed": bool(existing),
                "correct": existing.get("correct") if existing else None,
                "question": None if existing else self._public(q),
                "explanation": q["explanation"] if existing else None,
                "timezone": "UTC"}

    def portfolio(self, user):
        owner = user["id"]
        resources = {r["id"]: r.get("title") for r in self.repo.list("learning_resources", exclude=("pdf_data",))}
        lessons = [{"title": resources.get(r["resource_id"]) or "Learning resource"}
                   for r in self.repo.list("learning_completions", owner) if r.get("completed")]
        return {"certificates": [self.cert.private(r) for r in self.repo.list("certificates", owner)],
                "lessons": lessons,
                "roadmaps": [{"role": r.get("target_role"), "tasks": len(r.get("tasks", [])),
                              "completed": sum(t.get("status") == "complete" for t in r.get("tasks", []))}
                             for r in self.repo.list("career_plans", owner)],
                "sharing": bool((self.repo.get("career_shares", owner, owner) or {}).get("enabled")),
                "note": "Certificates are unproctored records. Roadmap completion is self-reported."}

    def sharing(self, user, data=None):
        owner = user["id"]
        if data is None:
            return {"enabled": bool((self.repo.get("career_shares", owner, owner) or {}).get("enabled"))}
        if set(data) != {"enabled"} or type(data["enabled"]) is not bool:
            raise ValidationError("Provide a sharing preference.")
        row = self.repo.get("career_shares", owner, owner)
        if row:
            self.repo.update("career_shares", owner, {"enabled": data["enabled"]}, owner)
        else:
            self.repo.create("career_shares", {"user_id": owner, "enabled": data["enabled"]}, key=owner)
        return {"enabled": data["enabled"]}

    def grants(self, data=None):
        if data is not None:
            if set(data) != {"user_id", "role", "cohort", "active"} or type(data["active"]) is not bool:
                raise ValidationError("Provide a student ID, staff role and cohort.")
            target, role, cohort = data["user_id"], data["role"], data["cohort"]
            if (not isinstance(target, str) or not isinstance(role, str) or role not in ("recruiter", "faculty", "member")
                    or not isinstance(cohort, str) or not re.fullmatch(r"[A-Za-z0-9 _-]{1,50}", cohort)
                    or not (account := self.users.find_by_id(target)) or account["role"] != "student"):
                raise ValidationError("Use an existing student ID, valid role and cohort.")
            name = "cohort_memberships" if role == "member" else "staff_grants"
            key = digest(target, role, cohort)
            if not self.repo.get(name, key):
                self.repo.create(name, {"user_id": target, "role": role, "cohort": cohort, "active": data["active"]}, key=key)
            else:
                self.repo.update(name, key, {"active": data["active"]})
        return {"grants": self.repo.list("staff_grants"), "memberships": self.repo.list("cohort_memberships")}

    def access(self, user):
        return {"roles": sorted({r["role"] for r in self.repo.list("staff_grants", user["id"]) if r.get("active")})}

    def staff_dashboard(self, user):
        grants = [r for r in self.repo.list("staff_grants", user["id"]) if r.get("active")]
        if not grants:
            raise ValidationError("Staff access has not been granted.", 403)
        shares = {r["user_id"] for r in self.repo.list("career_shares") if r.get("enabled")}
        members = self.repo.list("cohort_memberships")
        views = []
        for grant in grants:
            ids = {m["user_id"] for m in members if m["cohort"] == grant["cohort"] and m.get("active")}
            if grant["role"] == "recruiter":
                entries = []
                for owner in sorted(ids & shares):
                    account = self.users.find_by_id(owner)
                    if account:
                        entries.append({"name": account["name"], "certificates": [
                            {"topic": c["topic"], "issued_at": c["issued_at"], "policy": c["policy"]}
                            for c in self.repo.list("certificates", owner)]})
                views.append({"role": "recruiter", "cohort": grant["cohort"], "shared_portfolios": entries})
            else:
                certificates = sum(len(self.repo.list("certificates", owner)) for owner in ids)
                # Only aggregate topic observations for cohorts of at least three.
                # Keep individual test results and identities out of this view.
                topic_results = {}
                if len(ids) >= 3:
                    for owner in ids:
                        latest = {}
                        for attempt in self.repo.list("assessment_attempts", owner):
                            if attempt.get("status") == "complete":
                                latest.setdefault(attempt.get("category"), attempt)
                        for topic, attempt in latest.items():
                            if topic and attempt.get("total", 0) > 0:
                                topic_results.setdefault(topic, []).append(attempt["score"] / attempt["total"] < .7)
                views.append({"role": "faculty", "cohort": grant["cohort"], "students": len(ids),
                              "assessment_records": certificates,
                              "practice_gaps": [{"topic": topic, "assessed": len(values), "below_threshold": sum(values)}
                                  for topic, values in sorted(topic_results.items()) if len(values) >= 3],
                              "gap_note": "Latest practice result per student and topic. Topics with fewer than three students are hidden."})
        return {"views": views}

    def jobs(self, user):
        from .placement_service import PlacementService
        placement = PlacementService()
        rows = self.repo.list("placement_drives")
        result = []
        for drive in rows:
            if drive.get("status") != "open" or drive.get("deadline", "") < utcnow().date().isoformat():
                continue
            check = placement.eligibility(user, drive)
            result.append({"id": drive["id"], "title": drive["title"], "company": drive["company"],
                "role": drive["role"], "deadline": drive["deadline"], "source_url": drive.get("source_url"),
                "eligibility": check["status"], "skills": [c for c in check["checks"] if not c["mandatory"]]})
        result.sort(key=lambda d: (d["eligibility"] != "Eligible", -sum(bool(s["met"]) for s in d["skills"]), d["deadline"]))
        return {"drives": result, "note": "Published drives are ordered by eligibility and recorded skill matches. Check eligibility before applying."}

    def schedule(self, user, data=None):
        if data is None:
            return {"sessions": self.repo.list("interview_schedules", user["id"])}
        if set(data) != {"role", "starts_at"} or not isinstance(data["role"], str) or data["role"] not in ROLES:
            raise ValidationError("Choose a role and a future time.")
        try:
            when = datetime.fromisoformat(data["starts_at"].replace("Z", "+00:00"))
            if when.tzinfo is None or not utcnow() < when < utcnow() + timedelta(days=90):
                raise ValueError()
        except (ValueError, TypeError, AttributeError):
            raise ValidationError("Provide a future time with timezone, within 90 days.")
        row = self.repo.create("interview_schedules", {"user_id": user["id"], "role": data["role"],
            "starts_at": when.astimezone(timezone.utc).isoformat(), "status": "planned"})
        return row

    def cancel_schedule(self, user, key):
        row = self.repo.update("interview_schedules", key, {"status": "cancelled"}, user["id"], {"status": "planned"})
        if not row:
            raise ValidationError("Planned session not found.", 404)
        return row

    def reminders(self, user):
        now = utcnow()
        for row in self.repo.list("interview_schedules", user["id"]):
            if row.get("status") != "planned":
                continue
            when = datetime.fromisoformat(row["starts_at"])
            if timedelta(0) <= when - now <= timedelta(hours=24):
                key = digest("interview-reminder", row["id"])
                if not self.repo.get("notifications", key):
                    try:
                        self.repo.create("notifications", {"user_id": user["id"], "type": "interview",
                            "message": "A planned interview practice session is due within 24 hours.", "read_at": None}, key=key)
                    except ValidationError as exc:
                        if exc.status_code != 409:
                            raise

    def preferences(self, user, data=None):
        owner = user["id"]
        row = self.repo.get("notification_preferences", owner, owner)
        if data is not None:
            if set(data) != {"email_opt_in"} or type(data["email_opt_in"]) is not bool:
                raise ValidationError("Provide an email preference.")
            values = {"email_opt_in": data["email_opt_in"]}
            if row:
                row = self.repo.update("notification_preferences", owner, values, owner)
            else:
                row = self.repo.create("notification_preferences", {"user_id": owner, **values}, key=owner)
        return {"email_opt_in": bool(row and row["email_opt_in"]), "delivery": "disabled"}

    def report(self, page, size):
        if not 1 <= page <= 100000 or not 1 <= size <= 100:
            raise ValidationError("Page must be positive and size between 1 and 100.")
        rows, total = self.repo.page("certificates", offset=(page-1)*size, limit=size,
                                     exclude=("holder_name", "public_code", "user_id", "attempt_id"))
        return {"records": [{k: r.get(k) for k in ("topic", "score", "issued_at", "policy")} for r in rows],
                "total": total, "page": page, "size": size}

    def prediction_report(self, page, size):
        if not 1 <= page <= 100000 or not 1 <= size <= 100:
            raise ValidationError("Page must be positive and size between 1 and 100.")
        rows, total = StudentRepository().report_page((page - 1) * size, size)
        return {"records": rows, "total": total, "page": page, "size": size,
                "notice": "These are model estimates, not verified placement outcomes. Synthetic models do not establish real-world accuracy."}
