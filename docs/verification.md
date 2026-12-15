# GradPath AI verification

**15 December 2026 · Local Windows verification · Mahesh Bhatt's GradPath AI project**

**Local result** · All 10 backend tests and 8 Playwright cases passed. The production Vite build succeeded. No deployment was made.

## Decision

Use the bundled model for demonstrating the workflow only. It has no demonstrated ability to estimate a specific student's real probability of placement. A weak profile can receive a value near the average because the synthetic labels contain little signal. Changing a percentage by hand or moving the decision threshold to get a preferred answer would hide that issue.

## Model audit

The bundled 300-row synthetic CSV has 202 positive labels. A stratified 78/22 split with seed 42 gives 234 training rows (67.52% positive) and 66 evaluation rows (44 positive, 22 negative). The label is the CSV's binary `placed` value. The file does not establish a real observation window. No deployed artifact or private records were examined.

Training compares probability predictions using stratified cross-validation within the training partition. The Brier score is the average of the squared difference between each probability and the actual 0 or 1 outcome. Lower is better. Preprocessing is fitted inside each fold. The candidate scores on this run were 0.21730 for regularized logistic regression, 0.22440 for class-balanced logistic regression with sigmoid calibration, and 0.22535 for the calibrated decision tree. The selected model uses its native logistic probability. When the training minority is too small for inner calibration, selection compares uncalibrated candidates and metrics flag this. Missing individual training values are imputed. Repeated non-null student IDs are rejected.

| Evaluation on the same 66 examples | Previous bundled pipeline | Revised selection | Constant training rate |
| --- | ---: | ---: | ---: |
| Accuracy at 50% | 66.7% | 66.7% | 66.7% |
| Precision | 66.7% | 66.7% | 66.7% |
| Recall | 100% | 100% | 100% |
| F1 | 0.800 | 0.800 | 0.800 |
| ROC AUC | 0.733 | 0.691 | 0.500 |
| Brier score | 0.209 | 0.210 | 0.222 |
| Correctly classified negative examples | 0 of 22 | 0 of 22 | 0 of 22 |

The revised pipeline slightly beats the constant probability baseline on squared error. It did not improve on the previous pipeline on this evaluation split. All 66 estimates were at least 50%. The confusion matrix in actual negative/positive row order and predicted negative/positive column order is [[0, 22], [0, 44]]. Of the four cases averaging 56.7%, only one was positive. The other 62 averaged 68.5%, with 69.4% observed. Four cases are too few to evaluate calibration at lower probabilities. The evaluation rows were excluded from fitting and candidate selection, but this split was inspected during development. A fresh independent cohort is needed.

For new checks, if evaluation produced only one predicted class, GradPath displays **Inconclusive** with the numerical model output, source and warning. It keeps these results separate from negative estimates and from verified placement outcomes. Archived assessments are unchanged. The explanation averages marginal prediction differences across 24 reference rows and four permutations per row. Its reference is the average model output on that sample. The training rate is the observed share of positive labels in the training partition. Those numbers can differ. A contribution is an association measured in percentage points.

### Controlled examples

These examples assume Computer Science, Python and zero active backlogs. The earlier screenshot used SGPA and omitted 10th marks. The inputs below explicitly assume cumulative CGPA and both school marks and therefore illustrate different profiles.

| CGPA | 10th / 12th | Projects | Internships | Revised demo output |
| ---: | --- | ---: | ---: | ---: |
| 4.67 | 45 / 45 | 0 | 0 | 60.92% |
| 7.00 | 70 / 70 | 2 | 1 | 68.40% |
| 9.00 | 90 / 90 | 5 | 3 | 76.67% |

For the first row the sampled reference was 67.39%. CGPA contributed about −6.27 points, projects −2.95 and internships −0.86. Other inputs added about 3.61 points combined, including a counterintuitive positive association for low 12th marks. That association is another reason to avoid treating the number as advice. Manual aptitude and communication values are ignored. A practice score and resume coverage use different denominators and never enter the placement model.

