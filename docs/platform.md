# GradPath AI — An Explainable Placement Prediction and Personalized Career Readiness Platform

Author: Mahesh Bhatt

## Overview

GradPath helps students review placement estimates, explore hypothetical changes and plan career preparation. Officers manage drives and review recorded application stages. Predictions support guidance and must never determine access to opportunities.

## Implemented workflows

- Placement checks save CGPA, marks, selected skills and experience with model version, source and date. SGPA is a separate measure and is no longer substituted for CGPA.
- New models use structured academic and experience fields. Manual aptitude and communication scores are excluded. Skill tests remain available for practice and retain their own results.
- Older uploaded models that require manual scores must be retrained by an officer. The original bundled demo artifact without a feature list is upgraded on use. Other active versions remain in place until an officer trains or activates a model. Existing saved records remain available.
- Explanations estimate original feature contributions by averaging marginal changes over permutations and a sample of training records. The contributions sum to the difference from the reference estimate, subject to rounding. They describe model associations, not causal effects. Legacy models without a reference sample require retraining for explanations.
- The simulator uses the baseline's saved model version. Changes are hypothetical and do not create assessments. Range warnings use fitted numeric ranges where available and otherwise the sampled reference and cannot detect every unusual profile.
- Roadmaps use a role catalog and weekly exercises. Published admin resources linked to a role or matching skill topic are included in newly generated plans. Students can mark tasks complete and attach HTTPS evidence. Completion is self-reported. Earlier plans remain available.
- Skill tests use a server-side question bank, randomized selection, expiry and one submission per attempt. Officers can create, edit, archive and restore questions with custom topics and Easy, Medium or Hard difficulty. Attempts retain their question snapshot. Confirmed results retain their assessment provenance in history. Interviews use keyword coverage for practice feedback.
- Resume analysis processes a consenting student's PDF in memory, compares catalog terms with a role or pasted description and stores short evidence excerpts. Students can correct extracted profile sections. Scanned PDFs require OCR before upload. Raw files are not retained.
- Portfolio Analyzer has been removed from the workspace. Existing portfolio reports remain in storage.

### Publishing learning materials

Open **Admin → Learning resources → Add resource**. Enter the title, topic, description, outcomes and level. Upload an unencrypted PDF up to 4 MB, provide HTTPS references, or both. Set the status to Published to make the material visible under **Student → Learning library**. Draft and archived resources remain visible to admins. An optional roadmap role links the lesson to newly generated roadmaps. Students can mark lessons complete in their own accounts.

In **Admin → Question bank**, add, edit, archive or restore questions. Custom topics and three difficulty levels are supported. Use **Import questions from CSV** to download a template and import up to 250 validated rows at a time. Answer numbers are 1–4. Existing test attempts retain their original questions.
- Officers create drives with academic eligibility limits. Students see individual checks and can register eligible applications. Officers record permitted stage transitions. A placed stage is an officer recorded outcome. Training assignments and in-app notifications are available.
- Progress uses saved records and offers a personal PDF. Admin analytics distinguish saved predictions, unique assessed students and application stages. The verified rate uses distinct students with a Placed or Rejected stage as its denominator. Lists and analytics currently cap retrieval at 5,000 records.

### Notifications and profile

Open the bell beside the profile icon to see all updates or only unread ones. Students can complete assigned tasks in **Training**, including older assignments, and open **My applications** from a stage update. Officers receive alerts for new applications and self-reported training completions. These alerts start with new activity. Existing assignments and messages remain available.

The bell refreshes when opened, when the tab becomes visible and every minute while visible. Reading a notification and completing a task are separate actions. Both roles use `GET /api/notifications` and `PATCH /api/notifications/<id>`, scoped to the signed-in account. Only students can submit their own training completions through `PATCH /api/training/<id>`. A new optional `task_id` links assignments to alerts without a migration.

The profile menu shows the signed-in name, role, email and account ID. Copy the ID or sign out there. Press Escape to close either menu.

### Checking placement drive eligibility

In **Placement drives**, select **Check eligibility**. If academic details are missing, choose **Complete placement check** or **Update placement check**, fill in the form and select **Get estimate** to save it. Use **Recheck eligibility** to return to the selected drive. Applying is a separate action.

