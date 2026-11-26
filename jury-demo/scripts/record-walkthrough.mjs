// Records the jury walkthrough against the local agrayian-jury stack with Playwright.
//   node jury-demo/scripts/record-walkthrough.mjs          full recording (about 11 minutes)
//   node jury-demo/scripts/record-walkthrough.mjs --dry    fast rehearsal, screenshot per step, no approval click
// The full run approves one sample-lead acknowledgement (mock email provider). Kavya Rao's stays pending.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const require = createRequire(join(root, "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const DRY = process.argv.includes("--dry");
const WEB = process.env.JURY_WEB ?? "http://localhost:3020";
const API = process.env.JURY_API ?? "http://localhost:8022";
const EMAIL = process.env.JURY_EMAIL ?? "admin@northstar.demo";
const PASSWORD = process.env.JURY_PASSWORD ?? "Agrarian!Demo1";
const state = JSON.parse(readFileSync(join(here, "..", "fixtures", "northstar_state.json"), "utf8"));
const OUT = join(here, "..", "recording");
const DRY_SHOTS = join(OUT, "dry-run");
const SIZE = { width: 1600, height: 900 };

let planned = 0;
const pace = (ms) => {
  planned += ms;
  return DRY ? Math.min(ms, 400) : ms;
};

async function formUrl() {
  const login = await fetch(`${API}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const token = (await login.json()).data.access_token;
  const keys = await fetch(`${API}/api/v1/acquisition/form-keys`, { headers: { authorization: `Bearer ${token}` } });
  const row = ((await keys.json()).data ?? []).find((item) => item.name === "Northstar cloud readiness enquiry");
  return row?.url ?? "";
}

const overlayScript = () => {
  const install = () => {
    if (document.getElementById("jury-overlay")) return;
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
    const saved = sessionStorage.getItem("jury-caption");
    if (saved) overlay.innerHTML = saved;
    const at = sessionStorage.getItem("jury-cursor");
    if (at) {
      const [x, y] = at.split(",");
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
    }
    window.addEventListener("mousemove", (event) => {
      cursor.style.left = `${event.clientX}px`;
      cursor.style.top = `${event.clientY}px`;
      sessionStorage.setItem("jury-cursor", `${event.clientX},${event.clientY}`);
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

mkdirSync(OUT, { recursive: true });
if (DRY) mkdirSync(DRY_SHOTS, { recursive: true });
const videoDir = join(OUT, "raw");
if (!DRY) {
  rmSync(videoDir, { recursive: true, force: true });
  mkdirSync(videoDir, { recursive: true });
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: SIZE,
  deviceScaleFactor: 1,
  ...(DRY ? {} : { recordVideo: { dir: videoDir, size: SIZE } }),
});
await context.addInitScript(overlayScript);
const page = await context.newPage();
const started = Date.now();
let shot = 0;
const failures = [];

async function caption(step, text) {
  const html = text ? `<small>${escapeHtml(step)}</small>${escapeHtml(text)}` : "";
  await page.evaluate((value) => {
    sessionStorage.setItem("jury-caption", value);
    const node = document.getElementById("jury-overlay");
    if (node) node.innerHTML = value;
  }, html).catch(() => {});
}

async function settle() {
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(pace(700));
}

async function snap(label) {
  if (!DRY) return;
  shot += 1;
  await page.screenshot({ path: join(DRY_SHOTS, `${String(shot).padStart(2, "0")}-${label}.png`) });
}

async function visit(path, step, text, label) {
  await page.goto(`${WEB}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await settle();
  await caption(step, text);
  const body = await page.locator("body").innerText().catch(() => "");
  if (/Application error|Unhandled Runtime Error|Something went wrong/i.test(body)) failures.push(`${path}: error text on page`);
  await snap(label ?? path.replace(/[^a-z0-9]+/gi, "-"));
}

async function glide(x, y) {
  await page.mouse.move(x, y, { steps: DRY ? 1 : 18 });
}

async function scrollBy(total, { step = 260, pause = 900 } = {}) {
  await glide(980, 520);
  let moved = 0;
  while (moved < total) {
    await page.mouse.wheel(0, step);
    moved += step;
    await page.waitForTimeout(pace(pause));
  }
}

async function scrollTop() {
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.querySelectorAll("main, [data-scroll], .app-main").forEach((node) => node.scrollTo?.({ top: 0, behavior: "smooth" }));
  });
  await page.waitForTimeout(pace(900));
}

