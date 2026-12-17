"""Placement drives and verified application outcomes."""
from datetime import date, datetime, timezone
import hashlib
import math
from .career_service import ROLES
from .errors import ValidationError
from ..repositories.workspace_repository import WorkspaceRepository
from ..repositories.student_repository import StudentRepository
from .resume_skills import find_skills, listed_skills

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

    @staticmethod
    def _number(value, maximum, whole=False):
        # Older records may contain strings. Never turn a blank or invalid count into zero.
        if isinstance(value, bool):
            return None
        try:
            number = float(value)
        except (TypeError, ValueError, OverflowError):
            return None
        if not math.isfinite(number) or not 0 <= number <= maximum:
            return None
        if whole:
            return int(number) if number.is_integer() else None
        return number

    def _assessment(self, user, drive):
        rows = self.students.list_for_user({"id": user["id"], "role": "student"}, 1)
        record = rows[0] if rows else {}
        nested = record.get("features")
        profile = {**nested, **record} if isinstance(nested, dict) else record
        checks = []
        for key, threshold, op in (("cgpa", drive["min_cgpa"], "min"), ("backlogs", drive["max_backlogs"], "max")):
            value = self._number(profile.get(key), 10 if key == "cgpa" else 100, whole=key == "backlogs")
            result = None if value is None else (value >= threshold if op == "min" else value <= threshold)
            checks.append({"criterion": key, "required": threshold, "actual": value, "met": result,
                           "mandatory": True, "operator": op})
        missing = [c["criterion"] for c in checks if c["met"] is None]
        if any(c["met"] is False for c in checks):
            status = "Not eligible"
        elif missing:
            status = "Insufficient information"
        else:
            status = "Eligible"
        if not rows:
            note = "No placement check is saved for this account. Complete one to check your CGPA and active backlogs."
        elif missing:
            names = {"cgpa": "cumulative CGPA", "backlogs": "active backlog count"}
            note = "Complete a new placement check with your " + " and ".join(names[k] for k in missing) + "."
        else:
            note = "Eligibility uses the CGPA and active backlogs from your latest placement check."
        return profile, {"status": status, "checks": checks, "missing_fields": missing,
                         "assessment_date": record.get("created_at"), "note": note}

    @staticmethod
    def _application_key(user_id, drive_id):
        return hashlib.sha256((user_id + ":" + drive_id).encode()).hexdigest()

    def eligibility(self, user, drive):
        profile, result = self._assessment(user, drive)
        primary = profile.get("technical_skills")
        skills = primary if isinstance(primary, list) else [primary]
        skills = [s.strip() for s in skills if isinstance(s, str) and s.strip()]
        resume = listed_skills(self.repo.latest_resume_skills(user["id"]))
        assessment = {skill for entry in skills for skill in find_skills(entry)}
        for required in drive["skills"]:
            sources = []
            if required in assessment:
                sources.append("Placement check")
            if required in resume:
                sources.append("Resume")
            result["checks"].append({"criterion": required, "mandatory": False, "sources": sources,
                                     "met": bool(sources) if skills or resume else None})
        key = self._application_key(user["id"], drive["id"])
        application = self.repo.get("applications", key, user["id"])
        result["application_stage"] = application["stage"] if application else None
        result["accepting_applications"] = drive.get("status") == "open" and drive["deadline"] >= date.today().isoformat()
        return result

    def apply(self, user, drive_id):
        drive = self.repo.get("placement_drives", drive_id)
        if not drive or drive.get("status") != "open" or drive["deadline"] < date.today().isoformat():
            raise ValidationError("Drive unavailable or deadline passed.", 409)
        _, result = self._assessment(user, drive)
        if result["status"] != "Eligible":
            message = result["note"] if result["missing_fields"] else "Your latest placement check does not meet the academic requirements."
            raise ValidationError(message, 409)
        # A deterministic identifier enforces uniqueness in MongoDB and local storage.
        key = self._application_key(user["id"], drive_id)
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
