# GradPath AI — Student Placement Prediction and Career Readiness Platform

## Project Overview

GradPath AI is a full-stack, machine-learning-based PBL project designed to help students assess their placement readiness, identify areas for improvement and prepare for career opportunities. It combines explainable placement prediction, personalized career planning, practical assessments and placement management in a single web application.

The platform provides separate workspaces for students and placement officers. Students can monitor their preparation, while officers can manage placement drives, training activities, applications and machine-learning models.

## Project Objectives

- Estimate student placement readiness using academic and experience-related data.
- Explain model predictions and explore hypothetical improvements.
- Provide structured career preparation and progress tracking.
- Help placement officers manage recruitment activities and verified outcomes.
- Maintain secure, role-based access to student information.

## Key Features

### Student Module

- **Placement Prediction:** Estimates placement likelihood using CGPA, school marks, degree, technical skills, projects, internships and backlogs.
- **Explainable AI:** Displays feature contributions to help students understand how their profile influences the model estimate.
- **What-If Simulator:** Compares hypothetical profile improvements using the same model version without changing saved assessments.
- **Career Roadmap:** Generates role-based weekly preparation plans with task completion and evidence tracking.
- **Skill Tests:** Provides timed, randomized practice assessments with server-side grading and saved results.
- **Mock Interviews:** Offers role-based interview questions and keyword-based feedback for practice.
- **Resume Analyzer:** Extracts text from PDF resumes and compares skills with a selected role or job description.
- **GitHub Portfolio Analyzer:** Reviews public repository metadata, file paths and README evidence using the GitHub API.
- **Placement Drives:** Displays recruitment opportunities, eligibility requirements and application status.
- **Progress Tracking:** Maintains assessment history, training progress, in-app notifications and downloadable personal PDF reports.

### Placement Officer / Admin Module

- View student assessments, skill gaps and preparation statistics.
- Create placement drives and configure academic eligibility requirements.
- Manage student applications and record recruitment-stage transitions.
- Assign training activities and monitor student completion.
- Maintain the assessment question bank by adding questions.
- Export student prediction records and review verified placement outcomes separately from model estimates.
- Upload labeled CSV datasets, retrain models, inspect evaluation metrics and activate previous model versions.

## Machine Learning Workflow

1. Validate student inputs and labeled training data.
2. Handle missing values, scale numerical features and encode categorical features.
3. Compare regularized Logistic Regression, calibrated Logistic Regression and calibrated Decision Tree models using stratified cross-validation where supported by the dataset.
4. Select the candidate with the lowest cross-validated Brier score and evaluate it on a held-out partition.
5. Generate placement estimates and feature explanations using sampled marginal contributions.
6. Save model versions and assessment metadata for reproducibility.

Evaluation metrics include accuracy, precision, recall, F1 score, ROC AUC, Brier score, confusion matrix and calibration groups. Models that predict only one class during evaluation produce an **Inconclusive** result for new assessments.

Manual aptitude and communication scores are excluded from the current placement model. Practice test results are tracked separately.

## Technology Stack

| Layer                | Technologies                                             |
| -------------------- | -------------------------------------------------------- |
| Frontend             | React, JavaScript, CSS, Vite                             |
| UI and Visualization | Lucide React, Recharts                                   |
| Backend              | Python, Flask, REST APIs                                 |
| Machine Learning     | scikit-learn, Pandas, joblib                             |
| Database             | MongoDB, PyMongo; JSON for local development             |
| Authentication       | JWT, Werkzeug password hashing, role-based authorization |
| Resume Processing    | PyMuPDF                                                  |
| External Integration | GitHub REST API                                          |
| Testing              | Python unittest, Playwright                              |
| Production           | Waitress, Redis-backed rate limiting                     |

## Project Structure

```text
Student_Placement_Prediction/
├── backend/
│   ├── app/
│   │   ├── controllers/       # API request handlers
│   │   ├── services/          # ML and business logic
│   │   ├── repositories/      # Data persistence
│   │   ├── models/            # Domain entities
│   │   ├── config.py
│   │   ├── routes.py
│   │   └── security.py
│   ├── data_seed/             # Synthetic training dataset
│   ├── tests/                 # Backend and model tests
│   ├── .env.example
│   ├── app.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/             # Student and officer workspaces
│   │   ├── App.jsx
│   │   └── api.js
│   ├── tests/                 # Browser workflow tests
│   └── package.json
├── docs/
│   ├── platform.md
│   └── verification.md
└── README.md
<<<<<<< HEAD
```

