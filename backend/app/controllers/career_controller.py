"""Career planning and model version endpoints."""
from flask import Blueprint, g, jsonify, request

from ..extensions import limiter
from ..security import require_user
from ..services.career_service import CareerService, ROLES, RESOURCES
from ..services.errors import ValidationError

career = Blueprint("career", __name__, url_prefix="/api")
service = CareerService()


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValidationError("Send a JSON object.")
    return data


@career.errorhandler(ValidationError)
def invalid(error):
    return jsonify({"error": str(error)}), error.status_code


@career.post("/predict/explain")
@require_user()
@limiter.limit("30 per minute")
def explain():
    rows = service.students.list_for_user({"id": g.user["id"], "role": "student"}, 1)
    if not rows:
        raise ValidationError("Complete a placement check first.", 409)
    row = rows[0]
    if not row.get("explanation"):
        raise ValidationError("Complete a new check to generate an explanation.", 409)
    return jsonify({k: row.get(k) for k in ("explanation", "probability", "model_version", "data_source", "demo_model", "created_at", "missing_features")})


@career.post("/simulations")
@require_user("student")
@limiter.limit("60 per minute")
def simulate():
    return jsonify(service.simulate(g.user, payload().get("changes", {})))


@career.get("/roles")
@require_user()
def roles():
    return jsonify({"roles": ROLES, "resources": RESOURCES, "version": "1"})


@career.route("/career-plans", methods=["GET", "POST"])
@require_user("student")
@limiter.limit("60 per minute")
def plans():
    if request.method == "GET":
        return jsonify({"plans": service.repo.list("career_plans", g.user["id"])})
    data = payload()
    return jsonify({"plan": service.plan(g.user, data.get("role"), data.get("hours"), data.get("duration"))}), 201


@career.patch("/career-plans/<plan_id>/tasks/<task_id>")
@require_user("student")
def task(plan_id, task_id):
    data = payload()
    return jsonify({"plan": service.update_task(g.user, plan_id, task_id, data.get("status"), data.get("evidence", ""))})


@career.get("/admin/model-versions")
@require_user("admin")
def versions():
    return jsonify({"versions": service.models.repository.versions()})


@career.post("/admin/model-versions/<version>/activate")
@require_user("admin")
def activate(version):
    if not service.models.repository.activate(version):
        raise ValidationError("Model version not found.", 404)
    return jsonify({"message": "Model activated."})
