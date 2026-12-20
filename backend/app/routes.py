"""API route registration."""
from .controllers.auth_controller import auth
from .controllers.student_controller import students
from .controllers.admin_controller import admin
from .controllers.career_controller import career
from .controllers.workspace_controller import workspace
from .controllers.readiness_controller import readiness


def register_routes(app):
    app.register_blueprint(auth)
    app.register_blueprint(students)
    app.register_blueprint(admin)
    app.register_blueprint(career)
    app.register_blueprint(workspace)
    app.register_blueprint(readiness)
