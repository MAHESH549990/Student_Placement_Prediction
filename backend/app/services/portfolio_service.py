"""Read public GitHub metadata only. Never execute repository contents."""
import base64
import json
import re
from urllib.error import HTTPError
from urllib.parse import quote, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .errors import ValidationError
from ..repositories.workspace_repository import WorkspaceRepository


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def github(path):
    request = Request("https://api.github.com" + path, headers={
        "Accept": "application/vnd.github+json", "User-Agent": "GradPath-Portfolio"})
    try:
        with build_opener(NoRedirect()).open(request, timeout=7) as response:
            data = response.read(2_000_001)
            if len(data) > 2_000_000:
                raise ValidationError("Repository metadata too large. Try a smaller project.", 413)
            return json.loads(data)
    except HTTPError as exc:
        if exc.code in (403, 429):
            raise ValidationError("GitHub has limited access. Wait and try again later.", 429) from exc
        if exc.code == 404:
            raise ValidationError("GitHub could not find that public profile or repository. Check its visibility and spelling.", 404) from exc
        raise ValidationError("GitHub could not load this URL. Check for a renamed repository.", 502) from exc
    except (OSError, ValueError) as exc:
        raise ValidationError("GitHub is unavailable. Try again later.", 503) from exc


def analyze(user, url, contribution=""):
    if not isinstance(url, str) or len(url) > 300 or not isinstance(contribution, str) or len(contribution) > 1000:
        raise ValidationError("Check the GitHub URL and keep your contribution under 1,000 characters.")
    try:
        parsed = urlparse(url.strip())
    except ValueError as exc:
        raise ValidationError("Enter a public GitHub URL.") from exc
    parts = parsed.path.strip("/").split("/")
    if (parsed.scheme != "https" or parsed.netloc.lower() != "github.com" or len(parts) not in (1, 2)
            or not re.fullmatch(r"[A-Za-z0-9-]{1,39}", parts[0])):
        raise ValidationError("Use https://github.com/owner or https://github.com/owner/repository.")
    if len(parts) == 1:
        rows = github("/users/" + parts[0] + "/repos?sort=updated&per_page=30")
        urls = ["https://github.com/" + row["full_name"] for row in rows if not row.get("private")]
        if not urls:
            raise ValidationError("This profile has no visible public repositories.", 404)
        return {"repositories": urls}
    parts[1] = parts[1].removesuffix(".git")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,100}", parts[1]) or parts[1] in (".", ".."):
        raise ValidationError("Enter the repository home URL without a file path.")
    path = "/repos/" + "/".join(parts)
    url = "https://github.com/" + "/".join(parts)
    info = github(path)
    if info.get("private") or not info.get("size"):
        raise ValidationError("Choose a public repository with files.")
    branch = quote(info["default_branch"], safe="")
    tree = github(path + "/git/trees/" + branch + "?recursive=1")
    files = [item["path"] for item in tree["tree"] if item["type"] == "blob"]
    readme = next((f for f in files if re.fullmatch(r"readme(?:\.\w+)?", f, re.I)), None)
    tests = [f for f in files if re.search(r"(^|/)(__tests__|tests?|spec)/|(^|/)test_|[._](test|spec)\.", f, re.I)]
    setup = [f for f in files if f.split("/")[-1] in {"package.json", "requirements.txt", "pyproject.toml", "pom.xml", "go.mod", "Cargo.toml", "Dockerfile"}]
    def link(file):
        return url + "/blob/" + branch + "/" + quote(file)
    checks = []
    def check(name, found, tip):
        checks.append({"title": name, "paths": [{"name": f, "url": link(f)} for f in found[:3]], "tip": tip})
    if readme:
        doc = github(path + "/readme")
        text = base64.b64decode(doc.get("content", ""))[:100000].decode("utf-8", "replace")
        sections = {"setup": r"\b(install|installation|setup|getting started)\b",
                    "usage": r"\b(usage|example|examples|demo|how to run)\b",
                    "testing": r"\b(test|tests|testing|pytest)\b"}
        missing = [k for k, pattern in sections.items() if not re.search(pattern, text, re.I)]
        tip = "Add or clarify README sections on " + ", ".join(missing) + "." if missing else "Setup, usage and testing keywords found. Check that the commands still work."
        check("README", [readme], tip)
    else:
        check("README", [], "Add a root README with setup steps and a usage example.")
    check("Project setup", setup, "Document prerequisites and versions." if setup else "Document how to install dependencies and start the project.")
    check("Automated tests", tests, "Show how to run these tests. Their results were not checked." if tests else "Add a test for a key workflow and one edge case.")
    return WorkspaceRepository().create("portfolio_reports", {"user_id": user["id"], "url": url,
        "language": info.get("language"), "checks": checks, "files_reviewed": len(files),
        "partial": tree.get("truncated", False), "contribution": contribution.strip()})
