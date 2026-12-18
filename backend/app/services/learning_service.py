"""Admin-published learning materials and student completion records."""
import base64
import hashlib
from urllib.parse import urlparse

import pymupdf

from ..repositories.workspace_repository import WorkspaceRepository
from .errors import ValidationError


class LearningService:
    def __init__(self):
        self.repo = WorkspaceRepository()

    def validate(self, data, upload=None, existing=None):
        values = {}
        for name, limit in (("title", 120), ("topic", 80), ("description", 1500)):
            value = data.get(name, (existing or {}).get(name, ""))
            if not isinstance(value, str) or not 2 <= len(value.strip()) <= limit:
                raise ValidationError(f"Provide a {name} of 2–{limit} characters.")
            values[name] = value.strip()
        for name, allowed, default in (("level", ("Beginner", "Intermediate", "Advanced"), "Beginner"),
                                       ("status", ("draft", "published", "archived"), "draft")):
            value = data.get(name, (existing or {}).get(name, default))
            if value not in allowed:
                raise ValidationError(f"Invalid {name}.")
            values[name] = value
        outcomes = data.get("outcomes", (existing or {}).get("outcomes", []))
        if (not isinstance(outcomes, list) or len(outcomes) > 12 or
                any(not isinstance(v, str) or not 2 <= len(v.strip()) <= 250 for v in outcomes)):
            raise ValidationError("Provide up to 12 short learning outcomes.")
        values["outcomes"] = [v.strip() for v in outcomes]
        from .career_service import ROLES
        role = data.get("role", (existing or {}).get("role", "")) or ""
        if not isinstance(role, str) or (role and role not in ROLES):
            raise ValidationError("Select a supported target role.")
        values["role"] = role
        url = data.get("url", (existing or {}).get("url", "")) or ""
        if not isinstance(url, str) or len(url) > 500:
            raise ValidationError("Provide a valid HTTPS resource link.")
        url = url.strip()
        try:
            parsed = urlparse(url)
            valid = parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password
        except ValueError:
            valid = False
        if url and not valid:
            raise ValidationError("Resource links must use HTTPS without credentials.")
        values["url"] = url
        references = data.get("references", (existing or {}).get("references", []))
        if not isinstance(references, list) or len(references) > 10:
            raise ValidationError("Provide up to 10 HTTPS reference links.")
        cleaned = []
        for reference in references:
            if not isinstance(reference, str) or len(reference) > 500:
                raise ValidationError("Provide valid HTTPS reference links.")
            reference = reference.strip()
            try:
                parsed = urlparse(reference)
                valid = parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password
            except ValueError:
                valid = False
            if not valid:
                raise ValidationError("Reference links must use HTTPS without credentials.")
            if reference != url and reference not in cleaned:
                cleaned.append(reference)
        values["references"] = cleaned
        if upload and upload.filename:
            if not upload.filename.lower().endswith(".pdf"):
                raise ValidationError("Upload a PDF file.")
            raw = upload.stream.read(4 * 1024 * 1024 + 1)
            if len(raw) > 4 * 1024 * 1024 or not raw.startswith(b"%PDF-"):
                raise ValidationError("Upload a valid PDF up to 4 MB.")
            try:
                with pymupdf.open(stream=raw, filetype="pdf") as doc:
                    if doc.is_encrypted or not 1 <= doc.page_count <= 300:
                        raise ValueError("Invalid PDF")
            except Exception as exc:
                raise ValidationError("Use an unencrypted, readable PDF with at most 300 pages.") from exc
            values.update(pdf_data=base64.b64encode(raw).decode("ascii"),
                          pdf_name="learning-material.pdf")
        if not values["url"] and not cleaned and not values.get("pdf_data") and not (existing or {}).get("pdf_name"):
            raise ValidationError("Add an HTTPS reference link or upload a PDF.")
        return values

    @staticmethod
    def public(row):
        return {**{k: v for k, v in row.items() if k != "pdf_data"}, "has_pdf": bool(row.get("pdf_name"))}

    def save(self, data, upload=None, key=None):
        existing = self.repo.get("learning_resources", key) if key else None
        if key and not existing:
            raise ValidationError("Resource not found.", 404)
        changes = self.validate(data, upload, existing)
        row = (self.repo.update("learning_resources", key, changes) if key else
               self.repo.create("learning_resources", changes))
        return self.public(row)

    def list(self, user, admin=False):
        rows = self.repo.list("learning_resources", exclude=("pdf_data",))
        completed = {r["resource_id"] for r in self.repo.list("learning_completions", user["id"]) if r.get("completed")}
        return [{**self.public(r), "has_pdf": bool(r.get("pdf_name")), "completed": r["id"] in completed}
                for r in rows if admin or r.get("status") == "published"]

    def resource(self, key, admin=False):
        row = self.repo.get("learning_resources", key)
        if not row or (not admin and row.get("status") != "published"):
            raise ValidationError("Resource not found.", 404)
        return row

    def complete(self, user, key, completed):
        self.resource(key)
        if type(completed) is not bool:
            raise ValidationError("Completed must be true or false.")
        digest = hashlib.sha256(f"{user['id']}:{key}".encode()).hexdigest()
        existing = self.repo.get("learning_completions", digest, user["id"])
        if existing:
            self.repo.update("learning_completions", digest, {"completed": completed}, user["id"])
        elif completed:
            try:
                self.repo.create("learning_completions", {"user_id": user["id"], "resource_id": key,
                                  "completed": True}, key=digest)
            except ValidationError as exc:
                if exc.status_code != 409:
                    raise
        return {"completed": completed}
