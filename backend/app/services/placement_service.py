"""Placement drives and verified application outcomes."""
from datetime import date, datetime, timezone
from .career_service import ROLES
from .errors import ValidationError
from ..repositories.workspace_repository import WorkspaceRepository
from ..repositories.student_repository import StudentRepository
from ..services.preparation_service import PreparationService

STAGES = ["Applied", "Shortlisted", "Interviewed", "Offer Received", "Placed", "Rejected", "Withdrawn"]
TRANSITIONS = {"Applied": {"Shortlisted", "Rejected", "Withdrawn"}, "Shortlisted": {"Interviewed", "Rejected", "Withdrawn"},
               "Interviewed": {"Offer Received", "Rejected", "Withdrawn"}, "Offer Received": {"Placed", "Withdrawn"}}


class PlacementService:
    def __init__(self):
        self.repo = WorkspaceRepository()
        self.students = StudentRepository()

    def drive(self, data):
        title, company, role = (str(data.get(k, "")).strip() for k in ("title", "company", "role"))
        if not title or not company or max(len(title), len(company)) > 120 or role not in ROLES:
            raise ValidationError("Provide a title, company and catalog role.")
        try:
            deadline = date.fromisoformat(data.get("deadline", ""))
            minimum = float(data.get("min_cgpa", 0))
            backlogs = int(data.get("max_backlogs", 0))
        except (ValueError, TypeError):
            raise ValidationError("Provide a valid deadline and eligibility limits.")
        if not 0 <= minimum <= 10 or not 0 <= backlogs <= 100:
            raise ValidationError("Invalid eligibility limits.")
        source = str(data.get("source_url", ""))[:500]
        if source and not source.startswith("https://"):
            raise ValidationError("Source URL must use HTTPS.")
        return self.repo.create("placement_drives", {"title": title, "company": company, "role": role,
            "deadline": deadline.isoformat(), "min_cgpa": minimum, "max_backlogs": backlogs,
            "skills": ROLES[role], "source_url": source, "status": "open"})

    def update_drive(self, key, data):
        existing = self.repo.get("placement_drives", key)
        if not existing:
            raise ValidationError("Drive not found.", 404)
        merged = {**existing, **data}
        title, company, role = (str(merged.get(k, "")).strip() for k in ("title", "company", "role"))
        if not title or not company or max(len(title), len(company)) > 120 or role not in ROLES:
            raise ValidationError("Provide a title, company and catalog role.")
        try:
            deadline = date.fromisoformat(merged["deadline"]).isoformat()
            minimum, backlogs = float(merged["min_cgpa"]), int(merged["max_backlogs"])
        except (ValueError, TypeError, KeyError):
            raise ValidationError("Invalid deadline or eligibility limits.")
        source, status = str(merged.get("source_url", ""))[:500], merged.get("status", "open")
        if not 0 <= minimum <= 10 or not 0 <= backlogs <= 100 or status not in ("open", "closed") or (source and not source.startswith("https://")):
            raise ValidationError("Invalid drive settings.")
        result = self.repo.update("placement_drives", key, {"title": title, "company": company, "role": role,
            "deadline": deadline, "min_cgpa": minimum, "max_backlogs": backlogs, "source_url": source,
            "status": status, "skills": ROLES[role]})
        if not result:
            raise ValidationError("Drive not found.", 404)
        return result

    def eligibility(self, user, drive):
        rows = self.students.list_for_user({"id": user["id"], "role": "student"}, 1)
        profile = rows[0] if rows else {}
        checks = []
        for key, threshold, op in (("cgpa", drive["min_cgpa"], "min"), ("backlogs", drive["max_backlogs"], "max")):
            value = profile.get(key)
            result = None if value is None else (value >= threshold if op == "min" else value <= threshold)
            checks.append({"criterion": key, "required": threshold, "actual": value, "met": result})
        skill = profile.get("technical_skills")
        for required in drive["skills"]:
            checks.append({"criterion": required, "met": PreparationService.contains(skill, required) if skill else None})
        mandatory = checks[:2]
        status = "Not eligible" if any(c["met"] is False for c in mandatory) else "Insufficient information" if any(c["met"] is None for c in mandatory) else "Eligible"
        return {"status": status, "checks": checks, "note": "Skills are recommendations; academic limits determine eligibility."}

    def apply(self, user, drive_id):
        drive = self.repo.get("placement_drives", drive_id)
        if not drive or drive.get("status") != "open" or drive["deadline"] < date.today().isoformat():
            raise ValidationError("Drive unavailable or deadline passed.", 409)
        if self.eligibility(user, drive)["status"] != "Eligible":
            raise ValidationError("Review the eligibility criteria before applying.", 409)
        # A deterministic identifier enforces uniqueness in MongoDB and local storage.
        import hashlib
        key = hashlib.sha256((user["id"] + ":" + drive_id).encode()).hexdigest()
        if self.repo.get("applications", key):
            raise ValidationError("Application already exists.", 409)
        return self.repo.create("applications", {"user_id": user["id"], "drive_id": drive_id, "stage": "Applied",
            "history": [{"stage": "Applied", "at": datetime.now(timezone.utc).isoformat()}]}, key=key)

    def stage(self, actor, key, stage):
        row = self.repo.get("applications", key)
        if not row or stage not in TRANSITIONS.get(row["stage"], set()):
            raise ValidationError("Application not found or transition not allowed.", 409)
        history = row["history"] + [{"stage": stage, "at": datetime.now(timezone.utc).isoformat(), "verified_by": actor["id"]}]
        result = self.repo.update("applications", key, {"stage": stage, "history": history}, expected={"stage": row["stage"]})
        if not result:
            raise ValidationError("Application changed. Refresh and retry.", 409)
        return result
