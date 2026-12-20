# GradPath AI — Student Placement Prediction

**An explainable placement prediction and personalized career readiness platform**

GradPath AI helps students understand placement estimates, prepare for roles and track applications. Placement officers manage learning materials, training, recruitment drives and verified outcomes from a separate workspace.

**Project team** · Mahesh Bhatt, Subham Bisht, Rohit Singh Rawat and Bhawesh Panda

## Problem and solution

Students often lack a clear view of their readiness and the steps they can take to prepare. Officers need a central place to support students and track recruitment. GradPath combines a machine learning estimate with explanations, practice tools and published drive criteria.

## Features

| Student workspace | Placement officer workspace |
| --- | --- |
| **Placement check** · Save academic and experience details and view the model estimate and feature contributions. | **Overview and students** · Review saved checks, student counts and skill gaps. |
| **Career simulator** · Compare hypothetical changes using the same model version. | **Training** · Assign tasks and review self-reported completion. |
| **Career roadmap** · Generate a role-based plan, track tasks and attach evidence. | **Learning resources** · Publish PDF lessons, reference links and learning outcomes. |
| **Skill tests and mock interviews** · Practice timed questions and review feedback. | **Question bank** · Add, edit, archive or import questions from CSV. |
| **Resume analyzer** · Compare a PDF with a role or job description and correct extracted details. | **Companies and drives** · Publish criteria and deadlines, review applications and record outcome stages. |
| **Learning library and progress** · Complete lessons, review history and download a readiness report. | **Data and models** · Upload training CSVs, review metrics and activate a saved model version. |
| **Placement drives and applications** · Check eligibility, apply and follow the application stage. | **Reports** · Export assessment data and review recorded outcomes. |

Students can also take fixed **Skill certificate** assessments, review code-reading exercises, build daily streaks, maintain a career portfolio and schedule interview practice. Job recommendations use published drives and recorded eligibility. Officers can grant cohort-scoped recruiter and faculty access and review paginated readiness reports.

Certificate records require 8 of 10 correct answers and are unproctored. Public verification matches a supplied name and code without disclosing the name. Records do not establish identity or external accreditation. Recruiters see opted-in portfolios, while faculty receive limited cohort aggregates.

Both workspaces include responsive navigation, a profile menu and a notification bell. Students receive application updates and training assignments. Officers receive alerts for new applications and self-reported training completions.

## How it works

1. A student signs in and submits a placement check using cumulative CGPA, Class 10 and 12 marks, degree, primary skill, projects, internships and active backlogs.
2. Flask validates the profile and passes it through the active model's preprocessing and prediction pipeline. The result is saved with its model version and data source.
3. The explanation estimates each feature's contribution relative to sampled training profiles. These contributions describe model associations and do not establish causation.
4. The simulator compares changes against the saved assessment using the same model version. Simulations do not overwrite the assessment.
5. Drive eligibility is checked separately against published academic limits and deadlines. Officers record actual application stages.

Manual aptitude and communication scores are excluded from newly trained placement models. Skill tests remain available for practice. CGPA is cumulative and is kept distinct from semester SGPA.

## Model training and results

The [model service](backend/app/services/model_service.py) validates labeled CSVs, imputes missing values, scales numeric fields and encodes categories. It compares regularized logistic regression with sigmoid-calibrated logistic regression and decision trees using stratified cross-validation. The candidate with the lowest validation Brier score is evaluated on a held-out test set.

The [1,500-row synthetic dataset](backend/data_seed/synthetic_student_placement_1500.csv) produced the following local result after training. The selected model was sigmoid-calibrated logistic regression, evaluated on 330 held-out rows.

| Accuracy | Precision | Recall | F1 score | ROC AUC | Brier score |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 81.5% | 80.8% | 84.1% | 82.4% | 0.901 | 0.129 |

These figures describe a synthetic demonstration. Real-world predictive validity remains unverified. A placement estimate is not a guarantee and should never be used to exclude students from opportunities.

