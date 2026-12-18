"""Deterministic career planning and isolated model simulations."""
from datetime import datetime, timedelta, timezone
import math
import numpy as np

from .errors import ValidationError
from .model_service import ModelService
from .student_service import StudentService
from ..repositories.workspace_repository import WorkspaceRepository
from ..repositories.student_repository import StudentRepository

ROLES = {
    "Frontend developer": ["HTML", "CSS", "JavaScript", "React", "Accessibility", "Testing"],
    "Backend developer": ["Python", "HTTP", "SQL", "Flask", "Testing", "Docker"],
    "Data analyst": ["SQL", "Excel", "Python", "Pandas", "Statistics", "Visualization"],
    "ML engineer": ["Python", "Statistics", "Pandas", "Scikit-learn", "Testing", "Docker"],
    "Full stack developer": ["HTML", "CSS", "JavaScript", "React", "Python", "HTTP", "SQL", "Testing"],
}
RESOURCES = {
    "HTML": "https://developer.mozilla.org/en-US/docs/Learn_web_development",
    "CSS": "https://developer.mozilla.org/en-US/docs/Learn_web_development",
    "JavaScript": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
    "React": "https://react.dev/learn",
    "Accessibility": "https://www.w3.org/WAI/tutorials/",
    "Testing": "https://docs.pytest.org/en/stable/getting-started.html",
    "Python": "https://docs.python.org/3/tutorial/",
    "HTTP": "https://developer.mozilla.org/en-US/docs/Web/HTTP",
    "SQL": "https://www.postgresql.org/docs/current/tutorial.html",
    "Flask": "https://flask.palletsprojects.com/en/stable/tutorial/",
    "Docker": "https://docs.docker.com/get-started/",
    "Excel": "https://support.microsoft.com/excel",
    "Pandas": "https://pandas.pydata.org/docs/user_guide/",
    "Statistics": "https://www.khanacademy.org/math/statistics-probability",
    "Visualization": "https://matplotlib.org/stable/tutorials/",
    "Scikit-learn": "https://scikit-learn.org/stable/user_guide.html",
}
SCENARIO_FIELDS = {"cgpa", "projects", "internships", "backlogs"}


class CareerService:
    def __init__(self):
        self.repo = WorkspaceRepository()
        self.students = StudentRepository()
        self.student = StudentService()
        self.models = ModelService()

    def simulate(self, user, changes):
        rows = self.students.list_for_user({"id": user["id"], "role": "student"}, 1)
        if not rows:
            raise ValidationError("Complete a placement check first.", 409)
        if not isinstance(changes, dict) or set(changes) - SCENARIO_FIELDS:
            raise ValidationError("Provide supported hypothetical fields only.")
        baseline = rows[0]
        artifact = self.models.repository.by_version(baseline.get("model_version")) if baseline.get("model_version") else None
        if not artifact:
            raise ValidationError("This older assessment has no available model version. Complete a new check.", 409)
        original = self.student.validate_features(baseline).values
        if any(value in ("", None) for value in changes.values()):
            raise ValidationError("Provide a numeric value for each changed field.")
        scenario = self.student.validate_features({**baseline, **changes}).values
        before = self.models.predict(original, artifact).probability
        after = self.models.predict(scenario, artifact).probability
        warnings = self.models.warnings(scenario, artifact)
        for key in changes:
            if key in artifact.get("ranges", {}):
                continue
            reference = [r[key] for r in artifact.get("reference", []) if isinstance(r.get(key), (float, int))]
            if reference and not min(reference) <= scenario[key] <= max(reference):
                warnings.append(f"{key} is outside the sampled training reference range.")
        return {"baseline": before, "scenario": after, "difference_pp": round((after-before)*100, 2),
                "changed": {k: {"before": None if isinstance(original[k], float) and math.isnan(original[k]) else original[k],
                                "after": scenario[k]} for k in changes if scenario[k] != original[k]},
                "model_version": artifact["version"], "data_source": artifact["source"],
                "demo_model": artifact.get("demo_model", False), "warnings": warnings,
                "baseline_id": baseline["id"], "hypothetical": True}

    def plan(self, user, role, hours, duration):
        if role not in ROLES or type(hours) is not int or not 1 <= hours <= 40 or duration not in (30, 60, 90):
            raise ValidationError("Select a role, 1–40 weekly hours and 30, 60 or 90 days.")
        rows = self.students.list_for_user({"id": user["id"], "role": "student"}, 1)
        known = str(rows[0].get("technical_skills", "") if rows else "").lower()
        skills = ROLES[role]
        gaps = [s for s in skills if s.lower() not in known]
        materials = [r for r in self.repo.list("learning_resources", exclude=("pdf_data",))
                     if r.get("status") == "published"]
        weeks = math.ceil(duration / 7)
        tasks = []
        for i in range(weeks):
            skill = (gaps or skills)[i % len(gaps or skills)]
            focused = [r for r in materials if r.get("topic", "").casefold() == skill.casefold()
                       and (not r.get("role") or r.get("role") == role)]
            general = [r for r in materials if r.get("role") == role or r.get("topic", "").casefold() == role.casefold()]
            relevant = focused or general
            material = relevant[(i // len(gaps or skills) if focused else i) % len(relevant)] if relevant else None
            tasks.append({"id": str(i+1), "week": i+1, "skill": skill, "hours": hours,
                          "title": f"Practice {skill}", "exercise": (material["description"] if material else f"Study {skill} and build a small {role.lower()} exercise. Document what you learned."),
                          "criterion": ("; ".join(material.get("outcomes", [])) if material and material.get("outcomes") else "Submit a working example and a short explanation."),
                          "resource": (material.get("url") or next(iter(material.get("references", [])), "")) if material else RESOURCES[skill],
                          "references": material.get("references", []) if material else [],
                          "resource_id": material["id"] if material else None,
                          "resource_title": material["title"] if material else None,
                          "resource_has_pdf": bool(material and material.get("pdf_name")),
                          "learning_outcomes": material.get("outcomes", []) if material else [],
                          "status": "pending", "evidence": "", "verification": "self-reported"})
        return self.repo.create("career_plans", {"user_id": user["id"], "target_role": role, "weekly_hours": hours,
            "duration": duration, "tasks": tasks, "skill_gaps": gaps, "version": "1", "assessment_id": rows[0]["id"] if rows else None})

    def update_task(self, user, plan_id, task_id, status, evidence):
        plan = self.repo.get("career_plans", plan_id, user["id"])
        if not plan:
            raise ValidationError("Plan not found.", 404)
        if status not in ("pending", "complete") or not isinstance(evidence, str) or len(evidence) > 500 or (evidence and not evidence.startswith("https://")):
            raise ValidationError("Use a valid status and an optional HTTPS evidence link.")
        from copy import deepcopy
        previous = deepcopy(plan["tasks"])
        tasks = plan["tasks"]
        task = next((t for t in tasks if t["id"] == task_id), None)
        if not task:
            raise ValidationError("Task not found.", 404)
        task.update(status=status, evidence=evidence, verification="self-reported")
        updated = self.repo.update("career_plans", plan_id, {"tasks": tasks}, user["id"], {"tasks": previous})
        if not updated:
            raise ValidationError("Plan changed. Refresh and try again.", 409)
        return updated
