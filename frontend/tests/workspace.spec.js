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
    .getByLabel("Institutional email")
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
  const options = {
    path: info.outputPath(name + ".png"),
    animations: "disabled",
  };
  try {
    await page.screenshot({ ...options, fullPage: true });
  } catch (error) {
    if (!String(error).includes("Unable to capture screenshot")) throw error;
    // Low-memory Windows hosts can reject a full-page capture.
    try {
      await page.screenshot(options);
    } catch (fallbackError) {
      if (!String(fallbackError).includes("Unable to capture screenshot"))
        throw fallbackError;
      console.warn(
        `Screenshot unavailable for ${name}; layout assertions completed.`,
      );
    }
  }
}
async function checkHeader(page, info, admin = false) {
  const role = admin ? "admin" : "student";
  const header = page.locator(".topbar");
  const bell = button(header, "Notifications");
  const profile = button(header, "View profile");
  const dialog = header.getByRole("dialog");
  await expect(page.locator(".sidebar")).not.toContainText("Notifications");
  await bell.click();
  await expect(dialog).toHaveAccessibleName("Notifications");
  await expect(dialog).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(dialog).toHaveCSS("border-radius", "18px");
  await expect(dialog).toHaveCSS("overflow", "hidden");
  if (!admin) await expect(dialog).toContainText("You're all caught up");
  await profile.click();
  await expect(dialog).toHaveAccessibleName("My profile");
  await expect(dialog).toContainText(admin ? "Administrator" : "Student");
  await expect(dialog).toContainText("@example.test");
  await expect(dialog.locator("code")).not.toBeEmpty();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await capture(page, info, role + "-profile");
  await button(dialog, "Copy account ID").click();
  await expect(dialog.getByRole("status")).toHaveText(/Copied|Select the ID/);
  await page.keyboard.press("Escape");
  await expect(profile).toBeFocused();
  await expect(dialog).toHaveCount(0);
  await profile.click();
  await header.locator(".crumb").click();
  await expect(dialog).toHaveCount(0);
}

test("login and signup retain the branded layout", async ({ page }, info) => {
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    const layout = page.locator(".auth-page--split");
    const art = layout.locator(".auth-art");
    const form = layout.locator(".auth-side");
    await expect(layout).toHaveCSS("display", "grid");
    await expect(art).toBeVisible();
    const [artBox, formBox] = await Promise.all([
      art.boundingBox(),
      form.boundingBox(),
    ]);
    if (width > 800) {
      expect(formBox.x).toBeGreaterThan(artBox.x + artBox.width - 2);
    } else {
      expect(formBox.y).toBeGreaterThan(artBox.y + artBox.height - 2);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await button(page, "Create an account").click();
    await expect(art).toBeVisible();
    await expect(button(page, "Create account")).toBeVisible();
    await expect(page.getByLabel("Full name")).toBeVisible();
    if (width === 390 || width === 1366)
      await capture(page, info, "signup-" + width);
    await button(page, "Sign in").click();
  }
});