async function point(locator, hold = 1500) {
  try {
    const target = locator.first();
    await target.scrollIntoViewIfNeeded({ timeout: 5000 });
    const box = await target.boundingBox();
    if (box) await glide(box.x + Math.min(box.width / 2, 160), box.y + box.height / 2);
    await page.waitForTimeout(pace(hold));
  } catch {
    failures.push(`point: ${locator}`);
  }
}

const HOLD_SCALE = 1.3;

async function hold(ms) {
  await page.waitForTimeout(pace(Math.round(ms * HOLD_SCALE)));
}

async function signIn(email) {
  await page.getByLabel("Email").fill("");
  await page.getByLabel("Email").pressSequentially(email, { delay: DRY ? 0 : 45 });
  await page.getByLabel("Password").fill("");
  await page.getByLabel("Password").pressSequentially(PASSWORD, { delay: DRY ? 0 : 45 });
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
  await settle();
}

const S1 = "1 / 8 · Introduction & Command Centre";
const S2 = "2 / 8 · Market intelligence & ICP";
const S3 = "3 / 8 · Social Growth";
const S4 = "4 / 8 · Lead acquisition & source tracking";
const S5 = "5 / 8 · Qualification, approvals & automation";
const S6 = "6 / 8 · Opportunity & pipeline";
const S7 = "7 / 8 · Quotation, conversion & onboarding";
const S8 = "8 / 8 · Reporting, AI governance & architecture";

// 1. Introduction and Command Centre
await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
await settle();
await caption(S1, "AGRAYIAN Autonomous Revenue OS — local jury demo. Northstar Digital Services is a fictional IT-services tenant; all external sends are disabled.");
await snap("login");
await hold(6000);
await point(page.getByLabel("Email"), 600);
await page.getByLabel("Email").fill("");
await page.getByLabel("Email").pressSequentially(EMAIL, { delay: DRY ? 0 : 55 });
await page.getByLabel("Password").fill("");
await page.getByLabel("Password").pressSequentially(PASSWORD, { delay: DRY ? 0 : 55 });
await point(page.getByRole("button", { name: "Sign in" }), 700);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
await settle();
await caption(S1, "Command Centre: one tenant-scoped view of pipeline, wins and decisions waiting for a person. Every number is computed in SQL, not by the model.");
await snap("command-centre");
await hold(7000);
await scrollBy(780, { pause: 1300 });
await hold(3000);
await scrollTop();
await visit("/flow", S1, "Revenue journey: six connected stages from planning to expansion, each with an accountable handoff. Counts come from SQL; empty stays empty.", "revenue-journey");
await hold(6000);
await scrollBy(520, { pause: 1300 });
await hold(3000);

// 2. Market intelligence and ICP
await visit("/strategy", S2, "Revenue strategy: Northstar targets mid-market logistics and manufacturing companies in India that need IT modernisation.", "strategy");
await hold(7000);
await visit("/icps", S2, "The ideal customer profile is stored as structured criteria — industries, company size and geography — and is reused by lead scoring and qualification.", "icps");
await hold(7000);
await visit("/market", S2, "Market overview: each market is scored by deterministic rules (rules-v1). Mock signals are labelled as mock; no paid data provider is called.", "market");
await hold(7000);
await visit(`/market/${state.markets[0]}`, S2, "Market detail: eight scored dimensions and the reason line (ICP industry hit, signals, triggers) — explainable and auditable, marked Deterministic.", "market-detail");
await hold(5000);
await scrollBy(780, { pause: 1300 });
await hold(2500);