Before publishing individual predictions, collect consented, anonymized pre-placement records with outcomes defined consistently, for example a verified placement by six months after graduation for every student in a completed observation window. Use one row per student and reserve a later cohort for independent validation. Compare both classes, calibration, baseline error and subgroup performance with adequate sample sizes. Drive eligibility remains independent of predictions.

## Workflow checks

The browser suite runs an isolated Flask application and Vite on loopback ports 5057 and 5179. Temporary local storage is destroyed after normal shutdown. Screenshots contain test accounts only. Desktop Chrome and touch emulation cover 1366×768 and 390×844, with extra 320, 768, 1024 and 1280 pixel widths for the dashboard, placement form, resume, portfolio and test setup. The suite checks document overflow, browser exceptions and visible workflow outcomes. It also exercises API failures and retry.

- Account creation and login, assessment explanations, simulator compare and reset, a 60-day roadmap, task completion after login, interviews, progress and PDF download.
- Timed practice, answer grading, confirmation, a fresh attempt, invalid uploads, a generated PDF, role and job description matches, and saved corrections.
- Officer dashboard pages, assignment, notification, completion, drive creation, eligibility, application, stage history, CSV export and training, model activation.
- The browser mocks successful GitHub responses for repeatability. The Python service was separately smoke-tested against the public octocat profile and octocat/Hello-World. The live call returned eight repositories and detected the sample project's README. Automated backend checks cover provider failures and evidence paths. The analyzer reads filenames and README keywords and never executes repository code.
- The backend suite also checks expired JWTs, roles and ownership, storage failures, concurrent submissions, expiry, model rollback, duplicate student IDs, missing inputs and verified-outcome denominators.

The Training & skill gaps page counts each assessed student once, with their latest recorded check. Each row shows the measured denominator. Legacy aptitude/communication values appear only where the latest check contains them. Confirmed practice tests use the latest confirmed attempt per student and topic. Verified rate counts distinct students marked Placed divided by distinct students marked Placed or Rejected. An offer alone remains pending. The assignment selector uses assessed students. Completion is self-reported.

### Reproduce locally

Run from the project root after following the [setup guide](platform.md). The tests use Chrome on Windows. On other platforms install Playwright Chromium or set TEST_CHANNEL. Set TEST_PYTHON if the virtual environment is elsewhere.

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe tests/model_audit.py
cd ..\frontend
npm ci
npm run build
npm run test:e2e
```

Test screenshots are under `frontend/test-results` and are ignored by Git. Live MongoDB, Redis, production hosting, physical phones, other browser engines and real placement outcomes were outside this local run.

## Changes and rollout

- The Flask workspace and admin controllers expose aggregate denominators, assignment choices, application labels, stage options and counts of inconclusive results. Services for analytics, model selection, student validation, simulation, assessments, preparation, portfolio analysis and reports handle the workflows. The student repository keeps local history without trimming and serializes local writes.
- React now has dedicated Training, ResumeAnalyzer, SkillTests and PortfolioAnalyzer pages, shared WorkspaceTools, and responsive tools.css. The workspace, authentication, placement check, dashboards, session client, navigation and student table use the revised layouts and result labels. The officer chart bundle loads on demand.
- Added the Playwright configuration, test launcher and browser scenarios, isolated Flask test server, backend regression coverage and model audit script. Development dependencies are Playwright Test and Prettier.
- No destructive migration. New model metadata, saved warnings, assessment feedback and portfolio fields are additive. Restart Flask and Vite together to use the updated APIs. Existing saved models remain active except the original bundled artifact without a feature list. New training uses the revised selection. Officers can upload the bundled CSV as Synthetic demo in Data & models to reproduce the figures, then reactivate the previous trusted version in Model versions. Uploading activates a model, so use a development instance for demonstrations.
