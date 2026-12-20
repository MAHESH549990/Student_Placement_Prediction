"""Local resume matching, interview practice and keyword feedback."""
import re
import secrets

from .career_service import ROLES
from .errors import ValidationError
from .resume_skills import find_skills, listed_skills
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
    "Full stack developer": ("How would you connect a React form to a secure API?", ["request", "validation", "response"]),
}

def interview_cues(answer, terms):
    """Conservative text cues for practice. This does not assess correctness."""
    words = re.findall(r"[a-z]+(?:'[a-z]+)?", answer.casefold())
    normalized = [w.replace("n't", " not") for w in words]
    tokens = " ".join(normalized).split()
    negatives = {"no", "not", "never", "without", "cannot", "neither"}
    found, negated = [], []
    for term in terms:
        needle = re.findall(r"[a-z]+", term.casefold())
        hits = [i for i in range(len(tokens) - len(needle) + 1) if tokens[i:i+len(needle)] == needle]
        def denied(i):
            following = tokens[i + len(needle):i + len(needle) + 3]
            direct_denial = (len(following) >= 2 and following[0] in
                             {"is", "are", "was", "were", "does", "do", "can", "will"}
                             and following[1] in negatives)
            return bool(negatives.intersection(tokens[max(0, i-3):i])) or direct_denial
        if any(denied(i) for i in hits):
            negated.append(term)
        elif hits:
            found.append(term)
    # Repetition and bare lists are common ways to inflate lexical coverage.
    low_context = len(tokens) < 12 or len(set(tokens)) < 7 or (len(tokens) >= 15 and len(set(tokens))/len(tokens) < .45)
    flagged = bool(negated or low_context)
    return {"coverage": None if flagged else round(100*len(found)/len(terms)),
            "missing_topics": [t for t in terms if t not in found],
            "reference_points": terms, "review_flags": (["Possible negation or contradiction near a topic."] if negated else []) +
                (["Add a fuller explanation and an example; a keyword list cannot be evaluated."] if low_context else []),
            "method": "Lexical practice cues v2",
            "tip": "Explain the reasoning and an example. These cues cannot establish correctness or detect every contradiction."}
ADVANCED = {
    "technical": ("How would you diagnose a production regression?", ["metrics", "logs", "rollback"]),
    "HR": ("Describe how you resolved conflicting priorities.", ["stakeholder", "tradeoff", "result"]),
    "project": ("How would you evaluate the impact of a project?", ["baseline", "measure", "result"]),
}

# Curated practice examples are shown after the answer is submitted.
EXAMPLE_ANSWERS = {
    "Explain how an HTTP request reaches an application.": "A client sends an HTTP request to the server. A router selects a handler, which processes the request and returns an HTTP response.",
    "How would you debug a slow database query?": "Inspect the query plan and timings, check indexes on filter and join columns, then measure the revised query on representative data.",
    "Explain a test you would write for an API.": "Send a request with known input, assert the response status and body, and test an invalid input case as well.",
    "Describe a challenge you resolved.": "Describe the situation, explain the action you took, and share the result and what you learned.",
    "How do you handle feedback?": "Listen and clarify the feedback, agree on a concrete improvement, then give an example of how you applied it.",
    "Describe a time you worked in a team.": "Describe the team goal, your contribution and how you coordinated with others. Explain the outcome.",
    "Describe a project and your contribution.": "State the problem, describe your own contribution and explain how you evaluated the result.",
    "What tradeoff did you make in your project?": "Describe the alternatives, the constraints and why you chose one. Explain what you would revisit.",
    "How did you validate your project?": "Describe the test or user feedback, the result and one improvement you made afterward.",
    "How would you make a form accessible?": "Associate each input with a visible label, support keyboard navigation and connect clear errors to the relevant fields.",
    "How would you secure an API endpoint?": "Authenticate the caller, authorize access to the requested resource and validate input before processing it.",
    "How would you investigate missing data?": "Measure missingness by feature and cohort, consider possible bias and compare appropriate imputation strategies using training data only.",
    "How would you detect data leakage?": "Check when each feature becomes available and keep test data separate from training and preprocessing. Review unusually strong results.",
    "How would you connect a React form to a secure API?": "Validate inputs in the form and on the server, send an authenticated request and handle success and error responses accessibly.",
    "How would you diagnose a production regression?": "Compare current metrics to a baseline, inspect logs around the change and consider a rollback while investigating.",
    "Describe how you resolved conflicting priorities.": "Explain the competing stakeholder needs, the tradeoff you agreed on and the result.",
    "How would you evaluate the impact of a project?": "Define a baseline and a measurable outcome, collect comparable evidence and explain limitations of the comparison.",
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
        requirements = sorted(find_skills(description)) if description else ROLES[role]
        if not requirements:
            raise ValidationError("No catalog skills found in the job description.")
        found = find_skills(text)
        matches = []
        # Store only matched terms and short evidence excerpts, never the raw PDF.
        for skill in requirements:
            match = found.get(skill)
            evidence = ""
            if match:
                start = max(text.rfind("\n", 0, match.start()) + 1, match.start() - 65)
                end = text.find("\n", match.end())
                evidence = text[start:min(end if end >= 0 else len(text), match.end()+80, start+200)].strip()
            matches.append({"skill": skill, "matched": bool(match), "evidence": evidence})
        profile = {"skills": sorted(found),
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
            "method": "Catalog skill coverage with aliases", "raw_retained": False})

    def correct_resume(self, user, key, profile):
        if not isinstance(profile, dict) or set(profile) - {"skills", "education", "projects", "experience"}:
            raise ValidationError("Provide supported profile sections.")
        if any(not isinstance(v, list) or len(v) > 20 or any(not isinstance(x, str) or len(x) > 200 for x in v) for v in profile.values()):
            raise ValidationError("Each section must contain up to 20 short text entries.")
        original = self.repo.get("resume_reports", key, user["id"])
        if not original:
            raise ValidationError("Report not found.", 404)
        profile = {**original["profile"], **profile}
        skills = listed_skills(profile.get("skills", []))
        requirements = []
        for item in original["requirements"]:
            matched = item["skill"] in skills
            evidence = (item.get("evidence") if item["matched"] else None) or "Student confirmed"
            requirements.append({**item, "matched": matched, "evidence": evidence if matched else ""})
        row = self.repo.update("resume_reports", key, {"profile": profile, "profile_self_corrected": True,
            "requirements": requirements, "match_percent": round(100*sum(r["matched"] for r in requirements)/len(requirements)),
            "method": "Catalog coverage using student confirmed skills"}, user["id"])
        if not row:
            raise ValidationError("Report not found.", 404)
        return row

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
        feedback = interview_cues(answer, terms)
        feedback["example_answer"] = EXAMPLE_ANSWERS.get(row["questions"][index])
        answers = [*row["answers"], {"text": answer, "feedback": feedback}]
        status = "complete" if len(answers) == len(row["questions"]) else "active"
        # No aggregate correctness score is inferred from lexical cues.
        result = self.repo.update("interview_sessions", key, {"answers": answers, "status": status, "summary": None}, user["id"],
                                  {"status": "active", "answers": row["answers"]})
        if not result:
            raise ValidationError("Session changed. Refresh and retry.", 409)
        return self.public_interview(result)