### Training a model

1. Sign in as a placement officer and open **Data & models**.
2. Select the data source type and upload a CSV with a `placed` target column containing both outcomes. The app requires at least 20 labeled rows and at least three examples of each outcome.
3. Review the new metrics and source. Uploading trains and activates a model. Use **Model versions** to reactivate a previous version if needed.

The repository also includes a [300-row sample](backend/data_seed/sample_synthetic_student_placement.csv) and a [2,000-row synthetic dataset](PBL_Deliverables/Placement_Datasets/synthetic_student_placement_2000.csv). Use consented, anonymized historical records with verified outcomes and independent cohort evaluation before making real-world accuracy claims.

## Technology and architecture

| Layer | Technology |
| --- | --- |
| Frontend | React, JavaScript, Vite, CSS, Lucide React, Recharts |
| Backend | Python, Flask, JWT authentication, password hashing, role authorization, Flask-Limiter |
| Machine learning | pandas, NumPy, scikit-learn, joblib |
| Storage | MongoDB with PyMongo, or local JSON and trusted model files for development |
| Documents | PyMuPDF for resume processing and PDF reports |
| Testing | Python unittest, Playwright, Vite build |

The React interface calls the Flask API. Controllers validate requests and enforce access rules, services implement the workflows, and repositories manage persistence.

```text
backend/
  app/controllers/     API endpoints
  app/services/        Prediction, careers, practice and placement logic
  app/repositories/    MongoDB and local storage
  app/models/          Domain models
  data_seed/           Synthetic training datasets
  tests/               Backend tests and model audit
frontend/
  src/pages/           Student and officer screens
  src/components/      Shared interface components
  tests/               Browser regression tests
docs/                  Platform guide and verification
PBL_Deliverables/      Presentation, report and team guides
```

## Run locally

Install Python, Node.js with npm and Git. From the repository root in PowerShell, set up the backend.

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `backend/.env` before starting. Set private random values for `JWT_SECRET` and `ADMIN_BOOTSTRAP_KEY`. Leave `MONGO_URI` empty for local development storage, or set it and `MONGO_DB` to use MongoDB. Keep credentials out of Git.

```powershell
.\.venv\Scripts\python.exe app.py
```

In a second terminal at the repository root, start the frontend.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Flask listens on port 5000 by default. Register as a student or use the private bootstrap key to register the first administrator.

## Testing

From the repository root after installation, run the following commands.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
Set-Location ..\frontend
npm run build
npm run test:e2e
```

Browser tests use isolated local storage and synthetic accounts. The Windows configuration uses Chrome by default. See the [verification guide](docs/verification.md) for test coverage and model audit details.

## Deployment

The [platform guide](docs/platform.md) covers production settings and rollback. For Render, deploy the backend from `backend` with `pip install -r requirements.txt` and start it with `python app.py`. Configure production MongoDB, Redis rate limiting, private secrets, `HOST=0.0.0.0` and the frontend origin in the service environment.

Deploy the frontend as a static site from `frontend` with `npm ci && npm run build` and publish `dist`. Set `VITE_API_BASE_URL` to the backend HTTPS URL ending in `/api` before building.

## Limitations and future scope

- Validate predictions on representative, consented historical cohorts and assess calibration and fairness.
- Validate interview feedback beyond text cues and grow the question banks.
- Add isolated code execution, OCR for scanned resumes, email delivery and optional voice practice. Email preferences currently create previews only.
- Improve pagination, reporting filters and production load testing.

## Documentation

- [Platform guide](docs/platform.md) · Workflows, storage, setup and deployment
- [Verification report](docs/verification.md) · Model audit, test methodology and limitations
- [Team code guide](PBL_Deliverables/GradPath_AI_Team_Code_Guide.docx) · Code structure and workflow

## Authors

1. Mahesh Bhatt
2. Subham Bisht
3. Rohit Singh Rawat
4. Bhawesh Panda