## Installation and Setup

### Prerequisites

=======
Installation and Setup
Prerequisites

> > > > > > > 310044ed4d951382f78bc31eb77659f931cd5f35

- Python 3.10 or later
- Node.js 18 or later and npm
- Git
- MongoDB (optional for local development; required in production)
  <<<<<<< HEAD

### 1. Clone the Repository

```powershell
git clone -b gradpath-career-platform https://github.com/MAHESH549990/Student_Placement_Prediction.git
cd Student_Placement_Prediction
```

### 2. Configure the Backend

```powershell
=======
1. Clone the Repository
git clone -b gradpath-career-platform https://github.com/MAHESH549990/Student_Placement_Prediction.git
cd Student_Placement_Prediction
2. Configure the Backend
>>>>>>> 310044ed4d951382f78bc31eb77659f931cd5f35
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
<<<<<<< HEAD
```

Edit `backend/.env` before starting the server. Configure `JWT_SECRET`, `ADMIN_BOOTSTRAP_KEY` and, if using MongoDB, `MONGO_URI` and `MONGO_DB`. Keep secrets private and never commit `.env`.

```powershell
python app.py
```

### 3. Start the Frontend

Open a second terminal from the project root:

```powershell
cd frontend
npm ci
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:5000

Students can register normally. The first administrator can register using the private administrator bootstrap key. Local JSON storage is available when no MongoDB URI is configured in development.

## Testing

Run from the project root after setup:

```powershell
=======
Edit backend/.env before starting the server. Configure JWT_SECRET, ADMIN_BOOTSTRAP_KEY and, if using MongoDB, MONGO_URI and MONGO_DB. Keep secrets private and never commit .env.
python app.py
3. Start the Frontend
Open a second terminal from the project root:
cd frontend
npm ci
npm run dev
- Frontend: http://localhost:5173
- Backend: http://localhost:5000
Students can register normally. The first administrator can register using the private administrator bootstrap key. Local JSON storage is available when no MongoDB URI is configured in development.
Testing
Run from the project root after setup:
>>>>>>> 310044ed4d951382f78bc31eb77659f931cd5f35
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
cd ..\frontend
npm run build
npm run test:e2e
<<<<<<< HEAD
```

The repository includes backend regression tests, browser workflow tests and a model audit script. See [Verification Report](docs/verification.md) for documented results and limitations.

## Data and Model Limitations

=======
The repository includes backend regression tests, browser workflow tests and a model audit script. See [Verification Report](docs/verification.md) for documented results and limitations.
Data and Model Limitations

> > > > > > > 310044ed4d951382f78bc31eb77659f931cd5f35

- The bundled training dataset is synthetic and intended for demonstration only.
- Placement estimates are not guarantees of employment and must not determine access to recruitment opportunities.
- Real-world validation requires representative, anonymized historical placement records and independent evaluation.
- Interview feedback is keyword-based; resume and portfolio analysis use structured evidence rather than a generative AI service.
- Scanned resumes require OCR before upload. GitHub API rate limits may affect portfolio analysis.
  <<<<<<< HEAD

## Future Scope

=======
Future Scope

> > > > > > > 310044ed4d951382f78bc31eb77659f931cd5f35

- Validate models on real placement cohorts and evaluate fairness and calibration.
- Expand assessment question banks and interview feedback methods.
- Integrate live job feeds, email notifications and voice transcription.
- Improve administrative editing, pagination and reporting filters.
- Conduct production deployment, load testing and live database verification.
  <<<<<<< HEAD

## Documentation

- [Platform Guide](docs/platform.md) — workflows, architecture, storage and deployment configuration.
- [Verification Report](docs/verification.md) — testing methodology, model audit and known limitations.

## Authors

1. Mahesh Bhatt
2. Subham Bisht
3. Rohit Singh Rawat
4. # Bhawesh Panda
   Documentation

- [Platform Guide](docs/platform.md) — workflows, architecture, storage and deployment configuration.
- [Verification Report](docs/verification.md) — testing methodology, model audit and known limitations.
  Authors

1. Mahesh Bhatt
2. Subham Bisht
3. Rohit Singrawat
4. Bhavish Panda
