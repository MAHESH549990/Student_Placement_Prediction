"""Trusted model artifacts and active version pointer."""
from io import BytesIO
import os
import uuid
from datetime import datetime, timezone

import joblib
from flask import current_app
from pymongo.errors import PyMongoError

from ..extensions import mongo_database
from ..services.errors import StorageUnavailable


class ModelRepository:
    def save(self, artifact):
        artifact = dict(artifact, version=str(uuid.uuid4()))
        if current_app.config["MODEL_STORAGE"] == "mongo":
            db = mongo_database()
            if db is None:
                raise StorageUnavailable()
            buffer = BytesIO()
            joblib.dump(artifact, buffer, compress=3)
            if buffer.tell() > 15_000_000:
                raise ValueError("Model artifact exceeds storage limit.")
            try:
                db.model_versions.insert_one({"_id": artifact["version"], "artifact": buffer.getvalue(),
                    "metadata": self.metadata(artifact)})
                db.model_settings.update_one({"_id": "active"}, {"$set": {"version": artifact["version"]}}, upsert=True)
            except PyMongoError as exc:
                raise StorageUnavailable() from exc
        else:
            directory = current_app.config["MODEL_VERSIONS_PATH"]
            directory.mkdir(parents=True, exist_ok=True)
            joblib.dump(artifact, directory / (artifact["version"] + ".joblib"))
            temp = current_app.config["MODEL_PATH"].with_suffix(".tmp")
            joblib.dump(artifact, temp)
            os.replace(temp, current_app.config["MODEL_PATH"])
        return artifact

    @staticmethod
    def metadata(artifact):
        return {k: artifact.get(k) for k in ("version", "name", "source", "rows", "trained_at", "metrics", "demo_model")}

    def active(self):
        if current_app.config["MODEL_STORAGE"] == "mongo":
            try:
                db = mongo_database()
                if db is None:
                    raise StorageUnavailable()
                pointer = db.model_settings.find_one({"_id": "active"})
                if not pointer:
                    legacy = current_app.config["MODEL_PATH"]
                    if legacy.exists():
                        # Only migrate the server's existing trusted artifact.
                        return self.save(joblib.load(legacy))
                    return None
                doc = db.model_versions.find_one({"_id": pointer["version"]})
                if not doc:
                    raise StorageUnavailable()
                return joblib.load(BytesIO(doc["artifact"]))
            except PyMongoError as exc:
                raise StorageUnavailable() from exc
        path = current_app.config["MODEL_PATH"]
        if not path.exists():
            return None
        artifact = joblib.load(path)
        if not artifact.get("version"):
            return self.save(artifact)
        return artifact

    def versions(self):
        if current_app.config["MODEL_STORAGE"] == "mongo":
            try:
                return [d["metadata"] for d in mongo_database().model_versions.find({}, {"metadata": 1}).sort("metadata.trained_at", -1).limit(100)]
            except PyMongoError as exc:
                raise StorageUnavailable() from exc
        directory = current_app.config["MODEL_VERSIONS_PATH"]
        return [self.metadata(joblib.load(p)) for p in sorted(directory.glob("*.joblib"))]

    def by_version(self, version):
        try:
            if str(uuid.UUID(version)) != version:
                return None
        except (ValueError, TypeError, AttributeError):
            return None
        if current_app.config["MODEL_STORAGE"] == "mongo":
            try:
                doc = mongo_database().model_versions.find_one({"_id": version})
                return joblib.load(BytesIO(doc["artifact"])) if doc else None
            except PyMongoError as exc:
                raise StorageUnavailable() from exc
        path = current_app.config["MODEL_VERSIONS_PATH"] / (version + ".joblib")
        return joblib.load(path) if path.exists() else None

    def activate(self, version):
        if not isinstance(version, str) or len(version) != 36:
            return False
        try:
            uuid.UUID(version)
        except ValueError:
            return False
        if current_app.config["MODEL_STORAGE"] == "mongo":
            try:
                db = mongo_database()
                if not db.model_versions.find_one({"_id": version}, {"_id": 1}):
                    return False
                db.model_settings.update_one({"_id": "active"}, {"$set": {"version": version}}, upsert=True)
                return True
            except PyMongoError as exc:
                raise StorageUnavailable() from exc
        path = current_app.config["MODEL_VERSIONS_PATH"] / (version + ".joblib")
        if not path.exists():
            return False
        temp = current_app.config["MODEL_PATH"].with_suffix(".tmp")
        joblib.dump(joblib.load(path), temp)
        os.replace(temp, current_app.config["MODEL_PATH"])
        return True
