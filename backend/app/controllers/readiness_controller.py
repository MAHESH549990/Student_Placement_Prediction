"""Additional readiness workflows. All writes are scoped to the authenticated actor."""
from flask import Blueprint, g, jsonify, request

from ..extensions import limiter
from ..security import require_user
from ..services.certificate_service import CertificateService
from ..services.readiness_service import ReadinessService
from ..services.errors import ValidationError
from ..services.career_service import RESOURCES

readiness = Blueprint("readiness", __name__, url_prefix="/api")
certificates, service = CertificateService(), ReadinessService()


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValidationError("Send a JSON object.")
    return data


@readiness.get("/certificates")
@require_user("student")
def certificate_list():
    records = certificates.repo.list("certificates", g.user["id"])
    issued = {(r["topic"], r["policy"]) for r in records}
    return jsonify({**certificates.catalog(), "records": [certificates.private(r) for r in records],
        "recoverable": [{"id": r["id"], "topic": r["topic"]} for r in
            certificates.repo.list("certificate_attempts", g.user["id"])
            if r.get("status") == "complete" and r.get("score", 0) >= 8
            and (r["topic"], r["policy"]) not in issued]})


@readiness.post("/certificates/start")
@require_user("student")
@limiter.limit("10 per hour")
def certificate_start():
    data = body()
    if set(data) != {"topic"}:
        raise ValidationError("Provide a topic only.")
    return jsonify(certificates.start(g.user, data["topic"])), 201


@readiness.post("/certificates/<key>/submit")
@require_user("student")
def certificate_submit(key):
    return jsonify(certificates.submit(g.user, key, body()))


@readiness.post("/certificates/<key>/recover")
@require_user("student")
def certificate_recover(key):
    return jsonify(certificates.recover_by_id(g.user, key))


@readiness.post("/certificates/verify")
@limiter.limit("20 per minute")
def certificate_verify():
    data = body()
    return jsonify(certificates.verify(data.get("code"), data.get("holder")))


@readiness.route("/coding-practice", methods=["GET", "POST"])
@require_user("student")
@limiter.limit("60 per hour", methods=["POST"])
def coding():
    return jsonify(service.coding(g.user, body() if request.method == "POST" else None))


@readiness.route("/daily-challenge", methods=["GET", "POST"])
@require_user("student")
@limiter.limit("30 per hour", methods=["POST"])
def daily():
    return jsonify(service.daily(g.user, body() if request.method == "POST" else None))


@readiness.get("/career-portfolio")
@require_user("student")
def portfolio():
    return jsonify(service.portfolio(g.user))


@readiness.route("/career-sharing", methods=["GET", "POST"])
@require_user("student")
def sharing():
    return jsonify(service.sharing(g.user, body() if request.method == "POST" else None))


@readiness.get("/staff/access")
@require_user("student")
def staff_access():
    return jsonify(service.access(g.user))


@readiness.get("/staff/dashboard")
@require_user("student")
def staff_dashboard():
    return jsonify(service.staff_dashboard(g.user))


@readiness.route("/admin/staff-grants", methods=["GET", "POST"])
@require_user("admin")
def grants():
    return jsonify(service.grants(body() if request.method == "POST" else None))


@readiness.get("/job-recommendations")
@require_user("student")
def jobs():
    return jsonify(service.jobs(g.user))


@readiness.route("/interview-schedule", methods=["GET", "POST"])
@require_user("student")
def schedule():
    return jsonify(service.schedule(g.user, body() if request.method == "POST" else None))


@readiness.post("/interview-schedule/<key>/cancel")
@require_user("student")
def cancel_schedule(key):
    return jsonify(service.cancel_schedule(g.user, key))


@readiness.route("/notification-preferences", methods=["GET", "POST"])
@require_user("student")
def preferences():
    return jsonify(service.preferences(g.user, body() if request.method == "POST" else None))




def pagination():
    try:
        page = int(request.args.get("page", 1))
        size = int(request.args.get("size", 25))
    except ValueError:
        raise ValidationError("Invalid pagination.")
    return page, size


@readiness.get("/admin/readiness-report")
@require_user("admin")
def report():
    return jsonify(service.report(*pagination()))


@readiness.get("/admin/prediction-report")
@require_user("admin")
def prediction_report():
    return jsonify(service.prediction_report(*pagination()))


@readiness.get("/learning-starters")
@require_user("student")
def learning_starters():
    focused = [
        ("JavaScript modules", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules"),
        ("Web accessibility", "https://developer.mozilla.org/en-US/docs/Web/Accessibility"),
        ("SQL queries", "https://www.postgresql.org/docs/current/queries.html"),
        ("Model evaluation with cross-validation", "https://scikit-learn.org/stable/modules/cross_validation.html"),
    ]
    return jsonify({"resources": [{"topic": topic, "url": url} for topic, url in [*RESOURCES.items(), *focused]]})
