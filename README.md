# GradPath AI — Student Placement Prediction

**An explainable placement prediction and personalized career readiness platform**

**Project team** · Mahesh Bhatt, Subham Bisht, Rohit Singh Rawat and Bhawesh Panda

## Abstract

GradPath AI uses machine learning to estimate a student's placement likelihood. Students can see which factors influenced the estimate, simulate improvements and follow a weekly career plan. Placement officers use a separate dashboard to publish drives, assign training and record recruitment outcomes.

## Problem and objectives

Students need to know which skills to develop and whether they qualify for a particular drive. GradPath recommends practice based on each student's target role and checks eligibility against the employer's published academic requirements.

## Scope and deliverables

| Module | What users can do |
| --- | --- |
| Placement check | Save an assessment, review feature contributions and compare hypothetical changes without altering the original profile. |
| Career preparation | Follow a 30, 60 or 90-day roadmap, take timed tests, practice interviews and download a progress report. |
| Learning library | Officers publish PDF lessons and reference links, set learning outcomes and manage practice questions. Students browse materials, mark completion and take timed tests. |
| Resume | Compare a PDF resume with a role or job description and correct extracted skills. |
| Placement drives | Check eligibility, apply once per drive and track the application through each stage. |
| Officer dashboard | Review unique students and skill gaps, assign training, record outcomes, export CSV reports and manage model versions. |

## Methodology

The [model](backend/app/services/model_service.py) uses cumulative CGPA, Class 10 and 12 marks, degree, primary technical skill, projects, internships and active backlogs. The target is `placed` (1 or 0). Practice scores and student IDs are excluded.

1. Validate the CSV and split the records into training and test sets while preserving class proportions.
2. Fill missing values, scale numerical inputs and encode categories within each training fold.
3. Compare regularized logistic regression, calibrated logistic regression and a calibrated decision tree. Select the lowest average probability error (Brier score) across three folds.
4. Evaluate on held-out records. Explain each estimate relative to a sample of training profiles. Use the same model version for both simulator scenarios.

## Experimental results

The [1,500-row synthetic dataset](backend/data_seed/synthetic_student_placement_1500.csv) contains 771 simulated placements and 729 non-placements. **Calibrated logistic regression** trained on 1,170 records and correctly classified **269 of 330** test records.

| Accuracy | Precision | Recall | F1 score | ROC AUC | Brier score |
| ---: | ---: | ---: | ---: | ---: | ---: |
| **81.5%** | 80.8% | 84.1% | 82.4% | 0.901 | 0.129 |

The admin dashboard shows the active model's accuracy to one decimal place and refreshes it after training. **The 81.5% score applies to simulated data.** Real-world accuracy remains unverified.

<details>
<summary>Comparative analysis for the project report</summary>

Both models were evaluated on the same records within each column, using a 50% classification threshold.

| Model training source | Original 66 test records | New 330 test records |
| --- | ---: | ---: |
| [Original 300-row sample](backend/data_seed/sample_synthetic_student_placement.csv) | 66.7% | 52.7% |
| New 1,500-row sample | 65.2% | 81.5% |

The original model classified all 66 original cases as placed. The newer model identified 14 of the 22 non-placements on that set, but missed 15 of the 44 placements.

The datasets use different assumptions about placements. The larger sample's higher score on the new test set cannot be attributed to size alone. To reproduce the comparison, use a stratified 78/22 split with seed 42 on each dataset.

</details>

## Placement drive example

Suppose a drive requires **7.5 CGPA and zero active backlogs**. The [eligibility service](backend/app/services/placement_service.py) compares each limit with the student's latest saved placement check.

| Student record | Result | Next step |
| --- | --- | --- |
| CGPA 7.5 and zero backlogs | Eligible | Apply before the deadline. |
| CGPA 7.49 or one active backlog | Not eligible | Review the unmet requirement. |
| No saved assessment | Insufficient information | Complete **Placement check**, select **Get estimate** and return to recheck the drive. |

The page identifies skill matches from the primary skill and latest saved resume report. Recommended skills and model estimates never decide eligibility. Returning applicants see their current stage.

## Technology and architecture

