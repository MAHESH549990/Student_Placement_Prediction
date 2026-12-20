"""Ownership scoped storage for career workflows."""
from datetime import datetime, timezone
from threading import RLock
import uuid

from flask import current_app
from pymongo.errors import DuplicateKeyError, PyMongoError

from ..extensions import mongo_configured, mongo_database
from ..services.errors import StorageUnavailable
from ..services.errors import ValidationError
from .json_store import read_list, write_list

_lock = RLock()
COLLECTIONS = {"career_plans", "interview_sessions", "assessment_attempts", "resume_reports",
               "portfolio_reports", "companies", "placement_drives", "applications", "notifications",
               "training_tasks", "audit_logs", "question_bank", "learning_resources", "learning_completions",
               "certificate_attempts", "certificates", "coding_attempts", "daily_challenges",
               "interview_schedules", "staff_grants", "career_shares", "cohort_memberships",
               "notification_preferences", "email_outbox", "portfolio_entries"}


class WorkspaceRepository:
    def _collection(self, name):
        if name not in COLLECTIONS:
            raise ValueError("Unknown collection")
        return mongo_database()[name] if mongo_configured() else None

    def _path(self, name):
        return current_app.config["DATA_DIR"] / (name + ".json")

    def list(self, name, owner=None, exclude=()):
        try:
            coll = self._collection(name)
            query = {"user_id": owner} if owner else {}
            if coll is not None:
                coll.create_index([("user_id", 1), ("created_at", -1)])
                projection = {"_id": 0, **{key: 0 for key in exclude}}
                return [{k: v for k, v in d.items() if k != "_id" and k not in exclude} for d in coll.find(query, projection).sort("created_at", -1).limit(5000)]
            rows = read_list(self._path(name))
            return [{k: v for k, v in r.items() if k not in exclude} for r in rows if not owner or r.get("user_id") == owner]
        except PyMongoError as exc:
            raise StorageUnavailable() from exc

    def get(self, name, key, owner=None):
        try:
            coll = self._collection(name)
            if coll is not None:
                return coll.find_one({"id": key, **({"user_id": owner} if owner else {})}, {"_id": 0})
            return next((r for r in self.list(name, owner) if r["id"] == key), None)
        except PyMongoError as exc:
            raise StorageUnavailable() from exc

    def find_field(self, name, field, value):
        """Look up a public random reference without exposing the internal key."""
        try:
            coll = self._collection(name)
            if coll is not None:
                coll.create_index(field, unique=True)
                return coll.find_one({field: value}, {"_id": 0})
            return next((r for r in self.list(name) if r.get(field) == value), None)
        except PyMongoError as exc:
            raise StorageUnavailable() from exc

    def page(self, name, owner=None, offset=0, limit=25, exclude=()):
        """Bounded, stable pagination for new administrative views."""
        try:
            coll = self._collection(name)
            if coll is not None:
                query = {"user_id": owner} if owner else {}
                projection = {"_id": 0, **{key: 0 for key in exclude}}
                total = coll.count_documents(query)
                rows = list(coll.find(query, projection).sort([("created_at", -1), ("_id", -1)]).skip(offset).limit(limit))
                return rows, total
            rows = self.list(name, owner, exclude)
            return rows[offset:offset + limit], len(rows)
        except PyMongoError as exc:
            raise StorageUnavailable() from exc

    def latest_resume_skills(self, owner):
        """Read only the signed-in student's latest saved skill list."""
        if not owner:
            return []
        try:
            coll = self._collection("resume_reports")
            if coll is not None:
                report = coll.find_one(
                    {"user_id": owner}, {"profile.skills": 1, "_id": 0},
                    sort=[("created_at", -1)],
                )
            else:
                report = next(iter(self.list("resume_reports", owner)), None)
        except PyMongoError as exc:
            raise StorageUnavailable() from exc
        profile = (report or {}).get("profile")
        skills = profile.get("skills") if isinstance(profile, dict) else None
        return [s.strip() for s in skills if isinstance(s, str) and s.strip()] if isinstance(skills, list) else []

    def create(self, name, data, key=None):
        row = dict(data, id=key or str(uuid.uuid4()), created_at=datetime.now(timezone.utc).isoformat())
        try:
            coll = self._collection(name)
            if coll is not None:
                coll.insert_one(dict(row, _id=row["id"]))
            else:
                with _lock:
                    rows = read_list(self._path(name))
                    if any(r["id"] == row["id"] for r in rows):
                        raise ValidationError("Record already exists.", 409)
                    write_list(self._path(name), [row, *rows])
        except DuplicateKeyError as exc:
            raise ValidationError("Record already exists.", 409) from exc
        except PyMongoError as exc:
            raise StorageUnavailable() from exc
        return row

    def create_many(self, name, entries):
        """Insert a validated batch with one storage operation."""
        rows = [dict(entry, id=str(uuid.uuid4()), created_at=datetime.now(timezone.utc).isoformat())
                for entry in entries]
        try:
            coll = self._collection(name)
            if coll is not None:
                coll.insert_many([dict(row, _id=row["id"]) for row in rows])
            else:
                with _lock:
                    write_list(self._path(name), [*rows, *read_list(self._path(name))])
        except PyMongoError as exc:
            raise StorageUnavailable() from exc
        return rows

    def update(self, name, key, changes, owner=None, expected=None):
        query = {"id": key, **({"user_id": owner} if owner else {}), **(expected or {})}
        try:
            coll = self._collection(name)
            if coll is not None:
                result = coll.find_one_and_update(query, {"$set": changes}, return_document=True, projection={"_id": 0})
                return result
            with _lock:
                rows = read_list(self._path(name))
                for row in rows:
                    if all(row.get(k) == v for k, v in query.items()):
                        row.update(changes)
                        write_list(self._path(name), rows)
                        return row
        except PyMongoError as exc:
            raise StorageUnavailable() from exc
        return None
