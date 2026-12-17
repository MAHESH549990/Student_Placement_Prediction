"""Match skill names in extracted PDF text without changing evidence offsets."""
import re


# Each entry is one requirement. A subject such as ML does not imply a
# particular library such as scikit-learn. Keep the role checklists separate.
_NAMES = {
    "HTML": r"html(?:[\s-]*5)?|hypertext\s+markup\s+language",
    "CSS": r"css(?:[\s-]*3)?|cascading\s+style\s+sheets",
    "JavaScript": r"java[\s-]*script|(?<!\.)js|es6\+?|ecmascript",
    "React": r"react(?:[.\s-]*js)?(?:[ \t]*\d+(?:\.\d+)*)?",
    "Accessibility": r"accessibility|a11y|wcag(?:\s*2(?:\.\d+)?)?|wai-aria",
    "Testing": r"testing|(?:unit|integration|automated|e2e)[\s-]+tests?|pytest|jest|vitest|cypress|playwright|selenium",
    "Python": r"python(?:[ \t-]*3(?:\.\d+)*)?",
    "HTTP": r"https?(?!://)|hypertext\s+transfer\s+protocol",
    "SQL": r"sql|structured\s+query\s+language",
    "Flask": r"flask",
    "Docker": r"docker|dockerfile|dockerized|dockerised",
    "Excel": r"excel",
    "Pandas": r"pandas",
    "Statistics": r"statistics|stats|statistical\s+analysis",
    "Visualization": r"visuali[sz]ations?|data[\s-]*vi[sz]|matplotlib|seaborn|tableau|power\s*bi",
    "Scikit-learn": r"(?:scikit|sk)[\s\-\u00ad\u2010-\u2014]*learn",
    # Additional terms for pasted job descriptions and the extracted profile.
    "Machine learning": r"machine[\s-]+learning|ml",
    "Deep learning": r"deep[\s-]+learning|dl",
    "Natural language processing": r"natural\s+language\s+processing|nlp",
    "NumPy": r"num\s*py",
}

# One pass consumes compound names such as "React JS" before a standalone
# "JS" can match. Word boundaries keep ML out of HTML and SQL out of SQLite.
_SKILLS = tuple(_NAMES)
_PATTERN = re.compile(
    r"(?<!\w)(?:" + "|".join(f"({pattern})" for pattern in _NAMES.values()) + r")(?!\w)",
    re.IGNORECASE,
)


def find_skills(text):
    """Return the first original match per skill, even if several aliases occur."""
    found = {}
    for match in _PATTERN.finditer(text):
        found.setdefault(_SKILLS[match.lastindex - 1], match)
    return found


def listed_skills(entries):
    """Resolve student-entered names and preserve custom skill names."""
    skills = set()
    for entry in entries:
        name = entry.strip()
        if name:
            match = _PATTERN.fullmatch(name)
            skills.add(_SKILLS[match.lastindex - 1] if match else name)
    return skills
