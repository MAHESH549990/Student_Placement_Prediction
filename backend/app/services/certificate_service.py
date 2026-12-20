"""Fixed, server-graded unproctored assessments and privacy-limited verification."""
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
import unicodedata

from ..repositories.workspace_repository import WorkspaceRepository
from .errors import ValidationError

# Each tuple contains a prompt, four choices and the correct choice index.
# This bank is separate from the practice bank, whose answers are shown on review.
BANK = {
    "Python": [
        ("What does len({1, 1, 2}) return?", ["2", "3", "1", "Error"], 0),
        ("Which creates a new list?", ["a.append(b)", "a.extend(b)", "a + b", "a.sort()"], 2),
        ("Which type is immutable?", ["list", "dict", "set", "tuple"], 3),
        ("What does dict.get('x') return when x is absent?", ["KeyError", "None", "0", "An empty dict"], 1),
        ("What does range(2, 5) produce when converted to a list?", ["2,3,4,5", "1,2,3,4", "2,3,4", "3,4,5"], 2),
        ("Which block handles an exception?", ["except", "finally", "with", "else"], 0),
        ("What does a generator yield?", ["A class", "A value and suspends", "A new module", "An exception always"], 1),
        ("Which opens a file for reading with automatic cleanup?", ["open(path)", "with open(path) as f", "read(path)", "file(path)"], 1),
        ("What is the result of bool([])?", ["True", "None", "False", "Error"], 2),
        ("Which creates a set comprehension?", ["[x for x in a]", "{x: x for x in a}", "(x for x in a)", "{x for x in a}"], 3),
        ("What does enumerate(items) provide?", ["Index and item pairs", "Sorted items", "Unique items", "Only indices"], 0),
        ("Which operator tests object identity?", ["==", "is", "!=", "in"], 1),
    ],
    "SQL": [
        ("Which clause filters rows before grouping?", ["HAVING", "WHERE", "ORDER BY", "GROUP BY"], 1),
        ("Which expression counts all rows?", ["COUNT(*)", "SUM(*)", "LEN(*)", "TOTAL(*)"], 0),
        ("Which join retains unmatched left rows?", ["INNER JOIN", "CROSS JOIN", "LEFT JOIN", "SELF JOIN"], 2),
        ("Which clause filters groups?", ["WHERE", "LIMIT", "HAVING", "ORDER BY"], 2),
        ("Which keyword removes duplicate result rows?", ["UNIQUE KEY", "DISTINCT", "GROUP", "DELETE"], 1),
        ("What does ORDER BY name DESC request?", ["Ascending names", "Descending names", "Distinct names", "No sorting"], 1),
        ("Which predicate tests for a null value?", ["= NULL", "IS NULL", "== NULL", "IN NULL"], 1),
        ("Which statement adds a row?", ["UPDATE", "INSERT", "ALTER", "SELECT"], 1),
        ("Which constraint identifies rows uniquely and disallows null?", ["CHECK", "DEFAULT", "PRIMARY KEY", "FOREIGN KEY"], 2),
        ("What does a transaction COMMIT do?", ["Persists changes", "Reverses changes", "Drops a table", "Creates a view"], 0),
        ("Which aggregate ignores null values in its input column?", ["COUNT(column)", "COUNT(*)", "Neither", "Both count nulls"], 0),
        ("Which operator combines result sets and removes duplicates?", ["UNION ALL", "UNION", "JOIN ON", "INTERSECT ALL"], 1),
    ],
    "JavaScript": [
        ("Which declaration has block scope?", ["var", "let", "define", "global"], 1),
        ("What does Array.map return?", ["A new array", "A boolean", "The last item", "The original length only"], 0),
        ("What does an async function return?", ["A Promise", "A string always", "A number always", "undefined always"], 0),
        ("Which operator compares without type coercion?", ["==", "=", "===", "!="], 2),
        ("What does Array.filter retain?", ["Items passing a predicate", "Only duplicates", "All indices", "A single item always"], 0),
        ("What does JSON.parse return for valid JSON?", ["A parsed value", "A file", "A function always", "A Promise"], 0),
        ("What does await do inside an async function?", ["Waits for a promise to settle", "Blocks all browser threads", "Creates an array", "Declares a variable"], 0),
        ("Which keyword declares a constant binding?", ["var", "const", "static", "define"], 1),
        ("What does document.querySelector return when nothing matches?", ["An empty array", "null", "false", "An exception"], 1),
        ("Which method appends to an array?", ["shift", "push", "slice", "join"], 1),
        ("What is a closure?", ["A function retaining lexical scope", "A closed tab", "A JSON object", "A loop counter"], 0),
        ("Which event fires on a form submission?", ["hover", "submit", "load", "resize"], 1),
    ],
}
POLICY = "gradpath-unproctored-v1"
COUNT, PASS = 10, 8
NOTICE = "Unproctored GradPath assessment record. This is not external accreditation or proof of identity."


