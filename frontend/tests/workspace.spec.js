import { test, expect } from "@playwright/test";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on("pageerror", (err) => errors.get(page).push(err.message));
  await page.route("https://fonts.**", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".auth-page")).toBeVisible();
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

async function account(page, info, id, admin = false) {
  await button(page, "Create an account").click();
  await page.getByLabel("Full name").fill("Demo " + id);
  await page
    .getByLabel("Email address")
    .fill((admin ? id : id + "-" + info.project.name) + "@example.test");
  await page.getByLabel("Password").fill("temporary-only-123");
  if (admin) {
    await page.getByText("Administrator account setup").click();
    await page.getByLabel("Private setup code").fill("browser-test-".repeat(4));
  }
  await button(page, "Create account").click();
  await expect(page.locator(".crumb b")).toHaveText(
    admin ? "Overview" : "My dashboard",
    { timeout: 12000 },
  );
}

async function go(page, name) {
  if (await page.locator(".mobile-menu").isVisible())
    await page.locator(".mobile-menu").click();
  await button(page, name).first().click();
  await expect(page.locator(".crumb b")).toHaveText(name);
}

async function capture(page, info, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(180);
  const overflow = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
  ]);
  expect
    .soft(overflow[0], name + " horizontal overflow")
    .toBeLessThanOrEqual(overflow[1]);
  await expect.soft(page.locator("body")).not.toContainText("NaN");
  await page.screenshot({
    path: info.outputPath(name + ".png"),
    fullPage: true,
    animations: "disabled",
  });
}
test("responsive screens", async ({ page }, info) => {
  await capture(page, info, "login");
  await account(page, info, "layout");
  await capture(page, info, "dashboard");
  for (const name of [
    "Resume analyzer",
    "Skill tests",
    "Portfolio analyzer",
    "Placement check",
    "Career roadmap",
    "Mock interviews",
    "Progress",
    "Notifications",
    "Career simulator",
    "My applications",
    "Placement drives",
  ]) {
    await go(page, name);
    await capture(page, info, name.replaceAll(" ", "-"));
  }
});
test("practice and reports", async ({ page, request }, info) => {
  await account(page, info, "practice");
  await go(page, "Skill tests");
  await button(page, "Medium").click();
  await expect(
    page.getByRole("combobox", { name: "Questions" }).locator("option"),
  ).toHaveCount(1);
  await button(page, "Start test").click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(
    page.getByRole("meter", { name: "Questions answered" }),
  ).toHaveAttribute("aria-valuenow", "0");
  await capture(page, info, "test-active");
  await page.getByRole("radio", { name: "40", exact: true }).check();
  await expect(
    page.getByRole("meter", { name: "Questions answered" }),
  ).toHaveAttribute("aria-valuenow", "100");
  await button(page, "Submit test").click();
  await expect(page.getByText("1 of 1 correct")).toBeVisible();
  await button(page, "Add score to profile").click();
  await expect(page.getByText("Score added to profile history")).toBeVisible();
  await capture(page, info, "test-review");
  await button(page, "New test").click();
  await button(page, "Easy").click();
  await button(page, "Start test").click();
  await expect(page.locator(".answer input:checked")).toHaveCount(0);
  await expect(page.locator(".test-question")).toHaveCount(2);
  await go(page, "Resume analyzer");
  const pdf = await request.get("http://127.0.0.1:5057/sample.pdf");
  const file = {
    name: "example.pdf",
    mimeType: "application/pdf",
    buffer: await pdf.body(),
  };
  const upload = async () => {
    await page.locator("input[type=file]").setInputFiles(file);
    await page.getByRole("checkbox").check();
    await button(page, "Analyze resume").click();
  };
  await page
    .locator("input[type=file]")
    .setInputFiles({ ...file, name: "example.txt" });
  await expect(page.getByRole("alert")).toBeVisible();
  await page.locator("select").selectOption({ label: "Backend developer" });
  await upload();
  await expect(
    page.getByText("2 of 6 catalog skills", { exact: false }),
  ).toBeVisible();
  await capture(page, info, "resume-report");
  await page.getByText("Review extracted profile").click();
  await page.locator("textarea[name=skills]").fill("SQL\nPython\nTesting");
  await button(page, "Save corrections").click();
  await expect(
    page.getByText("3 of 6 catalog skills", { exact: false }),
  ).toBeVisible();
  await button(page, "New analysis").click();
  await button(page, "Job description").click();
  await page
    .locator("textarea")
    .fill("Build an inventory system with Python and SQL.");
  await upload();
  await expect(
    page.getByText("2 of 2 catalog skills", { exact: false }),
  ).toBeVisible();
  await go(page, "Portfolio analyzer");
  await page.locator("input[type=url]").fill("https://example.org/invalid");
  await button(page, "Review portfolio").click();
  await expect(page.getByRole("alert")).toContainText("github.com");
  await page.route("**/api/portfolio/analyze", (route) =>
    route.fulfill({
      status: 201,
      json: {
        url: "https://github.com/example/demo",
        language: "Python",
        checks: [
          {
            title: "README",
            tip: "Check setup instructions.",
            paths: [
              {
                name: "README.md",
                url: "https://github.com/example/demo/blob/main/README.md",
              },
            ],
          },
        ],
      },
    }),
  );
  await page.locator("input[type=url]").fill("https://github.com/example/demo");
  await button(page, "Review portfolio").click();
  await expect(page.getByText("Check setup instructions.")).toBeVisible();
  await capture(page, info, "portfolio-report");
  await go(page, "Progress");
  await page
    .locator(".activity-filters")
    .getByRole("button", { name: /Skill tests/ })
    .click();
  await page.locator(".score-row summary").first().click();
  await expect(page.getByText("All answers correct.")).toBeVisible();
  await expect(
    page.getByText("Added to profile", { exact: true }),
  ).toBeVisible();
});
test("student progress bars and roadmap", async ({ page }, info) => {
  await account(page, info, "progress");
  await button(page, "View progress").click();
  await expect(
    page.getByText("No completed placement checks yet"),
  ).toBeVisible();
  await button(page, "Create roadmap").click();
  await page.locator("select[name=duration]").selectOption("60");
  await button(page, "Generate roadmap").click();
  await page.getByRole("button", { name: /Week 2 · Practice CSS/ }).click();
  await expect(page.locator('[id^="task-"]').nth(1)).toBeFocused();
  await page
    .getByLabel("Evidence link")
    .nth(1)
    .fill("https://example.test/work");
  await button(page, "Mark complete").nth(1).click();
  await expect(page.getByText(/1\/9 tasks complete/)).toBeVisible();
  await go(page, "Progress");
  const roadmap = page.getByRole("meter", { name: "Roadmap completion" });
  await expect(roadmap).toHaveAttribute("aria-valuenow", "11");
  await page.getByRole("button", { name: /Week 2 · Practice CSS/ }).click();
  await button(page, "Reopen task").click();
  await expect(roadmap).toHaveAttribute("aria-valuenow", "0");
  await button(page, "Mark complete").click();
  await expect(roadmap).toHaveAttribute("aria-valuenow", "11");
  await go(page, "My dashboard");
  await expect(
    page.getByRole("meter", { name: "Latest roadmap completion" }),
  ).toHaveAttribute("aria-valuenow", "11");
  await go(page, "Career roadmap");
  await expect(page.getByLabel("Evidence link").nth(1)).toHaveValue(
    "https://example.test/work",
  );
  await page.locator("select[name=role]").selectOption("Data analyst");
  await button(page, "Generate roadmap").click();
  await expect(page.getByText(/0\/5 tasks complete/)).toBeVisible();
  await go(page, "Progress");
  await page.getByLabel("Choose a roadmap").selectOption({ index: 1 });
  await expect(roadmap).toHaveAttribute("aria-valuenow", "11");
  await button(page, "Start a placement check").click();
  for (const [i, value] of ["7.4", "76", "72", "2", "1", "0"].entries())
    await page.locator(".check-form input").nth(i).fill(value);
  await page
    .locator(".check-form select")
    .first()
    .selectOption("Computer Science");
  await page.locator(".check-form select").last().selectOption("Python");
  await button(page, "Get estimate").click();
  await page.getByRole("button", { name: /Training placement rate/ }).click();
  await expect(page.getByText(/The marker shows/)).toBeVisible();
  await capture(page, info, "estimate-comparison");
  await page.locator(".check-form input").first().fill("8.3");
  await button(page, "Get estimate").click();
  await expect(
    page.getByRole("meter", { name: "Placement estimate" }),
  ).toBeVisible();
  await go(page, "My dashboard");
  await expect(page.locator(".score-row")).toHaveCount(2);
  await capture(page, info, "dashboard-with-bars");
  await button(page, "View progress").click();
  await page.getByLabel("Choose a roadmap").selectOption({ index: 1 });
  await page.route("**/api/career-plans/*/tasks/*", (route) =>
    route.fulfill({ status: 409, json: { error: "Could not save task." } }),
  );
  await button(page, "Mark complete").click();
  await expect(page.getByText("Could not save task.")).toBeVisible();
  await expect(roadmap).toHaveAttribute("aria-valuenow", "11");
  await page.unroute("**/api/career-plans/*/tasks/*");
  for (const percent of [22, 33, 44]) {
    await button(page, "Mark complete").click();
    await expect(roadmap).toHaveAttribute("aria-valuenow", String(percent));
  }
  const bar = page.locator(".score-row summary").first();
  await bar.focus();
  await bar.press("Enter");
  await expect(page.getByText(/percentage points since/)).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.activeElement?.blur();
  });
  await capture(page, info, "progress-expanded");
  await bar.click();
  await expect(page.getByText(/percentage points since/)).not.toBeVisible();
  const filters = page.getByRole("group", { name: "Activity history" });
  await filters.getByRole("button", { name: /Skill tests/ }).click();
  await expect(page.getByText("No completed skill tests yet")).toBeVisible();
  await filters.getByRole("button", { name: /Interviews/ }).click();
  await expect(page.getByText("No completed interviews yet")).toBeVisible();
  await page.setViewportSize({
    width: info.project.name === "phone" ? 320 : 1024,
    height: 820,
  });
  await capture(page, info, "progress-narrow");
  await page.route("**/api/progress", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.assessments[1].model_version = "older-model";
    await route.fulfill({ response, json: data });
  });
  await go(page, "My dashboard");
  await button(page, "View progress").click();
  await bar.click();
  await expect(page.getByText(/change is hidden/)).toBeVisible();
  await expect(page.getByText(/percentage points since/)).toHaveCount(0);
});
test("office and student", async ({ page, browser }, info) => {
  await account(page, info, "learner");
  await go(page, "Placement check");
  const profile = ["7.4", "76", "72", "2", "1", "0"];
  for (let i = 0; i < 6; i++)
    await page.locator(".check-form input").nth(i).fill(profile[i]);
  await page
    .locator(".check-form select")
    .first()
    .selectOption("Computer Science");
  await page.locator(".check-form select").last().selectOption("Python");
  await button(page, "Get estimate").click();
  await expect(page.getByText("Inconclusive", { exact: true })).toBeVisible({
    timeout: 25000,
  });
  await page.getByText("Explain my result").click();
  await expect(page.getByText(/The model averaged/)).toBeVisible();
  await capture(page, info, "estimate");
  await go(page, "Career simulator");
  await page.getByLabel("Projects").fill("4");
  await button(page, "Compare scenario").click();
  await expect(page.getByText(/percentage points/)).toBeVisible();
  await button(page, "Reset").click();
  await expect(page.getByLabel("Projects")).toHaveValue("2");
  await go(page, "Career roadmap");
  await page.locator("select[name=duration]").selectOption("60");
  await button(page, "Generate roadmap").click();
  await button(page, "Mark complete").first().click();
  await expect(page.getByText(/1\/9 tasks complete/)).toBeVisible();
  await go(page, "Mock interviews");
  await button(page, "Start interview").click();
  await page
    .locator("textarea")
    .fill(
      "My testing example asserts a response to a request on an HTTP server.",
    );
  await button(page, "Submit answer").click();
  await expect(page.getByText(/Reference topics/)).toBeVisible();
  await go(page, "Progress");
  await page
    .locator(".activity-filters")
    .getByRole("button", { name: /Interviews/ })
    .click();
  await page.locator(".score-row summary").first().click();
  await expect(
    page.getByRole("meter", { name: "Interview keyword coverage" }),
  ).toBeVisible();
  await expect(page.locator(".score-details")).toBeVisible();
  const pdf = page.waitForEvent("download");
  await button(page, "Download readiness report").click();
  expect((await pdf).suggestedFilename()).toContain(".pdf");
  const office = await browser.newPage({
    ...info.project.use,
    baseURL: "http://127.0.0.1:5179",
  });
  office.on("pageerror", (err) => errors.get(page).push(err.message));
  await office.route("https://fonts.**", (route) => route.abort());
  await office.goto("/");
  const login = await office.request.post(
    "http://127.0.0.1:5057/api/auth/login",
    { data: { email: "officer@example.test", password: "temporary-only-123" } },
  );
  if (login.ok()) {
    await office.getByLabel("Email address").fill("officer@example.test");
    await office.getByLabel("Password").fill("temporary-only-123");
    await button(office, "Sign in").click();
  } else await account(office, info, "officer", true);
  await expect(
    office.getByText("Regularized Logistic Regression", { exact: true }),
  ).toBeVisible();
  await capture(office, info, "overview");
  for (const name of [
    "Students",
    "Question bank",
    "Learning resources",
    "Model versions",
    "Data & models",
    "Training & skill gaps",
  ]) {
    await go(office, name);
    await expect(office.locator(".page-content .panel").first()).toBeVisible();
    await capture(office, info, name.replaceAll(" ", "-"));
  }
  await expect(
    office.getByText("Areas for practice", { exact: true }),
  ).toBeVisible();
  await expect(office.locator("pre")).toHaveCount(0);
  await office.locator("select[name=user_id]").selectOption({ index: 1 });
  await office.locator("textarea[name=title]").fill("Practice one SQL join");
  await button(office, "Assign training").click();
  await expect(office.getByText(/Training assigned to/)).toBeVisible();
  await go(page, "Notifications");
  await button(page, "Mark training complete").click();
  await expect(page.getByText("Completed · self-reported")).toBeVisible();
  await button(page, "Mark read").click();
  await go(office, "Companies & drives");
  for (const [name, value] of Object.entries({
    title: "Practice " + info.project.name,
    company: "Example",
    deadline: "2099-01-01",
    min_cgpa: "7",
    max_backlogs: "1",
  }))
    await office
      .locator("input[name=" + name + "]")
      .first()
      .fill(value);
  await button(office, "Create drive").click();
  await expect(office.getByText(/Practice .* · Example/).first()).toBeVisible();
  const newcomer = await browser.newPage({
    ...info.project.use,
    baseURL: "http://127.0.0.1:5179",
  });
  newcomer.on("pageerror", (err) => errors.get(page).push(err.message));
  await newcomer.route("https://fonts.**", (route) => route.abort());
  await newcomer.goto("/");
  await account(newcomer, info, "newcomer");
  await go(newcomer, "Placement drives");
  const target = newcomer.locator(".workspace-record").filter({
    hasText: "Practice " + info.project.name + " · Example",
  });
  await button(target, "Check eligibility").click();
  await expect(target.getByText("Insufficient information")).toBeVisible();
  await expect(target).toContainText("No placement check is saved");
  await expect(target).not.toContainText("Unknown");
  await expect(button(target, "Apply")).toHaveCount(0);
  await capture(newcomer, info, "drive-needs-profile");
  await button(target, "Complete placement check").click();
  for (const [i, value] of ["7.5", "76", "72", "2", "1", "0"].entries()) {
    await newcomer.locator(".check-form input").nth(i).fill(value);
  }
  await newcomer
    .locator(".check-form select")
    .first()
    .selectOption("Computer Science");
  await newcomer.locator(".check-form select").last().selectOption("React");
  await button(newcomer, "Get estimate").click();
  await button(newcomer, "Recheck eligibility at Example").click();
  await expect(target.getByText("Eligible", { exact: true })).toBeVisible();
  await expect(target).toContainText("Minimum 7 · Yours 7.5");
  await expect(target).toContainText("Maximum 1 · Yours 0");
  await expect(target).toContainText("React · Placement check");
  await expect(button(target, "Apply")).toBeVisible();
  await capture(newcomer, info, "drive-eligible");
  await newcomer.close();
  await go(page, "Placement drives");
  await button(page, "Check eligibility").first().click();
  await button(page, "Apply").first().click();
  await expect(
    page.getByText("Application submitted", { exact: true }),
  ).toBeVisible();
  await go(page, "My applications");
  await go(page, "Placement drives");
  await button(page, "Check eligibility").first().click();
  await expect(
    page.getByText("Application submitted", { exact: true }),
  ).toBeVisible();
  await expect(button(page, "Apply")).toHaveCount(0);
  await go(office, "Applications & outcomes");
  for (const stage of [
    "Shortlisted",
    "Interviewed",
    "Offer Received",
    "Placed",
  ]) {
    await office.locator("select[name=stage]").first().selectOption(stage);
    await button(office, "Save stage").first().click();
    await expect(
      office.getByText(stage, { exact: true }).first(),
    ).toBeVisible();
  }
  await go(page, "My applications");
  await expect(page.getByText("Placed", { exact: true })).toBeVisible();
  await go(office, "Training & skill gaps");
  await expect(
    office.getByText("Completed · self-reported").first(),
  ).toBeVisible();
  await capture(office, info, "training-completed");
  await go(office, "Students");
  const csv = office.waitForEvent("download");
  await button(office, "Export CSV").click();
  expect((await csv).suggestedFilename()).toContain(".csv");
  await go(office, "Data & models");
  await office.locator("#dataset-source").selectOption("synthetic");
  await expect(office.getByText("ACCURACY · 66.7%")).toBeVisible();
  await office
    .locator("input[type=file]")
    .setInputFiles("../backend/data_seed/synthetic_student_placement_1500.csv");
  await expect(office.getByText("Model trained and activated.")).toBeVisible({
    timeout: 25000,
  });
  await expect(office.getByText("ACCURACY · 81.5%")).toBeVisible();
  await expect(office.getByText(/330 held-out records/)).toBeVisible();
  await capture(office, info, "trained-model");
  const accuracy = office
    .locator(".stat-card")
    .filter({ hasText: "Model accuracy" });
  await office.route("**/api/students", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Student list unavailable." },
    }),
  );
  await go(office, "Overview");
  await expect(office.getByText("Student list unavailable.")).toBeVisible();
  await expect(accuracy.locator("strong")).toHaveText("81.5%");
  await office.unroute("**/api/students");
  await office.reload();
  await expect(accuracy.locator("strong")).toHaveText("81.5%");
  await capture(office, info, "updated-overview");
  await go(office, "Model versions");
  await office
    .locator("article")
    .filter({ hasText: "sample_synthetic_student_placement.csv" })
    .first()
    .getByRole("button", { name: "Activate version" })
    .click();
  await expect(office.getByText("Model activated.")).toBeVisible();
  await go(office, "Overview");
  await expect(accuracy.locator("strong")).toHaveText("66.7%");
  await office.close();
  await button(page, "View profile").click();
  await page.locator(".profile-signout").click();
  await page
    .getByLabel("Email address")
    .fill("learner-" + info.project.name + "@example.test");
  await page.getByLabel("Password").fill("temporary-only-123");
  await button(page, "Sign in").click();
  await expect(page.locator(".crumb b")).toHaveText("My dashboard");
  await go(page, "Career roadmap");
  await expect(page.getByText(/1\/9 tasks complete/)).toBeVisible();
});
test("other viewport sizes and request failures", async ({ page }, info) => {
  await account(page, info, "responsive");
  for (const width of info.project.name === "phone"
    ? [320, 768]
    : [1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of [
      "My dashboard",
      "Resume analyzer",
      "Portfolio analyzer",
      "Skill tests",
      "Placement check",
    ]) {
      await go(page, name);
      await capture(page, info, width + "-" + name.replaceAll(" ", "-"));
    }
  }
  await page.route("**/api/resume-reports", (route) =>
    route.fulfill({ status: 503, json: { error: "Temporary outage" } }),
  );
  await go(page, "Resume analyzer");
  await expect(page.getByRole("alert")).toContainText("Temporary outage");
  await page.unroute("**/api/resume-reports");
  await button(page, "Retry").click();
  await expect(
    page.getByText("Your reports will appear here after your first analysis."),
  ).toBeVisible();
  await page.route("**/api/assessments/catalog", (route) =>
    route.fulfill({ status: 503, json: { error: "Temporary outage" } }),
  );
  await go(page, "Skill tests");
  await expect(page.getByRole("alert")).toContainText("Temporary outage");
  await page.unroute("**/api/assessments/catalog");
  await button(page, "Retry").click();
  await expect(button(page, "Start test")).toBeVisible();
});
test("mock interview resume and results", async ({ page }, info) => {
  await account(page, info, "interview");
  await capture(page, info, "dashboard");
  await button(page, "Practice a mock interview").click();
  await expect(
    page.getByRole("heading", { name: "Mock interviews" }),
  ).toBeVisible();
  await expect(button(page, "Start interview")).toBeVisible();
  await capture(page, info, "settings");
  await page.locator('select[name="kind"]').selectOption("HR");
  await page.locator('select[name="role"]').selectOption("Data analyst");
  await page.locator('select[name="difficulty"]').selectOption("Medium");
  await page.locator('select[name="count"]').selectOption("3");
  await button(page, "Start interview").click();
  await expect(
    page.getByText("Question 1 of 3", { exact: true }),
  ).toBeVisible();
  const answer = page.locator("textarea");
  await answer.fill(
    "I discussed the tradeoff with the stakeholder and measured the result.",
  );
  await button(page, "Submit answer").click();
  await expect(
    page.getByText("Question 2 of 3", { exact: true }),
  ).toBeVisible();
  await expect(answer).toHaveValue("");
  await go(page, "My dashboard");
  await go(page, "Mock interviews");
  await page
    .getByRole("button", { name: /Continue/ })
    .first()
    .click();
  await expect(
    page.getByText("Question 2 of 3", { exact: true }),
  ).toBeVisible();
  await capture(page, info, "resumed");
  await answer.fill(
    "I used feedback to improve a weekly dashboard, starting from a concrete example.",
  );
  await button(page, "Submit answer").click();
  await expect(
    page.getByText("Question 3 of 3", { exact: true }),
  ).toBeVisible();
  await page.route("**/api/interviews", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status: 503, json: { error: "History unavailable." } })
      : route.continue(),
  );
  await answer.fill(
    "My team reviewed my contribution to the dashboard and verified the final result.",
  );
  await button(page, "Submit answer").click();
  await expect(page.getByText("Question 3 of 3", { exact: true })).toHaveCount(
    0,
  );
  await capture(page, info, "finished");
  await expect(page.getByText(/Reference topics/)).toHaveCount(3);
  await page.unroute("**/api/interviews");
  await button(page, "Retry").click();
  await button(page, "New interview").click();
  await page.getByRole("button", { name: /Review · Data analyst/ }).click();
  await expect(page.getByText(/Reference topics/)).toHaveCount(3);
});
test("mock interview opens despite incomplete older history", async ({
  page,
}, info) => {
  await account(page, info, "archived");
  await page.route("**/api/interviews", (route) =>
    route.fulfill({
      json: {
        sessions: [
          {
            id: "older",
            status: "complete",
            role: "Data analyst",
            kind: "technical",
            questions: ["Old question"],
            answers: [{ text: "Old answer" }],
          },
          {
            id: "partial",
            status: "active",
            role: "Backend developer",
            kind: "HR",
            questions: [],
            answers: [],
          },
        ],
      },
    }),
  );
  await go(page, "Mock interviews");
  await expect(button(page, "Start interview")).toBeVisible();
  await expect(page.getByText(/Incomplete session/)).toBeVisible();
  await page.getByRole("button", { name: /Review · Data analyst/ }).click();
  await expect(page.getByText("Old answer")).toBeVisible();
  await expect(
    page.getByText(/Detailed feedback is unavailable/),
  ).toBeVisible();
  await button(page, "New interview").click();
  await expect(button(page, "Start interview")).toBeVisible();
});
test("mock interview starts from dashboard during history outage", async ({
  page,
}, info) => {
  await account(page, info, "outage");
  await page.route("**/api/interviews", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status: 503, json: { error: "History unavailable." } })
      : route.continue(),
  );
  await button(page, "Practice a mock interview").click();
  await expect(page.getByRole("alert")).toContainText("History unavailable");
  await page.locator('select[name="kind"]').selectOption("project");
  await button(page, "Start interview").click();
  await expect(
    page.getByText("Question 1 of 1", { exact: true }),
  ).toBeVisible();
  await page.locator("textarea").fill("short");
  await button(page, "Submit answer").click();
  await expect(page.getByRole("alert")).toContainText("10 characters");
  await expect(page.locator("textarea")).toHaveValue("short");
});