The server reads only the signed-in student's latest saved assessment. CGPA must meet or exceed the published minimum and active backlogs must be at or below the maximum. Zero is a valid count. A failed limit means **Not eligible**. Otherwise a missing or invalid value means **Insufficient information**. SGPA cannot stand in for cumulative CGPA. Simulations and placement likelihood never decide eligibility.

Recommended skills use the primary skill and the latest saved resume report's skill list, including saved corrections. These matches are for the student’s guidance. They do not establish proficiency. The application endpoint checks academic limits and the deadline again. An existing application shows its stage when the student checks the drive again.

## Model training

The bundled CSV is synthetic. Its metrics and predictions are illustrative. An officer may upload a CSV and label its source. A source label is an administrative declaration and does not establish data validity. Obtain consented, anonymized historical data with a defined placement observation window before using estimates in practice.

The training service compares regularized logistic probabilities with sigmoid-calibrated logistic and decision tree probabilities using stratified cross-validation on a training partition. Candidate selection minimizes Brier score. See [verification](verification.md) for methodology and limitations. Metrics include accuracy, precision, recall, F1, Brier score, ROC AUC, a confusion matrix and calibration bins. Student or cohort group splits and fairness evaluation require a suitable dataset and are not implemented. Never use the estimate to exclude students.

## Storage and security

Existing users and student records remain in place. MongoDB collections contain career plans, assessment attempts, interview sessions, resume and legacy portfolio reports, drives, applications, training tasks, notifications, question bank entries, learning resources, lesson completions, model versions and an active model pointer. Local development uses JSON and trusted local model files. Production requires MongoDB, a Redis-compatible rate limit URL, strong JWT and admin bootstrap secrets and an allowed frontend origin. Production model artifacts are stored in MongoDB. Only server-trained artifacts and existing trusted local artifacts are loaded. Back up the database before migration.

## Local setup

From the project root in PowerShell

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
python app.py
```

Edit `.env` with local settings and secrets before starting. Preserve an existing `.env` instead of copying over it. In a second terminal

```powershell
cd frontend
npm ci
npm run dev
```

Open the Vite URL. Register a student normally. The first administrator can register with the configured private bootstrap key. Existing admin accounts prevent another bootstrap signup.

## Verification

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
cd ..\frontend
npm run build
npm run test:e2e
```

Tests use temporary local storage and synthetic accounts. MongoDB, Redis and Render deployment require separate environment checks.

## Deployment and rollback

Deploy the backend as a Python web service with root `backend`, build `pip install -r requirements.txt` and start `python app.py`. Set `APP_ENV=production`, `HOST=0.0.0.0`, `MONGO_URI`, `MONGO_DB`, `JWT_SECRET`, `ADMIN_BOOTSTRAP_KEY`, `RATELIMIT_STORAGE_URI` and `FRONTEND_ORIGIN`. Render supplies `PORT`. Use HTTPS and keep secrets in the service environment.

Deploy the frontend as a static site with root `frontend`, build `npm ci && npm run build` and publish `dist`. Set `VITE_API_BASE_URL` to the backend HTTPS URL ending in `/api` before building. Configure the backend origin to the exact frontend origin. Back up MongoDB and verify the API, signup and a fresh check in the deployed environment.

The frontend bundles its fonts and styles with Vite. On Render, set
`VITE_API_BASE_URL` in the static site's environment and choose **Save, rebuild and deploy**
after changing it. The build checks for unresolved Git conflict markers and validates
the API address on Render. Set the backend's `FRONTEND_ORIGIN` to the frontend's
HTTPS origin without a trailing path.

To check the compiled frontend locally, run `npm run test:production` from
`frontend`. It builds and serves the production bundle with an isolated test API.
The test setup described above requires the backend virtual environment and Chrome
on Windows.

Administrators can reactivate a stored model version. For application rollback, redeploy the previous known working commit and retain the database. New collections are additive. Legacy assessments remain readable and need a new check for explanations and simulations.

## Limitations

The bundled question bank is small. Officers can expand it in the website. Interview feedback measures keyword coverage. Role definitions and fallback links are maintained in code, while officers manage library materials in the website. Email notifications, live job feeds, voice transcription, cohort validation, independent verification of roadmap evidence, full pagination and production load testing remain future work. No deployment has been performed by this implementation.
