"""Local resume matching, interview practice and public portfolio analysis."""
import ipaddress
import re
import secrets
from urllib.parse import urlparse
from urllib.request import Request, urlopen
import json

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
            match = re.search(re.escape(item["skill"]), text, re.I)
            item["evidence"] = text[max(0, match.start()-35):match.end()+55].replace("\n", " ") if match else ""
        profile = {"skills": [m["skill"] for m in matches if m["matched"]],
                   "education": [], "projects": [], "experience": []}
        for line in text.splitlines():
            clean = line.strip()[:160]
            if not clean:
                continue
            for key, pattern in (("education", r"\b(degree|bachelor|master|university|college)\b"),
                                 ("projects", r"\bproject\b"), ("experience", r"\b(intern|internship|experience)\b")):
                if re.search(pattern, clean, re.I) and len(profile[key]) < 5:
                    profile[key].append(clean)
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
        skills = profile.get("skills", [])
        requirements = [{**r, "matched": any(s.casefold() == r["skill"].casefold() for s in skills),
                         "evidence": "Student confirmed" if any(s.casefold() == r["skill"].casefold() for s in skills) else ""}
                        for r in original["requirements"]]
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
        if role not in ROLES or kind not in INTERVIEW or difficulty not in ("Easy", "Medium") or type(count) is not int or not 1 <= count <= 3:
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

    def answer(self, user, key, answer):
        row = self.repo.get("interview_sessions", key, user["id"])
        if not row:
            raise ValidationError("Session not found.", 404)
        if row["status"] != "active" or not isinstance(answer, str) or not 10 <= len(answer.strip()) <= 5000:
            raise ValidationError("Provide a 10–5000 character answer to an active session.")
        index = len(row["answers"])
        terms = row["rubric_terms"][index]
        found = [t for t in terms if t in answer.lower()]
        feedback = {"coverage": round(100*len(found)/len(terms)), "missing_topics": [t for t in terms if t not in found],
                    "reference_points": terms,
                    "tip": "Use a clear example and explain the result. Keyword coverage is a practice aid."}
        answers = [*row["answers"], {"text": answer, "feedback": feedback}]
        status = "complete" if len(answers) == len(row["questions"]) else "active"
        summary = round(sum(a["feedback"]["coverage"] for a in answers)/len(answers)) if status == "complete" else None
        result = self.repo.update("interview_sessions", key, {"answers": answers, "status": status, "summary": summary}, user["id"],
                                  {"status": "active", "answers": row["answers"]})
        if not result:
            raise ValidationError("Session changed. Refresh and retry.", 409)
        return self.public_interview(result)

    def portfolio(self, user, url):
        if not isinstance(url, str):
            raise ValidationError("Enter a public GitHub repository URL.")
        parsed = urlparse(url)
        parts = parsed.path.strip("/").split("/")
        if parsed.scheme != "https" or parsed.netloc.lower() != "github.com" or len(parts) != 2 or not all(re.fullmatch(r"[A-Za-z0-9_.-]+", p) and p not in (".", "..") for p in parts):
            raise ValidationError("Use https://github.com/owner/repository.")
        base = "https://api.github.com/repos/" + "/".join(parts)
        def fetch(endpoint):
            try:
                req = Request(base + endpoint, headers={"Accept": "application/vnd.github+json", "User-Agent": "GradPath"})
                with urlopen(req, timeout=8) as response:
                    return json.loads(response.read(2_000_000))
            except Exception as exc:
                raise ValidationError("GitHub repository unavailable or API rate limit reached.", 503) from exc
        info, files = fetch(""), fetch("/contents")
        if info.get("private") or not isinstance(files, list):
            raise ValidationError("A public repository is required.")
        names = [f["name"] for f in files]
        feedback = ["Add a README with setup and usage." if not any(n.lower().startswith("readme") for n in names) else "README present. Include setup, usage and your contribution.",
                    "Add automated tests." if not any("test" in n.lower() for n in names) else "Test files or directory found. Explain how to run tests."]
        return self.repo.create("portfolio_reports", {"user_id": user["id"], "url": url, "language": info.get("language"),
            "root_files": names[:100], "feedback": feedback})
