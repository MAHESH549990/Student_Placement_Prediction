"""Authenticated career preparation and placement workflows."""
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request

from ..extensions import limiter
from ..security import require_user
from ..services.analytics_service import training_summary
from ..services.career_service import CareerService
from ..services.practice_service import PracticeService
from ..services.preparation_service import PreparationService
from ..services.portfolio_service import analyze
from ..services.placement_service import PlacementService, TRANSITIONS
from ..services.errors import ValidationError

workspace = Blueprint("workspace", __name__, url_prefix="/api")
career, practice, prep, placement = CareerService(), PracticeService(), PreparationService(), PlacementService()
repo = career.repo


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValidationError("Send a JSON object.")
    return data


@workspace.errorhandler(ValidationError)
def invalid(error):
    return jsonify({"error": str(error)}), error.status_code


@workspace.post("/assessments/start")
@require_user("student")
@limiter.limit("30 per hour")
def start_test():
    data = payload()
    return jsonify(practice.start(g.user, data.get("category"), data.get("difficulty"), data.get("count"))), 201


@workspace.get("/assessments/catalog")
@require_user("student")
def test_catalog():
    counts = {}
    for question in practice.bank().values():
        category, difficulty = question[:2]
        counts.setdefault(category, {})[difficulty] = counts.get(category, {}).get(difficulty, 0) + 1
    return jsonify({"categories": counts})


@workspace.post("/assessments/<key>/submit")
@require_user("student")
def submit_test(key):
    return jsonify(practice.submit(g.user, key, payload().get("answers")))


@workspace.get("/assessments/history")
@require_user("student")
def test_history():
    return jsonify({"attempts": [practice.history_public(r) for r in repo.list("assessment_attempts", g.user["id"]) if r["status"] == "complete"]})


@workspace.post("/assessments/<key>/confirm")
@require_user("student")
def confirm_test(key):
    return jsonify(practice.apply_score(g.user, key))


@workspace.post("/resumes/analyze")
@require_user("student")
@limiter.limit("15 per hour")
def resume():
    return jsonify(prep.resume(g.user, request.files.get("file"), request.form.get("consent"),
        request.form.get("role", ""), request.form.get("description", ""))), 201


@workspace.get("/resume-reports")
@require_user("student")
def resume_reports():
    return jsonify({"reports": repo.list("resume_reports", g.user["id"])})


@workspace.patch("/resume-reports/<key>")
@require_user("student")
def correct_resume(key):
    return jsonify(prep.correct_resume(g.user, key, payload().get("profile")))


@workspace.get("/portfolio-reports")
@require_user("student")
def portfolio_reports():
    return jsonify({"reports": repo.list("portfolio_reports", g.user["id"])})


@workspace.route("/interviews", methods=["GET", "POST"])
@require_user("student")
@limiter.limit("60 per hour", methods=["POST"])
def interviews():
    if request.method == "GET":
        return jsonify({"sessions": [prep.public_interview(r) for r in repo.list("interview_sessions", g.user["id"])]})
    data = payload()
    return jsonify(prep.interview(g.user, data.get("role"), data.get("kind"), data.get("difficulty"), data.get("count"))), 201


@workspace.post("/interviews/<key>/answers")
@require_user("student")
def answer(key):
    data = payload()
    return jsonify(prep.answer(g.user, key, data.get("answer"), data.get("question_index")))


@workspace.post("/portfolio/analyze")
@require_user("student")
@limiter.limit("15 per hour")
def portfolio():
    data = payload()
    result = analyze(g.user, data.get("url"), data.get("contribution", ""))
    return jsonify(result), 200 if "repositories" in result else 201


@workspace.route("/drives", methods=["GET", "POST"])
@require_user()
def drives():
    if request.method == "GET":
        rows = repo.list("placement_drives")
        if g.user["role"] != "admin":
            rows = [r for r in rows if r.get("status") == "open"]
        return jsonify({"drives": rows})
    if g.user["role"] != "admin":
        return jsonify({"error": "Administrator access required."}), 403
    return jsonify(placement.drive(payload())), 201


@workspace.patch("/admin/drives/<key>")
@require_user("admin")
def edit_drive(key):
    data = payload()
    allowed = {"title", "company", "role", "deadline", "min_cgpa", "max_backlogs", "source_url", "status"}
    if set(data) - allowed:
        raise ValidationError("Unsupported drive fields.")
    return jsonify(placement.update_drive(key, data))


@workspace.get("/drives/<key>/eligibility")
@require_user("student")
def eligibility(key):
    drive = repo.get("placement_drives", key)
    if not drive:
        raise ValidationError("Drive not found.", 404)
    return jsonify(placement.eligibility(g.user, drive))


@workspace.post("/drives/<key>/apply")
@require_user("student")
def apply(key):
    return jsonify(placement.apply(g.user, key)), 201


@workspace.get("/applications")
@require_user()
def applications():
    admin = g.user["role"] == "admin"
    rows = repo.list("applications", None if admin else g.user["id"])
    drives = {d["id"]: d for d in repo.list("placement_drives")}
    names = {}
    if admin:
        for row in career.students.list_for_user(g.user, 5000):
            names.setdefault(row.get("user_id"), row.get("name"))
    for row in rows:
        drive = drives.get(row["drive_id"], {})
        row.update(title=drive.get("title", "Placement drive"), company=drive.get("company", ""))
        if admin:
            row.update(student=names.get(row["user_id"]), next_stages=sorted(TRANSITIONS.get(row["stage"], [])))
    return jsonify({"applications": rows})


