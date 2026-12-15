"""Curated practice questions with server-side grading."""
from datetime import datetime, timedelta, timezone
import secrets

from ..repositories.workspace_repository import WorkspaceRepository
from .errors import ValidationError

# Answers remain on the server until an attempt is submitted.
QUESTIONS = [
    ("Quantitative", "Easy", "What is 15% of 200?", ["20", "30", "35", "40"], 1, "0.15 × 200 = 30."),
    ("Quantitative", "Easy", "A train travels 120 km in 2 hours. Its average speed is?", ["40 km/h", "60 km/h", "80 km/h", "120 km/h"], 1, "Speed is distance divided by time."),
    ("Logical", "Easy", "What comes next: 2, 4, 8, 16?", ["18", "24", "32", "36"], 2, "Each number doubles."),
    ("Logical", "Easy", "All roses are flowers. Which statement follows?", ["All flowers are roses", "Roses are flowers", "No roses are flowers", "All plants are roses"], 1, "The premise directly states that roses are flowers."),
    ("Verbal", "Easy", "Choose the closest meaning of concise.", ["Brief", "Unclear", "Lengthy", "Loud"], 0, "Concise means brief and clear."),
    ("Verbal", "Easy", "Choose the correct sentence.", ["She have arrived", "She has arrived", "She are arrived", "She arriving"], 1, "The singular subject takes has."),
    ("Python", "Easy", "Which type is immutable?", ["List", "Dictionary", "Tuple", "Set"], 2, "A tuple cannot be modified in place."),
    ("Python", "Easy", "What does len([1, 2, 3]) return?", ["2", "3", "6", "4"], 1, "len returns the number of elements."),
    ("SQL", "Easy", "Which clause filters rows before grouping?", ["ORDER BY", "WHERE", "GROUP BY", "LIMIT"], 1, "WHERE filters rows before aggregation."),
    ("SQL", "Easy", "Which expression counts all rows?", ["SUM(*)", "COUNT(*)", "LEN(*)", "TOTAL(*)"], 1, "COUNT(*) counts rows."),
    ("JavaScript", "Easy", "Which keyword declares a block scoped constant?", ["var", "const", "static", "define"], 1, "const declares a block scoped binding."),
    ("JavaScript", "Easy", "Which method creates a new array by transforming elements?", ["map", "push", "pop", "join"], 0, "map returns an array of transformed values."),
    ("Quantitative", "Medium", "If 3/5 of a number is 24, what is the number?", ["36", "40", "45", "48"], 1, "24 × 5 / 3 = 40."),
    ("Logical", "Medium", "If A precedes B and B precedes C, which must be true?", ["C precedes A", "A precedes C", "B follows C", "C precedes B"], 1, "The ordering is A, B, C."),
    ("Verbal", "Medium", "Choose the word that best completes 'Neither answer ___ correct.'", ["are", "is", "were", "be"], 1, "Neither answer takes a singular verb here."),
    ("Python", "Medium", "What does a generator function use to yield values?", ["return only", "yield", "break", "pass"], 1, "yield suspends execution and produces a value."),
    ("SQL", "Medium", "Which join preserves all rows from the left table?", ["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "SELF JOIN"], 1, "LEFT JOIN includes unmatched left rows."),
    ("JavaScript", "Medium", "What does an async function always return?", ["A string", "A Promise", "An array", "A boolean"], 1, "An async function returns a Promise."),
]


class PracticeService:
    def __init__(self):
        self.repo = WorkspaceRepository()

    def bank(self):
        curated = {str(i): q for i, q in enumerate(QUESTIONS)}
        for row in self.repo.list("question_bank"):
            curated[row["id"]] = (row["category"], row["difficulty"], row["question"],
                                  row["options"], row["answer"], row["explanation"])
        return curated

    def add_question(self, data):
        category, difficulty = data.get("category"), data.get("difficulty")
        question, options, answer, explanation = (data.get(k) for k in ("question", "options", "answer", "explanation"))
        if category not in ("Quantitative", "Logical", "Verbal", "Python", "SQL", "JavaScript") or difficulty not in ("Easy", "Medium"):
            raise ValidationError("Select a supported category and difficulty.")
        if not isinstance(question, str) or not 5 <= len(question) <= 500 or not isinstance(explanation, str) or not 5 <= len(explanation) <= 1000:
            raise ValidationError("Provide a question and explanation.")
        if not isinstance(options, list) or len(options) != 4 or any(not isinstance(o, str) or not 1 <= len(o) <= 200 for o in options) or type(answer) is not int or not 0 <= answer < 4:
            raise ValidationError("Provide four options and a correct option index from 0 to 3.")
        if len({option.strip().casefold() for option in options if option.strip()}) != 4:
            raise ValidationError("Provide four distinct non-empty options.")
        return self.repo.create("question_bank", dict(category=category, difficulty=difficulty, question=question,
            options=options, answer=answer, explanation=explanation))

    def start(self, user, category, difficulty, count):
        if type(count) is not int or count < 1 or count > 10:
            raise ValidationError("Choose between 1 and 10 questions.")
        bank = self.bank()
        pool = [i for i, q in bank.items() if q[0] == category and q[1] == difficulty]
        if len(pool) < count:
            raise ValidationError(f"This category has {len(pool)} questions at that difficulty.")
        ids = secrets.SystemRandom().sample(pool, count)
        # Randomize the options too. Stable bank positions would let students
        # guess most of the medium questions by always choosing option two.
        snapshot = {}
        for key in ids:
            question = list(bank[key])
            order = list(range(len(question[3])))
            secrets.SystemRandom().shuffle(order)
            question[3] = [question[3][index] for index in order]
            question[4] = order.index(question[4])
            snapshot[key] = question
        # Snapshot questions so later bank changes cannot alter an active attempt.
        attempt = self.repo.create("assessment_attempts", {"user_id": user["id"], "question_ids": ids,
            "question_snapshot": snapshot,
            "category": category, "difficulty": difficulty, "status": "active", "profile_confirmed": False,
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=2*count)).isoformat()})
        return self.public(attempt)

    def public(self, attempt):
        bank = attempt.get("question_snapshot") or self.bank()
        return {"id": attempt["id"], "category": attempt["category"], "difficulty": attempt["difficulty"], "expires_at": attempt["expires_at"], "status": attempt["status"],
                "questions": [{"id": str(i), "question": bank[str(i)][2], "options": bank[str(i)][3]} for i in attempt["question_ids"]]}

    @staticmethod
    def history_public(attempt):
        return {k: v for k, v in attempt.items() if k != "question_snapshot"}

    def submit(self, user, key, answers):
        attempt = self.repo.get("assessment_attempts", key, user["id"])
        if not attempt:
            raise ValidationError("Attempt not found.", 404)
        if attempt["status"] != "active":
            raise ValidationError("Attempt already submitted.", 409)
        if datetime.now(timezone.utc) > datetime.fromisoformat(attempt["expires_at"]):
            raise ValidationError("Time limit exceeded. Start a new attempt.", 409)
        if not isinstance(answers, dict) or set(answers) != {str(i) for i in attempt["question_ids"]}:
            raise ValidationError("Answer every question.")
        feedback = []
        for i in attempt["question_ids"]:
            answer = answers[str(i)]
            q = (attempt.get("question_snapshot") or self.bank())[str(i)]
            if type(answer) is not int or not 0 <= answer < len(q[3]):
                raise ValidationError("Invalid answer.")
            feedback.append({"question": q[2], "correct": answer == q[4], "selected": q[3][answer], "answer": q[3][q[4]], "explanation": q[5]})
        score = sum(f["correct"] for f in feedback)
        result = self.repo.update("assessment_attempts", key, {"status": "complete", "score": score,
            "total": len(feedback), "feedback": feedback, "answers": answers,
            "completed_at": datetime.now(timezone.utc).isoformat()}, user["id"], {"status": "active"})
        if not result:
            raise ValidationError("Attempt already submitted.", 409)
        return self.history_public(result)

    def apply_score(self, user, key):
        attempt = self.repo.get("assessment_attempts", key, user["id"])
        if not attempt or attempt["status"] != "complete":
            raise ValidationError("Completed attempt not found.", 404)
        if attempt.get("profile_confirmed"):
            raise ValidationError("This result has already been confirmed.", 409)
        # Record provenance separately. A test score is not an aptitude or
        # communication score unless the assessment actually measures it.
        updated = self.repo.update("assessment_attempts", key, {"profile_confirmed": True,
            "profile_score": round(100 * attempt["score"] / attempt["total"], 2)},
            user["id"], {"status": "complete", "profile_confirmed": False})
        if not updated:
            raise ValidationError("Result has already been confirmed.", 409)
        return self.history_public(updated)