def normalize_name(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def digest(*parts):
    return hashlib.sha256("\0".join(parts).encode()).hexdigest()


class CertificateService:
    def __init__(self):
        self.repo = WorkspaceRepository()

    def catalog(self):
        return {"topics": list(BANK), "question_count": COUNT, "passing_score": PASS,
                "minutes": 20, "notice": NOTICE}

    def start(self, user, topic):
        if not isinstance(topic, str) or topic not in BANK or len(BANK[topic]) < COUNT:
            raise ValidationError("Choose an available certificate topic.")
        if self.repo.get("certificates", digest(user["id"], topic, POLICY)):
            raise ValidationError("A record already exists for this topic and version.", 409)
        questions = {}
        for prompt, choices, correct in secrets.SystemRandom().sample(BANK[topic], COUNT):
            order = list(range(4))
            secrets.SystemRandom().shuffle(order)
            questions[secrets.token_hex(8)] = {"prompt": prompt, "options": [choices[i] for i in order],
                                                "correct": order.index(correct)}
        row = self.repo.create("certificate_attempts", {"user_id": user["id"], "topic": topic,
            "policy": POLICY, "questions": questions, "status": "active",
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=20)).isoformat()})
        return {**{k: row[k] for k in ("id", "topic", "status", "expires_at")},
                "questions": [{"id": k, "question": v["prompt"], "options": v["options"]}
                              for k, v in questions.items()]}

    def submit(self, user, key, body):
        if not isinstance(body, dict) or set(body) != {"answers"}:
            raise ValidationError("Submit answers only.")
        row = self.repo.get("certificate_attempts", key, user["id"])
        if not row:
            raise ValidationError("Assessment not found.", 404)
        if row.get("status") == "complete":
            if row.get("submission_hash") != self.answer_hash(body["answers"]):
                raise ValidationError("This assessment was already submitted with different answers.", 409)
            return self.recover(user, row)
        if row.get("status") != "active" or row.get("policy") != POLICY:
            raise ValidationError("Assessment already submitted or unavailable.", 409)
        if datetime.now(timezone.utc) > datetime.fromisoformat(row["expires_at"]):
            raise ValidationError("Assessment expired. Start again.", 409)
        questions, answers = row["questions"], body["answers"]
        if len(questions) != COUNT or not isinstance(answers, dict) or set(answers) != set(questions):
            raise ValidationError("Answer all ten assessment questions.")
        if any(type(n) is not int or not 0 <= n < 4 for n in answers.values()):
            raise ValidationError("Invalid answer choice.")
        score = sum(answers[k] == q["correct"] for k, q in questions.items())
        updated = self.repo.update("certificate_attempts", key, {"status": "complete", "score": score,
            "submission_hash": self.answer_hash(answers),
            "completed_at": datetime.now(timezone.utc).isoformat()}, user["id"], {"status": "active"})
        if not updated:
            latest = self.repo.get("certificate_attempts", key, user["id"])
            if not latest or latest.get("status") != "complete":
                raise ValidationError("Assessment already submitted.", 409)
            if latest.get("submission_hash") != self.answer_hash(answers):
                raise ValidationError("This assessment was already submitted with different answers.", 409)
            return self.recover(user, latest)
        return self.recover(user, updated)

    @staticmethod
    def answer_hash(answers):
        return digest(json.dumps(answers, sort_keys=True, separators=(",", ":")))

    def recover(self, user, row):
        # The first committed submission wins. Retried answers never change its score.
        if (row.get("user_id") != user["id"] or row.get("status") != "complete"
                or row.get("policy") != POLICY or len(row.get("questions", {})) != COUNT
                or type(row.get("score")) is not int or not 0 <= row["score"] <= COUNT):
            raise ValidationError("Completed assessment unavailable.", 409)
        score = row["score"]
        record = self.issue(user, row) if score >= PASS else None
        return {"score": score, "total": COUNT, "passed": score >= PASS, "certificate": record, "notice": NOTICE}

    def recover_by_id(self, user, key):
        row = self.repo.get("certificate_attempts", key, user["id"])
        if not row:
            raise ValidationError("Assessment not found.", 404)
        return self.recover(user, row)

    def issue(self, user, attempt):
        if (not attempt or attempt.get("user_id") != user["id"] or attempt.get("status") != "complete"
                or attempt.get("policy") != POLICY or len(attempt.get("questions", {})) != COUNT
                or type(attempt.get("score")) is not int or not PASS <= attempt["score"] <= COUNT):
            raise ValidationError("A passing certificate assessment is required.", 409)
        key = digest(user["id"], attempt["topic"], POLICY)
        existing = self.repo.get("certificates", key)
        if existing:
            return self.private(existing)
        try:
            record = self.repo.create("certificates", {"user_id": user["id"], "holder_name": user["name"],
                "topic": attempt["topic"], "policy": POLICY, "attempt_id": attempt["id"],
                "score": attempt["score"], "public_code": secrets.token_urlsafe(24),
                "issued_at": attempt["completed_at"]}, key=key)
        except ValidationError as exc:
            if exc.status_code != 409:
                raise
            record = self.repo.get("certificates", key)
            if not record:
                raise
        return self.private(record)

    @staticmethod
    def private(row):
        return {k: row[k] for k in ("public_code", "topic", "policy", "score", "issued_at")} | {"notice": NOTICE}

    def verify(self, code, name):
        if (not isinstance(code, str) or len(code) != 32 or not isinstance(name, str)
                or not 1 <= len(name.strip()) <= 100):
            return {"match": False, "notice": NOTICE}
        row = self.repo.find_field("certificates", "public_code", code)
        match = bool(row and hmac.compare_digest(digest(normalize_name(name)), digest(normalize_name(row["holder_name"]))))
        if not match:
            return {"match": False, "notice": NOTICE}
        return {"match": True, "topic": row["topic"], "issued_at": row["issued_at"], "policy": row["policy"], "notice": NOTICE}