// 3. Social Growth
await visit("/growth", S3, "Social Growth command center: approved brand facts, connected accounts (fixture, not live) and the enquiries the content produced.", "growth");
await hold(7000);
await scrollBy(520, { pause: 1300 });
await visit("/growth/brand", S3, "Brand intelligence: each fact keeps its evidence. Only facts a person approved can reach a caption, and claims always wait for a person.", "growth-brand");
await hold(6000);
await scrollBy(780, { pause: 1300 });
await visit("/growth/accounts", S3, "Connected accounts: Instagram and Facebook are fixture accounts. Live Meta publishing is intentionally disabled for this demo.", "growth-accounts");
await hold(6500);
await visit("/growth/calendar", S3, "Strategy & calendar: the approved strategy (version 1) names the objective, call to action, enquiry form and the terms that always need a person.", "growth-calendar");
await hold(7000);
await point(page.getByText("Monday, Nov 23").first(), 1500);
await caption(S3, "The rolling 30-day calendar: the Instagram image is approved and scheduled — “Nothing was published”. The Instagram Reel is approved, ready to schedule.");
await snap("calendar-slots");
await hold(7000);
const produce = page.getByRole("button", { name: "Produce creative" }).first();
await point(produce, 1500);
await caption(S3, "Producing a new creative live: the image is rendered on this machine from the brand template and approved facts — no external design or AI service.");
if (!DRY) {
  await produce.click();
  await page.waitForTimeout(6000);
  await settle();
}
await hold(4000);
await visit("/growth/studio", S3, "Creative studio: images (1080×1350) and 9:16 Reels are rendered locally and pass quality gates (size, captions, placeholders) before review.", "growth-studio");
await hold(6000);
await point(page.getByText("Sensitive terms").first(), 3500);
await caption(S3, "Guardrail: “free” is a sensitive term in the strategy, so these Facebook creatives must be reviewed by a person — they cannot auto-approve.");
await hold(5000);
await scrollBy(1040, { pause: 1300 });
await caption(S3, "Each caption lists the approved facts it used, with a link to their source. A reviewer approves, rejects or edits the caption.");
await hold(4500);
await scrollBy(1560, { pause: 1200 });
await caption(S3, "Execution grants: without a grant, every post waits for a person in the decision inbox. Publishing also needs live mode, which is off here.");
await hold(4500);
await visit("/growth/performance", S3, "Performance & leads: 1 tracked click → 1 enquiry → 1 qualified → 1 won. Fixture sales are kept out of real revenue totals.", "growth-performance");
await hold(7000);
await scrollBy(780, { pause: 1300 });
await hold(2500);

// 4. Lead acquisition and source tracking
const capture = await formUrl();
if (capture) {
  await visit(`${capture.replace(WEB, "")}?source=social_post&channel=instagram`, S4, "What the prospect sees: the platform-hosted enquiry form behind the post’s tracking link. Contact consent is an explicit, required checkbox.", "capture-form");
  await hold(6500);
  await scrollBy(520, { pause: 1300 });
  await hold(2500);
} else {
  failures.push("capture form url not found");
}
await visit("/acquisition", S4, "Inbound acquisition: Kavya Rao’s (fictional) enquiry arrived with channel = instagram and email consent, passed duplicate checks and was accepted.", "acquisition");
await hold(6500);
await visit("/leads", S4, "Leads: the enquiry became a CRM lead with source “social post”, linked to the Bluepeak Logistics account and assigned to the seller, Karan Mehta.", "leads");
await hold(5500);
await visit(`/leads/${state.lead_id}`, S4, "Lead record: the assessment separates self-reported facts from verified ones. Self-reported answers alone never qualify a lead.", "lead-detail");
await hold(7000);
await scrollBy(1040, { pause: 1400 });
await caption(S4, "Score 48/100 is explained component by component (ICP fit, persona, company, timing) — deterministic, not generated by a model.");
await hold(4000);
await scrollBy(1040, { pause: 1400 });
await caption(S4, "The ledger records every AI and human step. The lead-intake workflow is persisted and waiting for approval of the acknowledgement.");
await hold(4500);