| Layer | Technologies |
| --- | --- |
| Interface | React, JavaScript, Vite, CSS, Lucide React and Recharts |
| Backend and security | Python, Flask, JWT, password hashing, role checks and rate limits |
| Data and machine learning | MongoDB, PyMongo, pandas, NumPy, scikit-learn and joblib |
| Documents | PyMuPDF for resume processing and learning PDFs |
| Testing and hosting | Python unittest, Playwright, Render, Waitress and Redis |

React sends requests to Flask. [Controllers](backend/app/controllers) handle requests, [services](backend/app/services) run predictions and eligibility checks, and [repositories](backend/app/repositories) store records.

## PBL demonstration

1. Save a placement check, explain the estimate and simulate an extra project.
2. Publish a lesson in **Admin → Learning resources**, then open it in **Student → Learning library**. Create a question in **Admin → Question bank** and take the corresponding skill test as a student.
3. Generate a 60-day roadmap and review a resume match.
4. Check a drive's requirements, apply and open **My applications**.
5. As an officer, update the application stage. Return as the student and download the readiness report from **Progress**.

See the verification commands below for backend, browser and production build checks.

## Conclusion and future scope

GradPath connects preparation with recruitment while keeping predictions separate from verified outcomes. The next priority is to evaluate accuracy, calibration and fairness on anonymized, consented records from later cohorts. Other improvements include OCR for scanned resumes and a larger interview question bank.

## Local setup and verification

<details>
<summary>Run the project in Windows PowerShell</summary>

The local setup was tested with Python 3.13 and Node.js 22. Start in a new directory with Git and npm installed.

```powershell
git clone --branch gradpath-career-platform https://github.com/MAHESH549990/Student_Placement_Prediction.git
Set-Location Student_Placement_Prediction\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set private values for `JWT_SECRET` and `ADMIN_BOOTSTRAP_KEY` in `backend/.env`. Keep this file out of Git. For local JSON storage in development, leave `MONGO_URI` empty. For MongoDB, set `MONGO_URI` and `MONGO_DB`.

```powershell
.\.venv\Scripts\python.exe app.py
```

Open a second terminal at the repository root and start the frontend.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open [GradPath locally](http://localhost:5173). Flask runs on port 5000. Students can register directly. The first administrator uses the private setup key.

</details>

<details>
<summary>Reproduce the model evaluation and run tests</summary>

A fresh installation without a saved model starts with the 300-row sample. To reproduce the larger experiment in a demo instance, open **Admin → Data & models**, choose **Synthetic demo**, then upload `backend/data_seed/synthetic_student_placement_1500.csv`. Uploading trains and activates a new version. **Model versions** lets an officer restore a previous one.

Run the following commands from the repository root after installation.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
Set-Location ..\frontend
npm run build
npm run test:e2e
```

The browser suite uses temporary accounts and isolated storage. On Windows it uses Chrome by default.

</details>

<<<<<<< HEAD
[Platform guide and deployment](docs/platform.md) · [Original 300-row model audit](docs/verification.md) · [Backend tests](backend/tests/test_platform.py) · [Browser tests](frontend/tests/workspace.spec.js)
=======
- The bundled training dataset is synthetic and intended for demonstration only.
- Placement estimates are not guarantees of employment and must not determine access to recruitment opportunitie.
- Real-world validation requires representative, anonymized historical placement records and independent evaluation.
- Interview feedback is keyword-based; resume and portfolio analysis use structured evidence rather than a generative AI service.
- Scanned resumes require OCR before upload. GitHub API rate limits may affectt portfolio analysis.

## Future-Scope

- Validate models on real placement cohorts and evaluate fairness and calibration.
- Expand assessment question banks and interview feedback methods.
- Integrate live job feeds, email notifications and voice transcription.
- Improve administrative editing, pagination and reporting filters.
- Conduct production deployment, load testing and live database verification.

## Documentation

- [Platform Guide](docs/platform.md) — workflows, architecture, storage and deployment configuration.
- [Verification Report](docs/verification.md) — testing methodology, model audit and known limitations.

## Authors

1. Mahesh Bhatt
2. Subham Bisht
3. Rohit Singh Rawat
4. Bhawesh Panda

## Contact

- Email: sr25102019@gmail.com
>>>>>>> d05696e (Update README contact email)
