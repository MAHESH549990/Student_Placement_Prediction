"""Machine-learning training, evaluation, and prediction."""
from datetime import datetime, timezone
import os
import threading

import joblib
import numpy as np
import pandas as pd
from flask import current_app
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, brier_score_loss, confusion_matrix, roc_auc_score
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

from ..models.entities import Prediction
from ..repositories.model_repository import ModelRepository
from .errors import ValidationError

FEATURES = ["cgpa", "tenth_percentage", "twelfth_percentage", "aptitude_score", "communication_score", "technical_skills", "projects", "internships", "backlogs", "degree"]
NUMERIC = FEATURES[:5] + FEATURES[6:9]
CATEGORICAL = ["technical_skills", "degree"]
PROFILE_FEATURES = [k for k in FEATURES if k not in ("aptitude_score", "communication_score")]
SAMPLE_DATASET_SOURCE = "Sample synthetic dataset (sample_synthetic_student_placement.csv)"
_model_lock = threading.RLock()


def _target(values):
    mapping = {"1": 1, "1.0": 1, "true": 1, "yes": 1, "placed": 1, "0": 0, "0.0": 0, "false": 0, "no": 0, "not placed": 0, "not_placed": 0}
    return values.astype(str).str.strip().str.lower().map(mapping)


def _pipeline(estimator, features=None):
    features = features or FEATURES
    transform = ColumnTransformer([
        ("numeric", Pipeline([("impute", SimpleImputer(strategy="median", add_indicator=True)), ("scale", StandardScaler())]), [k for k in NUMERIC if k in features]),
        ("category", Pipeline([("impute", SimpleImputer(strategy="most_frequent")), ("encode", OneHotEncoder(handle_unknown="ignore"))]), [k for k in CATEGORICAL if k in features]),
    ])
    return Pipeline([("preprocess", transform), ("model", estimator)])


