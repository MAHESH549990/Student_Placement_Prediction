"""Local resume matching, interview practice and keyword feedback."""
import re
import secrets

from .career_service import ROLES
from .errors import ValidationError
from ..repositories.workspace_repository import WorkspaceRepository

INTERVIEW = {
    "technical": [
        ("Explain how an HTTP request reaches an application.", ["http", "server", "response"]),
        ("How would you debug a slow database query?", ["index", "plan", "query"]),
        ("Explain a test you would write for an API.", ["request", "response", "assert"])],
    "HR": [
        ("Describe a challenge you resolved.", ["situation", "action", "result"]),
        ("How do you handle feedback?", ["feedback", "example", "improve"]),
        ("Describe a time you worked in a team.", ["team", "contribution", "result"])],
    "project": [
        ("Describe a project and your contribution.", ["problem", "contribution", "result"]),
        ("What tradeoff did you make in your project?", ["alternative", "tradeoff", "reason"]),
        ("How did you validate your project?", ["test", "result", "improve"])],
}
ROLE_QUESTIONS = {
    "Frontend developer": ("How would you make a form accessible?", ["label", "keyboard", "error"]),
    "Backend developer": ("How would you secure an API endpoint?", ["authentication", "authorization", "validation"]),
    "Data analyst": ("How would you investigate missing data?", ["missing", "bias", "impute"]),
    "ML engineer": ("How would you detect data leakage?", ["train", "test", "feature"]),
}
ADVANCED = {
    "technical": ("How would you diagnose a production regression?", ["metrics", "logs", "rollback"]),
    "HR": ("Describe how you resolved conflicting priorities.", ["stakeholder", "tradeoff", "result"]),
    "project": ("How would you evaluate the impact of a project?", ["baseline", "measure", "result"]),
}


