// Records the guided live demo on the Agrayian AI Labs copy (web 3060).
//   node jury-demo/agrayian-labs/scripts/record-full-demo.mjs
// Two videos: lead finding and qualification, then social growth from the first step.
// Publishing and ad spend stay off. The script does not fill the test-recipient form
// and does not approve a second outbound email.
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const require = createRequire(join(root, "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const WEB = process.env.LABS_WEB ?? "http://localhost:3060";
const EMAIL = process.env.LABS_EMAIL ?? "admin@agrayian.demo";
const PASSWORD = process.env.LABS_PASSWORD ?? "Agrarian!Demo1";
const OUT = join(here, "..", "recording");
const SIZE = { width: 1600, height: 900 };

const SALES_STEPS = ["Load product, plan and ICP", "Find leads", "Save and score"];
const SOCIAL_STEPS = [
  "Brand analysis",
  "Fact approval",
  "Content strategy",
  "30-day calendar",
  "Next image post",
  "Approve and schedule",
  "Publishing gate",
  "Meta campaign proposal",
];

mkdirSync(OUT, { recursive: true });

const overlayScript = () => {
  const install = () => {
    if (document.getElementById("jury-overlay") || !document.body) return;
    const style = document.createElement("style");
    style.textContent = `
      #jury-cursor{position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;
        background:rgba(250,204,21,.85);box-shadow:0 0 0 3px rgba(17,24,39,.7);pointer-events:none;transition:transform .12s}
      #jury-cursor.down{transform:scale(1.8);background:rgba(250,204,21,.55)}
      #jury-overlay{position:fixed;z-index:2147483646;left:50%;bottom:18px;transform:translateX(-50%);max-width:1180px;width:max-content;
        padding:12px 20px;border-radius:12px;background:rgba(8,12,24,.92);border:1px solid rgba(148,163,184,.35);
        color:#f8fafc;font:500 17px/1.45 system-ui,Segoe UI,sans-serif;pointer-events:none;box-shadow:0 10px 30px rgba(0,0,0,.45)}
      #jury-overlay small{display:block;font:600 12px/1.4 system-ui,Segoe UI,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#facc15;margin-bottom:3px}
      #jury-overlay:empty{display:none}`;
    document.head.appendChild(style);
    const cursor = document.createElement("div");
    cursor.id = "jury-cursor";
    const overlay = document.createElement("div");
    overlay.id = "jury-overlay";
    document.body.appendChild(cursor);
    document.body.appendChild(overlay);
    window.addEventListener("mousemove", (event) => {
      cursor.style.left = `${event.clientX}px`;
      cursor.style.top = `${event.clientY}px`;
    }, true);
    window.addEventListener("mousedown", () => cursor.classList.add("down"), true);
    window.addEventListener("mouseup", () => cursor.classList.remove("down"), true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
};

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
}

function statusOf(text) {
  const known = ["Needs approval", "Completed", "Simulated", "Blocked", "Failed", "Running", "Waiting"];
  return known.find((label) => text.includes(label)) ?? "unknown";
}

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function record(name, run) {
  const videoDir = join(OUT, `${name}-raw`);
  rmSync(videoDir, { recursive: true, force: true });
  mkdirSync(videoDir, { recursive: true });
  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    recordVideo: { dir: videoDir, size: SIZE },
  });
  await context.addInitScript(overlayScript);
  const page = await context.newPage();
  const notes = [];

  async function caption(step, text) {
    const html = text ? `<small>${escapeHtml(step)}</small>${escapeHtml(text)}` : "";
    await page.evaluate((value) => {
      const node = document.getElementById("jury-overlay");
      if (node) node.innerHTML = value;
    }, html).catch(() => {});
  }

  async function hold(ms) {
    await page.waitForTimeout(ms);
  }

  async function stepButton(title) {
    return page.getByRole("list", { name: "Workflow steps" }).getByRole("button", { name: title }).first();
  }

  async function readStatus(title) {
    const text = ((await (await stepButton(title)).innerText()) || "").replace(/\s+/g, " ");
    return { text, status: statusOf(text) };
  }

  async function waitSettled(title, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    let last = { text: "", status: "unknown" };
    const done = new Set(["Completed", "Simulated", "Blocked", "Failed", "Needs approval"]);
    while (Date.now() < deadline) {
      last = await readStatus(title);
      if (done.has(last.status)) return last;
      await page.waitForTimeout(700);
    }
    throw new Error(`${title} did not finish (${last.text || "no status"})`);
  }

  async function waitFinished(title, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    const done = new Set(["Completed", "Simulated", "Blocked", "Failed", "Needs approval", "Waiting"]);
    let sawRunning = false;
    let last = { text: "", status: "unknown" };
    while (Date.now() < deadline) {
      last = await readStatus(title);
      if (last.status === "Running") sawRunning = true;
      else if (done.has(last.status) && (sawRunning || last.status !== "Waiting")) return last;
      await page.waitForTimeout(700);
    }
    if (done.has(last.status)) return last;
    throw new Error(`${title} did not finish (${last.text || "no status"})`);
  }

  async function point(locator) {
    const box = await locator.boundingBox();
    if (!box) return;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
    await hold(400);
  }

  try {
    await run({ page, caption, hold, stepButton, readStatus, waitSettled, waitFinished, point, notes });
  } catch (error) {
    notes.push(error instanceof Error ? error.message : String(error));
    await caption("Stopped", notes.at(-1) ?? "The recording stopped.");
    await hold(4000);
  }

  const video = page.video();
  await context.close();
  if (video) {
    const raw = await video.path();
    const target = join(OUT, `${name}.webm`);
    rmSync(target, { force: true });
    renameSync(raw, target);
    for (const leftover of readdirSync(videoDir)) rmSync(join(videoDir, leftover), { force: true });
    rmSync(videoDir, { recursive: true, force: true });
    console.log(`video: ${target}`);
  }
  console.log(notes.length ? `${name} notes:\n- ${notes.join("\n- ")}` : `${name} notes: none`);
}

async function signIn(page, caption, hold, point) {
  await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.getByRole("button", { name: "Sign in" }).waitFor({ timeout: 30000 });
  await caption("Sign in", "Agrayian AI Labs live demo. The workspace is the teacher copy on this laptop.");
  await hold(1800);
  const email = page.getByLabel("Email");
  await point(email);
  await email.fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  const signInButton = page.getByRole("button", { name: "Sign in" });
  await point(signInButton);
  await signInButton.click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto(`${WEB}/jury-live`, { waitUntil: "domcontentloaded", timeout: 45000 });
  const findLeads = page.getByRole("button", { name: "Find & Convert Leads" });
  await findLeads.waitFor({ timeout: 45000 });
  const enabledAt = Date.now() + 45000;
  while (Date.now() < enabledAt) {
    if (await findLeads.isEnabled()) break;
    await page.waitForTimeout(400);
  }
  if (!(await findLeads.isEnabled())) throw new Error("Find & Convert Leads stayed disabled.");
  const off = page.getByText("turned off in this deployment");
  if (await off.count()) throw new Error("The guided live page is turned off on this copy.");
}

const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice("--only=".length);

if (only !== "social") await record("lead-finding-qualifying", async ({ page, caption, hold, stepButton, waitSettled, point }) => {
  await signIn(page, caption, hold, point);
  await caption("Live demo", "Two workflows. This recording is lead finding and qualification.");
  await hold(2500);
  const start = page.getByRole("button", { name: "Find & Convert Leads" });
  await point(start);
  await start.click();
  await caption("Find leads", "Discovery runs the stored search queue through the same discovery service. Scoring is rules-v1.");
  await hold(1500);
  const found = await waitSettled("Find leads", 180000);
  await caption("Find leads", found.text);
  await hold(5000);
  const scored = await waitSettled("Save and score", 180000);
  const scoreStep = await stepButton("Save and score");
  await point(scoreStep);
  await scoreStep.click();
  await caption("Qualification", scored.text);
  await hold(3500);
  await page.mouse.wheel(0, 500);
  await hold(2500);
  await page.mouse.wheel(0, 500);
  await caption("Qualification", "Each lead has a rules-v1 score and a separate sales-qualification result. Self-reported facts do not qualify a lead on their own.");
  await hold(8000);
});

await record("social-growth-from-start", async ({ page, caption, hold, stepButton, readStatus, waitFinished, point }) => {
  await signIn(page, caption, hold, point);
  await caption("Social growth", "Starting from brand analysis. Publishing and ad spend stay off.");
  await hold(2000);
  const start = page.getByRole("button", { name: "Automate Social Media" });
  await point(start);
  await start.click();
  await page.getByRole("list", { name: "Workflow steps" }).waitFor({ timeout: 30000 });
  await hold(800);

  for (const title of SOCIAL_STEPS) {
    if (!page.url().includes("/jury-live")) {
      await page.goto(`${WEB}/jury-live`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByRole("button", { name: "Automate Social Media" }).click();
      await page.getByRole("list", { name: "Workflow steps" }).waitFor({ timeout: 30000 });
    }
    const step = await stepButton(title);
    await point(step);
    await step.click();
    let settled = await readStatus(title);
    if (settled.status === "Waiting") {
      const run = page.getByRole("button", { name: /^Run this step/ });
      await point(run);
      await run.click();
      settled = await waitFinished(title, title === "Next image post" ? 240000 : 120000);
      await step.click();
    } else if (settled.status === "Running") {
      settled = await waitFinished(title, 120000);
      await step.click();
    }
    await page.getByText("Saved record").first().scrollIntoViewIfNeeded().catch(() => {});
    await caption(title, settled.text);
    await hold(5000);
    let approvals = 0;
    while (settled.status === "Needs approval" && approvals < 8) {
      const approve = page.getByRole("button", { name: /^Approve/ }).first();
      if (!(await approve.count()) || !(await approve.isEnabled())) break;
      await point(approve);
      await approve.click();
      approvals += 1;
      settled = await waitFinished(title, 120000);
      await step.click();
      await caption(title, settled.text);
      await hold(4000);
    }
  }

  await caption("Social pages", "The same workspace, opened from Social Growth. Publishing stays off.");
  const pages = [
    ["/growth", "Command center", "Live Meta calls stay off. Counts are stored facts, accounts, and enquiries."],
    ["/growth/brand", "Brand intelligence", "Approved facts are the only facts content is allowed to use."],
    ["/growth/accounts", "Accounts", "Each Page and Instagram account is shown with its provenance. Fixture accounts are not live."],
    ["/growth/calendar", "Strategy and calendar", "The calendar plans only from an approved strategy. Nothing here is published."],
    ["/growth/studio", "Creative studio", "Rendered posts wait for a person. No post is sent to Meta."],
    ["/growth/performance", "Performance and leads", "Missing measurements stay unavailable. They are not shown as zero."],
  ];
  for (const [path, step, text] of pages) {
    await page.goto(`${WEB}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await caption(step, text);
    await hold(5500);
    await page.mouse.wheel(0, 500);
    await hold(2500);
  }
});

await browser.close();
console.log("recordings finished");
