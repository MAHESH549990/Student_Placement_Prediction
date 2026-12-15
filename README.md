# GradPath AI — An Explainable Placement Prediction and Personalized Career Readiness Platform

A full-stack application for students to estimate placement readiness and for administrators to manage student predictions and train the model.

## Problem statement

Students often have limited, scattered feedback about how academics, skills, projects, internships, aptitude, and communication relate to placement readiness. Placement teams also need a consistent way to review student profiles and outcomes.

## Proposed solution

GradPath collects a student profile, estimates placement likelihood from a trained classification model, and presents practical next steps for improvement. Administrators can review saved estimates, model metrics, and retrain from labeled CSV data. Predictions are decision-support estimates, not guarantees of employment.

## Project objectives

- Give students a private place to check their placement readiness and see tailored improvement suggestions.
- Let administrators review saved student estimates and placement trends.
- Compare and evaluate machine-learning models using a consistent data-preparation workflow.
- Keep student and administrator access separate with authentication and role authorization.

## Overview

- Students submit cumulative CGPA, school marks, degree, primary skill, projects, internships and backlogs. They can review a model explanation, compare a scenario, create a roadmap, practice skill tests and interviews, review a resume or GitHub portfolio, and apply to placement drives.
- Officers review saved checks separately from verified outcomes. They can assign training, manage applications, review scores, upload labeled CSV data and activate earlier models.
- Flask and scikit-learn evaluate candidate models using cross-validation and a held-out sample. See the [verification report](docs/verification.md) for the synthetic model's limitations.
- MongoDB stores users and assessment records. Local JSON is available for development. Password hashing, expiring JWTs and role checks protect account access.

The included `sample_synthetic_student_placement.csv` contains generated examples and is used to train the default model when no model has been saved. It is not real student history; predictions from it are illustrative and should not be used for placement decisions. Administrators can replace it by uploading a labeled CSV.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, JavaScript, Vite, Lucide React, Recharts |
| Backend API | Python, Flask, Flask-CORS |
| Data and ML | Pandas, scikit-learn, joblib |
| Persistence | MongoDB with PyMongo; local JSON fallback for development |
| Security | PyJWT bearer tokens, Werkzeug password hashing, Flask-Limiter |
| Production server | Waitress; Redis-backed rate limiting is required in production |

## Model workflow

On first use, the API trains from `sample_synthetic_student_placement.csv`. It validates and cleans CSV data, imputes missing numeric and categorical features, scales numeric values, and one-hot encodes categories. It compares a regularized logistic model and sigmoid-calibrated logistic and tree models by cross-validated Brier score. Smaller scores indicate lower average squared probability error. The evaluation view reports accuracy, precision, recall, F1, ROC AUC, calibration groups and baseline error. A model predicting one class throughout evaluation receives an Inconclusive label on new estimates.

## Backend structure

The Flask API uses MVC-style layers: `app/routes.py` registers routes, `app/controllers/` handles HTTP, `app/services/` contains business and ML logic, `app/repositories/` handles persistence, `app/models/` defines domain entities, and `app/security.py` handles JWT authorization. Development uses Flask’s local server. Production mode uses Waitress and requires strong secrets plus a shared Redis rate-limit store.

## Run locally

Requirements: Python 3.10+, Node.js 18+.

```powershell
# Terminal 1 — API
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Replace the JWT_SECRET and ADMIN_BOOTSTRAP_KEY placeholders in backend/.env
python app.py

# Terminal 2 — web app
cd frontend
npm install
npm run dev
```

Open the Vite URL (normally http://localhost:5173). The API defaults to http://localhost:5000. MongoDB connection settings and generated secrets are in `backend/.env`, which is excluded from Git. Student accounts can sign up directly. To create an administrator, expand **Administrator account setup** during signup and enter `ADMIN_BOOTSTRAP_KEY` from `backend/.env`; keep that code private. Local JSON is used only when development runs without a configured MongoDB URI. An unavailable configured database produces an error.

## CSV format

Include `placed` (1 or 0, true or false, yes or no, placed or not placed) and all eight columns `cgpa`, `tenth_percentage`, `twelfth_percentage`, `technical_skills`, `projects`, `internships`, `backlogs` and `degree`. Each column needs valid values. The pipeline imputes individual missing entries. Include at least 20 labeled rows with at least three of each outcome and one pre-placement row per student. Use anonymized unique identifiers if supplying `student_id`. Manual aptitude and communication scores are ignored.

## API

- `POST /api/auth/signup`, `/api/auth/login`; authenticated `GET /api/auth/me`
- Admin-only: `GET /api/overview`, `/api/model/metrics`; `POST /api/data/upload`
- Authenticated: `GET /api/students`, `POST /api/predict`, `POST /api/students`
- Authenticated routes require `Authorization: Bearer <token>`.

## Future scope

- Validate predictions on larger, recent, real placement cohorts and monitor calibration and fairness across groups.
- Add explanations showing which profile factors contributed most to an estimate.
- Track student progress over time and refresh career recommendations as skills improve.
- Add dataset versioning, model comparison history, and placement-office reporting exports.

## Author

**Mahesh Bhatt**
The feature platform, setup, API workflows, model methodology and deployment limitations are documented in [Platform guide](docs/platform.md). Author Mahesh Bhatt.
