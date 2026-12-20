"""Loopback-only, temporary backend for the browser regression suite."""
import os
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.update(PYTHON_DOTENV_DISABLED="1", APP_ENV="development", MONGO_URI="",
                  OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", MKL_NUM_THREADS="1",
                  JWT_SECRET=secrets.token_hex(32), RATELIMIT_STORAGE_URI="memory://")

from app import create_app


def isolated_app(root):
    return create_app({"DATA_DIR": root, "MODEL_PATH": root / "model.joblib",
        "MODEL_VERSIONS_PATH": root / "versions", "MODEL_STORAGE": "local",
        "MONGO_URI": "", "USERS_PATH": root / "users.json", "STUDENTS_PATH": root / "students.json",
        "ADMIN_BOOTSTRAP_KEY": "browser-test-" * 4, "RATELIMIT_ENABLED": False,
        "FRONTEND_ORIGINS": ["http://127.0.0.1:5179"]})


if __name__ == "__main__":
    import pymupdf
    with TemporaryDirectory() as folder:
        app = isolated_app(Path(folder))

        @app.get("/sample.pdf")
        def sample():
            with pymupdf.open() as doc:
                doc.new_page().insert_text((50, 50), "Education: Example University\nSkills: Python, SQL, Git\nProjects: Python API for inventory\nExperience: Software intern")
                return doc.tobytes(), 200, {"Content-Type": "application/pdf"}

        import logging
        import threading
        from waitress import create_server
        logging.getLogger("werkzeug").setLevel(logging.ERROR)
        server = create_server(app, host="127.0.0.1", port=5057, threads=4)
        stopping = threading.Event()
        def serve():
            try:
                while not stopping.is_set():
                    server.asyncore.loop(timeout=0.1, count=1, map=server._map)
            finally:
                server.close()
                server.task_dispatcher.shutdown()
        thread = threading.Thread(target=serve, daemon=True)
        thread.start()
        try:
            sys.stdin.read()
        finally:
            stopping.set()
            thread.join(timeout=5)