@workspace.patch("/admin/applications/<key>")
@require_user("admin")
def stage(key):
    return jsonify(placement.stage(g.user, key, payload().get("stage")))


@workspace.get("/progress")
@require_user("student")
def progress():
    owner = g.user["id"]
    from ..repositories.student_repository import StudentRepository
    rows = StudentRepository().list_for_user(g.user, 5000)
    return jsonify({"assessments": rows, "plans": repo.list("career_plans", owner),
        "tests": [practice.history_public(r) for r in repo.list("assessment_attempts", owner) if r["status"] == "complete"],
        "interviews": [prep.public_interview(r) for r in repo.list("interview_sessions", owner)],
        "applications": repo.list("applications", owner)})


@workspace.get("/reports/readiness")
@require_user("student")
@limiter.limit("10 per hour")
def readiness_report():
    from flask import send_file
    from io import BytesIO
    from ..repositories.student_repository import StudentRepository
    from ..services.report_service import readiness_pdf
    rows = StudentRepository().list_for_user(g.user, 5000)
    data = {"assessments": rows, "plans": repo.list("career_plans", g.user["id"]),
        "tests": [practice.history_public(r) for r in repo.list("assessment_attempts", g.user["id"]) if r["status"] == "complete"]}
    return send_file(BytesIO(readiness_pdf(data)), mimetype="application/pdf",
                     as_attachment=True, download_name="gradpath-readiness.pdf")


@workspace.get("/admin/analytics")
@require_user("admin")
def analytics():
    from ..repositories.student_repository import StudentRepository
    rows = StudentRepository().list_for_user(g.user, 5000)
    apps = repo.list("applications")
    degree = request.args.get("degree", "").strip()
    if degree:
        rows = [r for r in rows if r.get("degree") == degree]
    start, end = request.args.get("from", ""), request.args.get("to", "")
    if start:
        rows = [r for r in rows if r.get("created_at", "")[:10] >= start]
    if end:
        rows = [r for r in rows if r.get("created_at", "")[:10] <= end]
    return jsonify(training_summary(rows, apps, repo.list("training_tasks"), repo.list("assessment_attempts"),
                                    filtered=bool(degree or start or end)))


@workspace.route("/admin/training", methods=["GET", "POST"])
@require_user("admin")
def training():
    if request.method == "GET":
        return jsonify({"tasks": repo.list("training_tasks")})
    data = payload()
    title, owner = data.get("title", ""), data.get("user_id", "")
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 200 or not isinstance(owner, str) or not 1 <= len(owner) <= 100:
        raise ValidationError("Provide a student ID and task title.")
    if not any(r.get("user_id") == owner for r in career.students.list_for_user(g.user, 5000)):
        raise ValidationError("Student not found in assessments.", 404)
    task = repo.create("training_tasks", {"user_id": owner, "title": title.strip(), "status": "assigned", "assigned_by": g.user["id"]})
    repo.create("notifications", {"user_id": owner, "type": "training", "message": title.strip(), "read_at": None})
    return jsonify(task), 201


@workspace.get("/notifications")
@require_user("student")
def notifications():
    return jsonify({"notifications": repo.list("notifications", g.user["id"]),
                    "training": repo.list("training_tasks", g.user["id"])})


@workspace.patch("/notifications/<key>")
@require_user("student")
def read_notification(key):
    row = repo.update("notifications", key, {"read_at": datetime.now(timezone.utc).isoformat()}, g.user["id"])
    if not row:
        raise ValidationError("Notification not found.", 404)
    return jsonify(row)


@workspace.patch("/training/<key>")
@require_user("student")
def complete_training(key):
    row = repo.update("training_tasks", key, {"status": "self-reported complete"}, g.user["id"], {"status": "assigned"})
    if not row:
        raise ValidationError("Assigned task not found.", 404)
    return jsonify(row)


@workspace.get("/resources")
@require_user()
def resources():
    from ..services.career_service import RESOURCES
    return jsonify({"resources": [{"topic": k, "url": v} for k, v in RESOURCES.items()]})


@workspace.route("/admin/questions", methods=["GET", "POST"])
@require_user("admin")
def questions():
    if request.method == "POST":
        return jsonify(practice.add_question(payload())), 201
    return jsonify({"questions": [{"id": i, "category": q[0], "difficulty": q[1], "question": q[2],
        "options": q[3], "answer": q[4], "explanation": q[5]} for i, q in practice.bank().items()]})


@workspace.get("/admin/reports/assessments.csv")
@require_user("admin")
@limiter.limit("20 per hour")
def export_assessments():
    import csv
    from io import StringIO
    from flask import Response
    rows = career.students.list_for_user(g.user, 5000)
    degree = request.args.get("degree", "").strip()
    if degree:
        rows = [r for r in rows if r.get("degree") == degree]
    stream = StringIO(newline="")
    writer = csv.writer(stream)
    keys = ["user_id", "degree", "cgpa", "prediction", "probability", "model_version", "data_source", "created_at"]
    writer.writerow(keys)
    def safe(value):
        text = str(value if value is not None else "")
        return "'" + text if text.lstrip().startswith(("=", "+", "-", "@", "\t", "\r")) else text
    for row in rows:
        writer.writerow([safe(row.get(k)) for k in keys])
    return Response(stream.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=assessments.csv"})