// 5. Qualification, approvals and automation
await visit("/automation/approvals", S5, "Decision inbox: every external or commercial action waits here with who, why, evidence, risk and the exact message.", "approvals");
await hold(6000);
const sample = page.locator("article").filter({ hasText: /Acknowledge .*@(tidewater-freight|orbit-coldchain|kestrel-auto)\.example/ }).filter({ hasText: "pending" }).first();
if (await sample.count()) {
  const sampleTitle = (await sample.locator("p").first().innerText()).trim();
  await point(sample, 2500);
  await caption(S5, "Approving a sample lead’s acknowledgement. The email provider is a mock adapter, so the decision is recorded but nothing leaves the machine.");
  await hold(3000);
  const approve = sample.getByRole("button", { name: "Approve", exact: true });
  await point(approve, 1500);
  if (!DRY) {
    await approve.click();
    await settle();
  }
  await hold(2500);
  await snap("approval-decided");
  const decided = page.locator("article").filter({ hasText: sampleTitle });
  await point(DRY ? decided : decided.getByText(/mock-email/), 2000);
  await caption(S5, "Result: “Provider mock-email recorded send”. The approval, actor and outcome are written to the audit trail.");
  await hold(5000);
} else {
  failures.push("no pending sample acknowledgement to approve");
}
await scrollTop();
await scrollBy(2080, { step: 320, pause: 1100 });
await caption(S5, "Kavya Rao’s acknowledgement and the Instagram publish request are still pending — nothing is sent or published without a person.");
await hold(4500);
await visit("/automation/runs", S5, "Execution centre: Autopilot runs persisted workflows (lead intake, follow-ups) and shows what is blocked by a human or by policy.", "execution-centre");
await hold(6500);
await scrollBy(780, { pause: 1300 });
await hold(2500);
await visit("/policies", S5, "Autonomy & policies: Autopilot runs with a minimum score of 60 and quiet hours. Scoped grants decide which actions may run assisted or autonomously.", "policies");
await hold(7000);

// 6. Opportunity and pipeline
await visit("/pipeline", S6, "Pipeline: Northstar’s sample opportunities by stage. Weighted values use stage probability — deterministic revenue math.", "pipeline");
await hold(7000);
await scrollBy(520, { pause: 1300 });
await visit(`/opportunities/${state.opportunity_id}`, S6, "Bluepeak Logistics — Managed Cloud Operations: qualified from verified facts, handed off to the seller, quoted and closed-won.", "opportunity");
await hold(7000);
await scrollBy(1040, { pause: 1400 });
await hold(2500);
await visit("/deals", S6, "Deal risk: rules-v1 risk cards for the open deals, each with its reasons — no model-generated numbers.", "deals");
await hold(4000);
await point(page.getByRole("button", { name: "Rescore book" }), 1200);
await page.getByRole("button", { name: "Rescore book" }).click();
await settle();
await caption(S6, "Rescoring is idempotent: the same inputs give the same score. Missing economic buyer and no champion are flagged for the seller.");
await hold(4000);
await scrollBy(520, { pause: 1300 });
await hold(2000);
await visit("/tasks", S6, "Work queue: the onboarding task created by the close-won workflow, and the human follow-up call to confirm scope with Kavya Rao.", "tasks");
await hold(5500);

// 7. Quotation, conversion and onboarding
await visit("/commercial", S7, "Quotes & catalog: prices come from the product catalog; discount and 18% tax are calculated deterministically.", "quotes");
await hold(5500);
await visit(`/commercial/quotes/${state.quote_id}`, S7, "Quote: 12 months of Managed Cloud Operations + Cloud Migration Assessment, 5% discount, 18% tax = INR 25,22,250.", "quote");
await hold(6000);
await scrollBy(1040, { pause: 1400 });
await caption(S7, "Acceptance was recorded manually by the operator as sample evidence. No signature or payment provider is connected — payment shows “not recorded”.");
await hold(4500);
await scrollBy(780, { pause: 1300 });
await hold(2000);
await visit(`/customers/${state.close_won.customer_id}`, S7, "Close-won created the customer record and an onboarding plan. Usage, support and finance are honestly shown as not connected.", "customer");
await hold(6500);
await scrollBy(1040, { pause: 1400 });
await caption(S7, "Each onboarding step needs evidence. Product setup is pending — the system never marks provisioning complete on its own.");
await hold(4500);
await visit("/onboarding", S7, "Onboarding: Bluepeak’s plan is open. Completion stays blocked until every required step has reviewed evidence or a recorded waiver.", "onboarding");
await hold(6000);