class PreparationService:
    def __init__(self):
        self.repo = WorkspaceRepository()

    def resume(self, user, upload, consent, role, description):
        if consent != "true":
            raise ValidationError("Consent is required to process your PDF.")
        if not upload or not upload.filename or not upload.filename.lower().endswith(".pdf"):
            raise ValidationError("Upload a PDF file.")
        raw = upload.stream.read(4 * 1024 * 1024 + 1)
        if len(raw) > 4 * 1024 * 1024 or not raw.startswith(b"%PDF-"):
            raise ValidationError("Upload a valid PDF under 4 MB.")
        try:
            import pymupdf
            with pymupdf.open(stream=raw, filetype="pdf") as doc:
                if doc.page_count > 30 or doc.is_encrypted:
                    raise ValidationError("Use an unencrypted PDF with at most 30 pages.")
                text = "\n".join(page.get_text() for page in doc)
        except ValidationError:
            raise
        except Exception as exc:
            raise ValidationError("PDF could not be read.") from exc
        if len(text.strip()) < 30:
            raise ValidationError("No readable text found. Scanned PDFs need OCR first.")
        description = description.strip()
        if description:
            role = "Job description"
        if role not in ROLES and not description:
            raise ValidationError("Select a role or provide a job description.")
        if len(description) > 10000:
            raise ValidationError("Job description is too long.")
        requirements = ROLES.get(role, []) if not description else [
            skill for skill in sorted({s for skills in ROLES.values() for s in skills})
            if self.contains(description, skill)]
        if not requirements:
            raise ValidationError("No catalog skills found in the job description.")
        matches = [{"skill": s, "matched": self.contains(text, s)} for s in requirements]
        # Store only matched terms and short evidence excerpts, never the raw PDF.
        for item in matches:
            match = re.search(r"(?<!\w)" + re.escape(item["skill"]) + r"(?!\w)", text, re.I)
            if match:
                start = max(text.rfind("\n", 0, match.start()) + 1, match.start() - 65)
                end = text.find("\n", match.end())
                item["evidence"] = text[start:min(end if end >= 0 else len(text), match.end()+80)].strip()
            else:
                item["evidence"] = ""
        profile = {"skills": sorted({s for skills in ROLES.values() for s in skills if self.contains(text, s)}),
                   "education": [], "projects": [], "experience": []}
        for line in text.splitlines():
            clean = line.strip()[:160]
            if not clean:
                continue
            for key, pattern in (("education", r"\b(degree|bachelor|master|university|college)\b"),
                                 ("projects", r"\bprojects?\b"), ("experience", r"\b(intern|internship|experience)\b")):
                if re.search(pattern, clean, re.I) and len(profile[key]) < 5:
                    profile[key].append(clean)
        if not any(profile.values()):
            raise ValidationError("No recognizable skills, education, projects or experience found. Check the text in your PDF.")
        return self.repo.create("resume_reports", {"user_id": user["id"], "role": role, "profile": profile,
            "requirements": matches, "match_percent": round(100*sum(m["matched"] for m in matches)/len(matches)),
            "method": "Catalog keyword coverage", "raw_retained": False})

    def correct_resume(self, user, key, profile):
        if not isinstance(profile, dict) or set(profile) - {"skills", "education", "projects", "experience"}:
            raise ValidationError("Provide supported profile sections.")
        if any(not isinstance(v, list) or len(v) > 20 or any(not isinstance(x, str) or len(x) > 200 for x in v) for v in profile.values()):
            raise ValidationError("Each section must contain up to 20 short text entries.")
        original = self.repo.get("resume_reports", key, user["id"])
        if not original:
            raise ValidationError("Report not found.", 404)
        profile = {**original["profile"], **profile}
        skills = {s.strip().casefold() for s in profile.get("skills", [])}
        requirements = []
        for item in original["requirements"]:
            matched = item["skill"].casefold() in skills
            evidence = (item.get("evidence") if item["matched"] else None) or "Student confirmed"
            requirements.append({**item, "matched": matched, "evidence": evidence if matched else ""})
        row = self.repo.update("resume_reports", key, {"profile": profile, "profile_self_corrected": True,
            "requirements": requirements, "match_percent": round(100*sum(r["matched"] for r in requirements)/len(requirements)),
            "method": "Catalog coverage using student confirmed skills"}, user["id"])
        if not row:
            raise ValidationError("Report not found.", 404)
        return row

    @staticmethod
    def contains(text, skill):
        return bool(re.search(r"(?<!\w)" + re.escape(skill) + r"(?!\w)", text, re.I))

    def interview(self, user, role, kind, difficulty, count):
        if (not isinstance(role, str) or role not in ROLES or not isinstance(kind, str)
                or kind not in INTERVIEW or difficulty not in ("Easy", "Medium")
                or type(count) is not int or not 1 <= count <= 3):
            raise ValidationError("Select a role, type, difficulty and 1–3 questions.")
        bank = list(INTERVIEW[kind])
        if kind == "technical":
            bank.append(ROLE_QUESTIONS[role])
        if difficulty == "Medium":
            bank = [ADVANCED[kind], *bank[1:]]
        questions = secrets.SystemRandom().sample(bank, count)
        row = self.repo.create("interview_sessions", {"user_id": user["id"], "role": role, "kind": kind,
            "difficulty": difficulty, "questions": [q[0] for q in questions], "rubric_terms": [q[1] for q in questions],
            "answers": [], "status": "active"})
        return self.public_interview(row)

    @staticmethod
    def public_interview(row):
        return {k: v for k, v in row.items() if k != "rubric_terms"}

    def answer(self, user, key, answer, question_index=None):
        row = self.repo.get("interview_sessions", key, user["id"])
        if not row:
            raise ValidationError("Session not found.", 404)
        if row.get("status") != "active":
            raise ValidationError("This interview has ended. Open its feedback in interview history.", 409)
        if not isinstance(answer, str) or not 10 <= len(answer.strip()) <= 5000:
            raise ValidationError("Write between 10 and 5,000 characters.")
        if (not all(isinstance(row.get(k), list) for k in ("answers", "questions", "rubric_terms"))
                or len(row["answers"]) >= len(row["questions"])
                or len(row["questions"]) != len(row["rubric_terms"])):
            raise ValidationError("This saved interview is incomplete. Return to setup to start a new one.", 409)
        index = len(row["answers"])
        # Older clients omitted the index. Current clients send it to prevent
        # a delayed retry from being applied to the next prompt.
        if question_index is not None and (type(question_index) is not int or question_index != index):
            raise ValidationError("That question has changed. Return to setup and continue from interview history.", 409)
        terms = row["rubric_terms"][index]
        found = [t for t in terms if t in answer.lower()]
        feedback = {"coverage": round(100*len(found)/len(terms)), "missing_topics": [t for t in terms if t not in found],
                    "reference_points": terms,
                    "tip": "Use a clear example and explain the result. Keyword coverage is a practice aid."}
        answers = [*row["answers"], {"text": answer, "feedback": feedback}]
        status = "complete" if len(answers) == len(row["questions"]) else "active"
        summary = None
        if status == "complete":
            scores = [a["feedback"].get("coverage") for a in answers
                      if isinstance(a, dict) and isinstance(a.get("feedback"), dict)]
            if len(scores) == len(answers) and all(isinstance(n, (int, float)) for n in scores):
                summary = round(sum(scores) / len(scores))
        result = self.repo.update("interview_sessions", key, {"answers": answers, "status": status, "summary": summary}, user["id"],
                                  {"status": "active", "answers": row["answers"]})
        if not result:
            raise ValidationError("Session changed. Refresh and retry.", 409)
        return self.public_interview(result)