test("responsive screens", async ({ page }, info) => {
  await expect(button(page, "Sign in as Student")).toBeVisible();
  await expect(button(page, "Student")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Placement Officer").click();
  await expect(button(page, "Sign in as Placement Officer")).toBeVisible();
  await expect(button(page, "Placement Officer")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Student").click();
  await capture(page, info, "login");
  await account(page, info, "layout");
  await capture(page, info, "dashboard");
  await checkHeader(page, info);
  for (const name of [
    "Resume analyzer",
    "Skill tests",
    "Learning library",
    "Placement check",
    "Career roadmap",
    "Mock interviews",
    "Progress",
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
  await page.getByRole("radio", { name: "Quantitative", exact: true }).check();
  await button(page, "Medium").click();
  await page.getByRole("combobox", { name: "Questions" }).selectOption("1");
  await button(page, "Start test").click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(
    page.getByRole("meter", { name: "Questions answered" }),
  ).toHaveAttribute("aria-valuenow", "0");
  await capture(page, info, "test-active");
  const question = await page.locator(".test-question").innerText();
  const answer = question.includes("3/5") ? "40" : "25%";
  await page.getByRole("radio", { name: answer, exact: true }).check();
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
  await page.getByRole("combobox", { name: "Questions" }).selectOption("2");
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
  await go(page, "Learning library");
  await expect(
    page.getByRole("heading", { name: "Learning materials" }),
  ).toBeVisible();
  await expect(button(page, "Portfolio analyzer")).toHaveCount(0);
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
test("office and student", async ({ page, browser, request }, info) => {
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
  await expect(page.getByText("Practice feedback · Text cues")).toBeVisible();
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
    await office.getByLabel("Institutional email").fill("officer@example.test");
    await office.getByLabel("Password").fill("temporary-only-123");
    await button(office, "Placement Officer").click();
    await button(office, "Sign in as Placement Officer").click();
  } else await account(office, info, "officer", true);
  await expect(
    office.getByText("Regularized Logistic Regression", { exact: true }),
  ).toBeVisible();
  await capture(office, info, "overview");
  await checkHeader(office, info, true);
  for (const name of [
    "Students",
    "Question bank",
    "Learning resources",
    "Model versions",
    "Data & models",
    "Training & skill gaps",
    "Readiness reports",
  ]) {
    await go(office, name);
    await expect(office.locator(".page-content .panel").first()).toBeVisible();
    await capture(office, info, name.replaceAll(" ", "-"));
  }
  await go(office, "Readiness reports");
  await office.getByLabel("Report type").selectOption("Placement checks");
  await expect(
    office.getByText(/not verified placement outcomes/),
  ).toBeVisible();
  await go(office, "Question bank");
  await button(office, "Add question").click();
  const topic = "Data structures " + info.project.name;
  await office.getByLabel("Topic", { exact: true }).fill(topic);
  await office.getByLabel("Question group").selectOption("Technical");
  await office.getByLabel("Question difficulty").selectOption("Hard");
  await office
    .getByLabel("Question", { exact: true })
    .fill("Which structure is FIFO?");
  for (const [i, value] of ["Queue", "Stack", "Heap", "Tree"].entries())
    await office.getByLabel("Option " + (i + 1), { exact: true }).fill(value);
  await office
    .getByLabel("Explanation")
    .fill("A queue removes the oldest item first.");
  await button(office, "Save question").click();
  await expect(office.getByText("Question saved.")).toBeVisible();
  await office.getByText("Import questions from CSV").click();
  const questionCsv = [
    "category,group,difficulty,question,option1,option2,option3,option4,answer,explanation",
    "SQL,Technical,Hard,Which statement creates a table?,CREATE TABLE,SELECT,DROP,UPDATE,1,CREATE TABLE creates a table.",
  ].join("\n");
  await office.locator('input[type="file"]').setInputFiles({
    name: "questions.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(questionCsv),
  });
  await button(office, "Import CSV").click();
  await expect(office.getByText("1 question imported.")).toBeVisible();
  await go(office, "Learning resources");
  await button(office, "Add resource").click();
  const lessonTitle = "Full stack API lesson " + info.project.name;
  await office.getByLabel("Resource title").fill(lessonTitle);
  await office
    .getByLabel("Topic", { exact: true })
    .fill("Full stack development");
  await office.getByLabel("Roadmap role").selectOption("Full stack developer");
  await office.getByLabel("Publication status").selectOption("published");
  await office
    .getByLabel("Description")
    .fill("Build an API and connect a browser form.");
  await office.getByLabel("Learning outcomes").fill("Build a working API");
  const lesson = await request.get("http://127.0.0.1:5057/sample.pdf");
  await office.locator("input[type=file]").setInputFiles({
    name: "lesson.pdf",
    mimeType: "application/pdf",
    buffer: await lesson.body(),
  });
  await button(office, "Save resource").click();
  await expect(office.getByText("Learning resource saved.")).toBeVisible();
  await go(page, "Learning library");
  const card = page.locator(".library-card").filter({ hasText: lessonTitle });
  await expect(card).toBeVisible();
  const download = page.waitForEvent("download");
  await button(card, "PDF").click();
  expect((await download).suggestedFilename()).toBe("learning-material.pdf");
  await button(card, "Mark complete").click();
  await expect(page.getByText("Learning progress saved.")).toBeVisible();
  await go(page, "Skill tests");
  await page.getByRole("radio", { name: topic, exact: true }).check();
  await button(page, "Start test").click();
  await expect(page.getByText(/Which structure is FIFO/)).toBeVisible();
  await go(office, "Training & skill gaps");
  await expect(
    office.getByText("Areas for practice", { exact: true }),
  ).toBeVisible();
  await expect(office.locator("pre")).toHaveCount(0);
  await office.locator("select[name=user_id]").selectOption({ index: 1 });
  await office.locator("textarea[name=title]").fill("Practice one SQL join");
  await button(office, "Assign training").click();
  await expect(office.getByText(/Training assigned to/)).toBeVisible();
  await button(page, "Notifications").click();
  await expect(page.locator(".inbox-badge")).toHaveText("1");
  await expect(page.getByRole("dialog")).toContainText("Practice one SQL join");
  await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
  await capture(page, info, "student-inbox");
  await button(page, "Mark training complete").click();
  await expect(page.getByText("Completed · self-reported")).toBeVisible();
  await button(page, "Unread (1)").click();
  await button(page, "Mark read").click();
  await expect(page.getByText("No unread notifications")).toBeVisible();
  await expect(page.locator(".inbox-badge")).toHaveCount(0);
  await button(page, "Training").click();
  await expect(page.getByText("Completed · self-reported")).toBeVisible();
  await button(page, "Close notifications").click();
  await button(office, "Notifications").click();
  const adminPanel = office.getByRole("dialog");
  await expect(adminPanel).toContainText("reported completing");
  await expect(adminPanel).toBeInViewport({ ratio: 1 });
  await capture(office, info, "office-inbox");
  await button(adminPanel, "Mark read").first().click();
  await expect(
    adminPanel.locator(".inbox-item").first().getByText("Mark read"),
  ).toHaveCount(0);
  await button(adminPanel, "Training & skill gaps").first().click();
  await expect(adminPanel).toHaveCount(0);
  await expect(office.locator(".assignment").first()).toContainText(
    "Completed · self-reported",
  );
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
  await button(page, "Notifications").click();
  await expect(page.getByRole("dialog")).toContainText("Example · Placed");
  await capture(page, info, "application-updates");
  await button(page.getByRole("dialog"), "My applications").first().click();
  await expect(page.locator(".crumb b")).toHaveText("My applications");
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
    .getByLabel("Institutional email")
    .fill("learner-" + info.project.name + "@example.test");
  await page.getByLabel("Password").fill("temporary-only-123");
  await button(page, "Sign in as Student").click();
  await expect(page.locator(".crumb b")).toHaveText("My dashboard");
  await go(page, "Career roadmap");
  await expect(page.getByText(/1\/9 tasks complete/)).toBeVisible();
});
test("polished simulator and shared styles", async ({ page }, info) => {
  await account(page, info, "simulator-polish");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await skip.focus();
  await expect(skip).toBeInViewport();
  await skip.press("Enter");
  await expect(page.locator("#workspace-content")).toBeFocused();

  await page.route(/\/api\/students\?limit=1$/, (route) =>
    route.fulfill({ status: 503, json: { error: "Checks unavailable" } }),
  );
  await go(page, "Career simulator");
  await expect(page.getByRole("alert")).toContainText("Checks unavailable");
  await page.unroute(/\/api\/students\?limit=1$/);
  await button(page, "Retry").click();
  await expect(
    page.getByText("Complete a placement check to start."),
  ).toBeVisible();

  await go(page, "Placement check");
  for (const [i, value] of ["7.4", "76", "72", "2", "1", "0"].entries())
    await page.locator(".check-form input").nth(i).fill(value);
  await page
    .locator(".check-form select")
    .first()
    .selectOption("Computer Science");
  await page.locator(".check-form select").last().selectOption("Python");
  await button(page, "Get estimate").click();
  await expect(
    page.locator(".estimate-panel .prediction-notice"),
  ).toContainText("not been validated on real placement records");
  await go(page, "Career simulator");
  await expect(page.getByLabel("Projects")).toHaveValue("2");
  await expect(page.locator(".prediction-notice")).toContainText(
    "Synthetic demo",
  );
  await page.getByLabel("Projects").fill("4");
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/simulations") && r.request().method() === "POST",
  );
  await button(page, "Compare scenario").click();
  const scenario = await (await response).json();
  expect(scenario.demo_model).toBe(true);
  expect(scenario.model_version).toBeTruthy();
  expect(scenario.changed.projects).toEqual({ before: 2, after: 4 });
  await expect(page.getByText(/percentage points/)).toBeVisible();
  await expect(
    page.locator(".workspace-result .prediction-notice"),
  ).toContainText("not been validated on real placement records");
  await capture(page, info, "polished-simulator");
  await button(page, "Reset").click();
  await expect(page.getByLabel("Projects")).toHaveValue("2");
  await expect(page.locator(".workspace-result")).toHaveCount(0);
  await go(page, "My dashboard");
  await expect(page.locator(".student-history .score-row")).toHaveCount(1);
  await expect(page.locator(".student-stats .prediction-notice")).toContainText(
    "Synthetic demo",
  );
  await go(page, "Resume analyzer");
  await expect(page.locator(".drop-area")).toBeVisible();
  await capture(page, info, "polished-resume");
  await go(page, "Skill tests");
  await expect(page.locator(".topic-grid label").first()).toBeVisible();
  await capture(page, info, "polished-skill-tests");
});

test("readiness tools and verification retries", async ({ page }, info) => {
  const verifyRoute = "**/api/certificates/verify";
  let fail = false;
  let hold = false;
  let pendingRoute;
  await page.route(verifyRoute, (route) => {
    if (hold) {
      pendingRoute = route;
      return;
    }
    return fail
      ? route.fulfill({
          status: 503,
          json: { error: "Verification unavailable" },
        })
      : route.fulfill({
          json: {
            match: true,
            topic: "Python",
            issued_at: "2026-01-01T00:00:00Z",
            notice: "Unproctored assessment record",
          },
        });
  });
  await button(page, "Verify a certificate record").click();
  await page.getByLabel("Record code").fill("a".repeat(32));
  await page.getByLabel("Claimed holder name").fill("Demo Student");
  await button(page, "Verify record").click();
  await expect(page.getByText(/Match · Python/)).toBeVisible();
  await page.getByLabel("Claimed holder name").fill("Other Student");
  await expect(page.getByText(/Match · Python/)).toHaveCount(0);
  await button(page, "Verify record").click();
  await expect(page.getByText(/Match · Python/)).toBeVisible();
  hold = true;
  await button(page, "Verify record").click();
  await expect.poll(() => Boolean(pendingRoute)).toBe(true);
  await expect(page.getByText(/Match · Python/)).toHaveCount(0);
  await pendingRoute.fulfill({
    status: 503,
    json: { error: "Verification unavailable" },
  });
  hold = false;
  await expect(page.getByRole("alert")).toContainText(
    "Verification unavailable",
  );
  fail = true;
  await button(page, "Verify record").click();
  await expect(page.getByRole("alert")).toContainText(
    "Verification unavailable",
  );
  await expect(page.getByText(/Match · Python/)).toHaveCount(0);
  await button(page, "Back to sign in").click();
  await account(page, info, "readiness");
  for (const name of [
    "Skill certificates",
    "Coding practice",
    "Daily challenge",
    "Career portfolio",
    "Job recommendations",
    "Interview schedule",
    "Email preferences",
  ]) {
    await go(page, name);
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await capture(page, info, "new-" + name.replaceAll(" ", "-"));
  }
  await go(page, "Skill certificates");
  await button(page, "Start certificate assessment").click();
  await expect(page.locator(".test-question")).toHaveCount(10);
  await button(page, "Leave assessment").click();
  await page.getByLabel("Record code").fill("b".repeat(32));
  await page.getByLabel("Claimed holder name").fill("Demo Student");
  fail = false;
  await button(page, "Verify record").click();
  await expect(page.getByText(/Match · Python/)).toBeVisible();
  await page.getByLabel("Record code").fill("c".repeat(32));
  await expect(page.getByText(/Match · Python/)).toHaveCount(0);
  await button(page, "Verify record").click();
  await expect(page.getByText(/Match · Python/)).toBeVisible();
  hold = true;
  pendingRoute = null;
  await button(page, "Verify record").click();
  await expect.poll(() => Boolean(pendingRoute)).toBe(true);
  await expect(page.getByText(/Match · Python/)).toHaveCount(0);
  await pendingRoute.fulfill({
    status: 503,
    json: { error: "Verification unavailable" },
  });
  hold = false;
  await expect(page.getByRole("alert")).toContainText(
    "Verification unavailable",
  );
  await expect(page.getByText(/Match · Python/)).toHaveCount(0);
  await go(page, "Mock interviews");
  await button(page, "Start interview").click();
  await page
    .locator("textarea")
    .fill("http server response http server response");
  await button(page, "Submit answer").click();
  await expect(
    page.getByText("Method · Lexical practice cues v2"),
  ).toBeVisible();
  await expect(
    page.getByText("Topic coverage withheld for this answer."),
  ).toBeVisible();
  await expect(page.getByText("Review flags")).toBeVisible();
});

test("practice, schedule and preferences persist", async ({ page }, info) => {
  await account(page, info, "readiness-flow");
  await go(page, "Coding practice");
  await page.locator(".test-question input").first().check();
  await button(page, "Check answer").click();
  await expect(page.getByRole("status")).toContainText(
    /Correct|Review this answer/,
  );
  await go(page, "Daily challenge");
  await page.locator(".test-question input").first().check();
  await button(page, "Submit challenge").click();
  await expect(page.locator(".workspace-result")).toBeVisible();
  await go(page, "Interview schedule");
  const future = new Date(Date.now() + 3 * 86400000);
  const local = new Date(future.getTime() - future.getTimezoneOffset() * 60000);
  await page
    .getByLabel("Local date and time")
    .fill(local.toISOString().slice(0, 16));
  await button(page, "Save schedule").click();
  await expect(button(page, "Cancel session")).toBeVisible();
  await button(page, "Cancel session").click();
  await expect(page.getByText(/cancelled/)).toBeVisible();
  await go(page, "Email preferences");
  await page.getByRole("checkbox", { name: /Opt in to email updates/ }).check();
  await expect(
    page.getByRole("checkbox", { name: /Opt in to email updates/ }),
  ).toBeChecked();
  await go(page, "Career portfolio");
  await expect(
    page.getByRole("heading", { name: "Assessment records" }),
  ).toBeVisible();
});

test("staff access respects sharing and revocation", async ({
  page,
  request,
}, info) => {
  const base = "http://127.0.0.1:5057/api";
  const officer = {
    email: "officer@example.test",
    password: "temporary-only-123",
  };
  let login = await request.post(base + "/auth/login", { data: officer });
  if (!login.ok())
    login = await request.post(base + "/auth/signup", {
      data: {
        ...officer,
        name: "Officer",
        admin_code: "browser-test-".repeat(4),
      },
    });
  expect(login.ok()).toBeTruthy();
  const admin = { Authorization: "Bearer " + (await login.json()).token };
  await account(page, info, "staff");
  const staffToken = await page.evaluate(() =>
    localStorage.getItem("placement_token"),
  );
  const me = await request.get(base + "/auth/me", {
    headers: { Authorization: "Bearer " + staffToken },
  });
  const staffId = (await me.json()).user.id;
  const member = await request.post(base + "/auth/signup", {
    data: {
      name: "Shared Student",
      email: "shared-" + info.project.name + "@example.test",
      password: "temporary-only-123",
    },
  });
  expect(member.ok()).toBeTruthy();
  const memberData = await member.json();
  const cohort = "Test " + info.project.name;
  const grant = (user_id, role, active) =>
    request.post(base + "/admin/staff-grants", {
      headers: admin,
      data: { user_id, role, cohort, active },
    });
  expect((await grant(staffId, "recruiter", true)).ok()).toBeTruthy();
  expect((await grant(staffId, "faculty", true)).ok()).toBeTruthy();
  expect((await grant(memberData.user.id, "member", true)).ok()).toBeTruthy();
  await request.post(base + "/career-sharing", {
    headers: { Authorization: "Bearer " + memberData.token },
    data: { enabled: true },
  });
  await page.reload();
  await expect(page.locator(".crumb b")).toHaveText("My dashboard");
  await go(page, "Recruiter dashboard");
  await expect(page.getByText("Shared Student")).toBeVisible();
  await go(page, "Faculty dashboard");
  await expect(page.getByText("No topic aggregates available.")).toBeVisible();
  await expect(page.getByText("Shared Student")).toHaveCount(0);
  expect((await grant(staffId, "recruiter", false)).ok()).toBeTruthy();
  const remaining = await request.get(base + "/staff/dashboard", {
    headers: { Authorization: "Bearer " + staffToken },
  });
  expect(remaining.ok()).toBeTruthy();
  const views = (await remaining.json()).views;
  expect(views.every((v) => v.role === "faculty" && !v.shared_portfolios)).toBeTruthy();
  expect((await grant(staffId, "faculty", false)).ok()).toBeTruthy();
  expect((await request.get(base + "/staff/dashboard", {
    headers: { Authorization: "Bearer " + staffToken },
  })).status()).toBe(403);
});

test("other viewport sizes and request failures", async ({ page }, info) => {
  await account(page, info, "responsive");
  for (const width of info.project.name === "phone"
    ? [320, 768]
    : [1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ["Notifications", "View profile"]) {
      await button(page, name).click();
      const panel = page.getByRole("dialog");
      await expect(panel).toBeInViewport({ ratio: 1 });
      await expect(panel).toBeVisible();
      expect(
        await panel.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await page.keyboard.press("Escape");
    }
    for (const name of [
      "My dashboard",
      "Resume analyzer",
      "Learning library",
      "Skill tests",
      "Placement check",
    ]) {
      await go(page, name);
      await capture(page, info, width + "-" + name.replaceAll(" ", "-"));
    }
  }
  await page.route("**/api/notifications", (route) =>
    route.fulfill({ status: 503, json: { error: "Inbox unavailable" } }),
  );
  await button(page, "Notifications").click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("alert")).toContainText("Inbox unavailable");
  await page.unroute("**/api/notifications");
  await button(panel, "Retry").click();
  await expect(panel).toContainText("You're all caught up");
  await button(page, "Close notifications").click();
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