class ModelService:
    def __init__(self, model_path=None):
        self.model_path = model_path
        self.repository = ModelRepository()

    def _path(self):
        return self.model_path or current_app.config["MODEL_PATH"]

    def train(self, frame, source):
        if "cgpa" not in frame.columns and "sgpa" in frame.columns:
            raise ValidationError("Training requires CGPA. SGPA cannot be used as a substitute.")
        target = _target(frame["placed"])
        valid = target.notna()
        frame, target = frame.loc[valid].copy(), target.loc[valid].astype(int)
        if len(frame) < 20 or target.nunique() != 2 or target.value_counts().min() < 3:
            raise ValidationError("Training requires at least 20 labeled rows and at least three examples of each outcome for probability calibration.")
        for column in FEATURES:
            if column not in frame:
                frame[column] = np.nan
        features = PROFILE_FEATURES
        inputs = frame[features].copy()
        for column in [k for k in NUMERIC if k in features]:
            inputs[column] = pd.to_numeric(inputs[column], errors="coerce")
            inputs.loc[~np.isfinite(inputs[column]) | (inputs[column] < 0), column] = np.nan
        if any(inputs[column].notna().sum() == 0 for column in features):
            raise ValidationError("Training requires at least one valid value for each profile field.")
        for column, maximum in (("cgpa", 10), ("tenth_percentage", 100), ("twelfth_percentage", 100)):
            if (inputs[column] > maximum).any():
                raise ValidationError(f"{column} must not exceed {maximum}.")
        x_train, x_test, y_train, y_test = train_test_split(inputs, target, test_size=.22, random_state=42, stratify=target)
        candidates = {
            "Logistic Regression": LogisticRegression(max_iter=1200, class_weight="balanced", random_state=42),
            "Decision Tree": DecisionTreeClassifier(max_depth=5, min_samples_leaf=4, class_weight="balanced", random_state=42),
        }
        scored = []
        folds = min(3, int(y_train.value_counts().min()))
        if folds < 2:
            raise ValidationError("Not enough examples of each outcome for validation.")
        cv = StratifiedKFold(n_splits=folds, shuffle=True, random_state=42)
        for name, estimator in candidates.items():
            pipeline = _pipeline(estimator, features)
            score = cross_val_score(pipeline, x_train, y_train, cv=cv, scoring="f1", error_score="raise").mean()
            scored.append((float(score), name))
        _, name = max(scored, key=lambda item: item[0])
        calibrated = CalibratedClassifierCV(estimator=_pipeline(candidates[name], features), method="sigmoid", cv=cv, ensemble=True)
        calibrated.fit(x_train, y_train)
        probabilities = calibrated.predict_proba(x_test)[:, 1]
        prediction = calibrated.predict(x_test)
        calibration = []
        for low, high in zip([0, .2, .4, .6, .8], [.2, .4, .6, .8, 1.000001]):
            mask = (probabilities >= low) & (probabilities < high)
            if mask.any():
                calibration.append({"mean_probability": round(float(probabilities[mask].mean()), 3),
                                    "observed_rate": round(float(y_test.to_numpy()[mask].mean()), 3),
                                    "count": int(mask.sum())})
        metrics = {"accuracy": round(accuracy_score(y_test, prediction), 3), "precision": round(precision_score(y_test, prediction, zero_division=0), 3), "recall": round(recall_score(y_test, prediction, zero_division=0), 3), "f1": round(f1_score(y_test, prediction, zero_division=0), 3), "brier": round(brier_score_loss(y_test, probabilities), 3), "roc_auc": round(roc_auc_score(y_test, probabilities), 3), "confusion_matrix": confusion_matrix(y_test, prediction, labels=[0, 1]).tolist(), "cv_f1": {n: round(s, 3) for s, n in scored}}
        metrics["calibration"] = calibration
        reference = x_train.sample(min(24, len(x_train)), random_state=42).replace({np.nan: None}).to_dict("records")
        artifact = {"pipeline": calibrated, "name": name, "metrics": metrics, "trained_at": datetime.now(timezone.utc).isoformat(), "rows": int(len(frame)), "source": source, "demo_model": "synthetic" in source.lower(), "placed_rate": round(float(target.mean()), 3), "artifact_version": 3, "probability_calibrated": True, "reference": reference}
        artifact["features"] = features
        with _model_lock:
            return self.repository.save(artifact)

    def get_model(self):
        with _model_lock:
            artifact = self.repository.active()
            if artifact:
                if not artifact.get("features") and artifact.get("source") in ("Synthetic demo dataset", SAMPLE_DATASET_SOURCE):
                    sample_path = current_app.config["SAMPLE_DATASET_PATH"]
                    return self.train(pd.read_csv(sample_path), SAMPLE_DATASET_SOURCE)
                return artifact
            sample_path = current_app.config["SAMPLE_DATASET_PATH"]
            if not sample_path.is_file():
                raise FileNotFoundError("Bundled sample training dataset was not found.")
            return self.train(pd.read_csv(sample_path), SAMPLE_DATASET_SOURCE)

    def predict(self, values, artifact=None):
        artifact = artifact or self.get_model()
        features = artifact.get("features", FEATURES)
        if any(k in features and (values.get(k) is None or pd.isna(values.get(k))) for k in ("aptitude_score", "communication_score")):
            raise ValidationError("This model uses retired manual scores. Ask an administrator to retrain it with the current profile fields.", 409)
        row = pd.DataFrame([values], columns=features)
        classes = list(artifact["pipeline"].classes_)
        probabilities = artifact["pipeline"].predict_proba(row)[0]
        placed_probability = float(probabilities[classes.index(1)])
        if not artifact.get("probability_calibrated", False):
            # Legacy uploaded models cannot be recalibrated without the source
            # CSV. Smooth hard 0/1 outputs until the admin retrains from data.
            placed_probability = 0.01 + 0.98 * placed_probability
        placed_probability = min(1.0, max(0.0, placed_probability))
        source = artifact["source"]
        is_demo_model = "synthetic" in source.lower()
        return Prediction("Placed" if placed_probability >= .5 else "Not Placed", round(placed_probability, 4), round(max(placed_probability, 1 - placed_probability), 4), artifact["name"], is_demo_model, artifact.get("version", "legacy"), source)

    def explain(self, values, artifact):
        """Permutation Shapley estimates over original features and training references."""
        reference = artifact.get("reference")
        if not reference:
            return None
        features = artifact.get("features", FEATURES)
        rng = np.random.default_rng(42)
        rows, paths = [], []
        for _ in range(4):
            for background in reference:
                order = list(rng.permutation(features))
                current = {k: background.get(k) for k in features}
                rows.append(current.copy())
                for key in order:
                    current[key] = values.get(key)
                    rows.append(current.copy())
                paths.append(order)
        frame = pd.DataFrame(rows, columns=features).replace({None: np.nan})
        probabilities = artifact["pipeline"].predict_proba(frame)[:, list(artifact["pipeline"].classes_).index(1)]
        matrix = probabilities.reshape(len(paths), len(features) + 1)
        contributions = dict.fromkeys(features, 0.0)
        for order, path in zip(paths, matrix):
            for key, delta in zip(order, np.diff(path)):
                contributions[key] += float(delta) / len(paths)
        return {"method": "Permutation Shapley estimate", "reference": "Sample of training records", "baseline": round(float(matrix[:, 0].mean()), 4), "contributions": {k: round(v, 4) for k, v in contributions.items()}, "note": "Associations in the model, not causal effects."}
