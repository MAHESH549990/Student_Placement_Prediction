"""Reproduce the bundled demonstration model audit without touching live data."""
from pathlib import Path
from tempfile import TemporaryDirectory

from browser_server import isolated_app
from app.services.model_service import ModelService
import pandas as pd


if __name__ == "__main__":
    with TemporaryDirectory() as folder, isolated_app(Path(folder)).app_context() as context:
        service = ModelService()
        model = service.get_model()
        frame = pd.read_csv(context.app.config["SAMPLE_DATASET_PATH"])
        print(model["name"], model["rows"], model["placed_rate"], model["metrics"])
        for col in model["features"]:
            print(col, frame[col].unique() if not pd.api.types.is_numeric_dtype(frame[col]) else (frame[col].min(), frame[col].max()))
        for cgpa, marks, projects, internships in [(4.67,45,0,0),(7,70,2,1),(9,90,5,3)]:
            profile = dict(cgpa=cgpa, tenth_percentage=marks, twelfth_percentage=marks,
                technical_skills="Python", projects=projects, internships=internships, backlogs=0, degree="Computer Science")
            result = service.predict(profile, model)
            explanation = service.explain(profile, model)
            print(cgpa, result.probability, explanation["baseline"], explanation["contributions"])
            assert abs(explanation["baseline"] + sum(explanation["contributions"].values()) - result.probability) < .001
