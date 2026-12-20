"""Deliver inbox updates only after the underlying action succeeds."""
from flask import current_app

from ..repositories.user_repository import UserRepository
from ..repositories.workspace_repository import WorkspaceRepository
from .errors import StorageUnavailable


class NotificationService:
    def __init__(self):
        self.repo = WorkspaceRepository()

    def send(self, owner, kind, message, **details):
        if owner:
            try:
                self.repo.create("notifications", {"user_id": owner, "type": kind, "message": message,
                                                   "read_at": None, **details})
                preference = self.repo.get("notification_preferences", owner, owner)
                if preference and preference.get("email_opt_in"):
                    # A private, generic preview only. No transport is configured or invoked.
                    self.repo.create("email_outbox", {"user_id": owner, "type": kind,
                        "subject": "GradPath workspace update", "status": "preview",
                        "message": "Sign in to GradPath to review your updates."})
            except (StorageUnavailable, OSError):
                # A failed secondary write must not prompt a duplicate submission.
                current_app.logger.warning("Could not save %s notification", kind)

    def application(self, application, applicant=None):
        try:
            drive = self.repo.get("placement_drives", application["drive_id"]) or {}
            title = " · ".join(filter(None, [drive.get("title"), drive.get("company")])) or "Placement drive"
            if applicant:
                self.send(UserRepository().admin_id(), "application", f"{applicant} applied for {title}.")
            else:
                self.send(application["user_id"], "stage", f"{title} · {application['stage']}")
        except (StorageUnavailable, OSError):
            current_app.logger.warning("Could not prepare application notification")