// 8. Reporting, AI governance and architecture
await visit("/intelligence", S8, "AI research workspace: questions are routed to a specialist agent that may only use approved tools and cited knowledge.", "intelligence");
await hold(3000);
const ask = page.getByRole("textbox").last();
await point(ask, 800);
await ask.fill("");
await ask.pressSequentially("Which accounts deserve research this week?", { delay: DRY ? 0 : 45 });
await point(page.getByRole("button", { name: "Ask" }), 800);
await page.getByRole("button", { name: "Ask" }).click();
await page.waitForTimeout(DRY ? 3000 : 4000);
await settle();
await caption(S8, "Offline the LLM provider is a labelled mock. The answer shows the routed agent, its tool observations and a citation from the knowledge library.");
await snap("copilot-answer");
await hold(7000);
await visit("/models", S8, "AI & model governance: ML models are gated — each stays in data collection until it has 200 labelled samples and 40 positives. Rules score until then.", "models");
await hold(6500);
await visit("/admin/integrations", S8, "Connections: every provider sits behind an interface. Here they are mock or disabled — no real Meta, Google, Twilio or paid AI calls.", "integrations");
await hold(6000);
await visit("/admin/audit", S8, "Audit trail: every mutation records actor, tenant, action, entity and whether a human or AI did it.", "audit");
await hold(6000);
await visit("/admin/users", S8, "People & access: Tenant Admin, Sales Rep and Read Only. Roles map to permission strings — the read-only user is refused (HTTP 403) when approving.", "users");
await hold(6500);
await point(page.getByText("Sign out").first(), 1200);
await page.getByText("Sign out").first().click();
await page.waitForURL((url) => url.pathname.startsWith("/login"), { timeout: 30000 });
await settle();
await caption(S8, "Tenant isolation: signing in as the admin of a different seeded tenant (AGRAYIAN AI Labs) in the same database.");
await hold(3000);
await signIn("admin@agrayian.demo");
await visit("/leads", S8, "Different tenant, different data: the sidebar shows AGRAYIAN AI Labs and none of Northstar’s leads, accounts or quotes are visible.", "other-tenant-leads");
await hold(4500);
const filter = page.getByPlaceholder("Filter this list");
if (await filter.count()) {
  await point(filter, 800);
  await filter.pressSequentially("Kavya", { delay: DRY ? 0 : 90 });
  await hold(1500);
  await caption(S8, "Searching for Kavya Rao finds nothing here. Every query is filtered by tenant, backed by Postgres row-level security.");
  await snap("other-tenant-search");
  await hold(5000);
}
await page.getByText("Sign out").first().click();
await page.waitForURL((url) => url.pathname.startsWith("/login"), { timeout: 30000 });
await settle();
await signIn(EMAIL);
await caption(S8, "Thank you. Everything shown ran live on this laptop against a disposable database with fictional Northstar data.");
await snap("closing");
await hold(8000);

const seconds = Math.round((Date.now() - started) / 1000);
const video = page.video();
await context.close();
await browser.close();

if (!DRY && video) {
  const raw = await video.path();
  const target = join(OUT, "jury-walkthrough-raw.webm");
  rmSync(target, { force: true });
  renameSync(raw, target);
  for (const leftover of readdirSync(videoDir)) rmSync(join(videoDir, leftover), { force: true });
  rmSync(videoDir, { recursive: true, force: true });
  console.log(`video: ${target}`);
}
console.log(`elapsed: ${seconds}s${DRY ? ` (planned pauses ${Math.round(planned / 1000)}s, excluding page loads and typing)` : ""}`);
console.log(failures.length ? `issues:\n- ${failures.join("\n- ")}` : "issues: none");
