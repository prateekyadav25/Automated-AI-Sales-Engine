// Records the social media and advertising demo against the disposable copy (web 3030, API 8032).
//   node jury-demo/scripts/record-social.mjs          full recording (about 7 minutes)
//   node jury-demo/scripts/record-social.mjs --dry    fast rehearsal, screenshot per step, no data-changing click
// The full run produces one creative on an expendable slot, approves the Reel, schedules it and
// approves its publish request, which the fixture gate stops. Nothing reaches Meta.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const require = createRequire(join(root, "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const DRY = process.argv.includes("--dry");
const WEB = "http://localhost:3030";
const EMAIL = process.env.JURY_EMAIL ?? "admin@northstar.demo";
const PASSWORD = process.env.JURY_PASSWORD ?? "Agrarian!Demo1";
const ids = JSON.parse(readFileSync(join(here, "social-recording.json"), "utf8"));
const OUT = join(here, "..", "recording");
const DRY_SHOTS = join(OUT, "social-dry-run");
const SIZE = { width: 1600, height: 900 };

let planned = 0;
const pace = (ms) => {
  planned += ms;
  return DRY ? Math.min(ms, 400) : ms;
};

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
const videoDir = join(OUT, "social-raw");
if (!DRY) {
  rmSync(videoDir, { recursive: true, force: true });
  mkdirSync(videoDir, { recursive: true });
}

// Installed Chrome decodes the H.264 Reel; Playwright's bundled Chromium cannot.
const browser = await chromium.launch({ channel: "chrome" });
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
  await page.goto(path.startsWith("http") ? path : `${WEB}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await settle();
  await caption(step, text);
  const body = await page.locator("body").innerText().catch(() => "");
  if (/Application error|Unhandled Runtime Error|Something went wrong/i.test(body)) failures.push(`${path}: error text on page`);
  await snap(label ?? path.replace(/[^a-z0-9]+/gi, "-").slice(0, 60));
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

async function reveal(locator, block = "center") {
  try {
    await locator.first().evaluate((node, where) => node.scrollIntoView({ block: where, behavior: "smooth" }), block);
    await page.waitForTimeout(pace(900));
    if (block === "start") {
      await page.evaluate(() => window.scrollBy({ top: -90, behavior: "smooth" }));
      await page.waitForTimeout(pace(500));
    }
  } catch {
    failures.push(`reveal: ${locator}`);
  }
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

// A recording-only viewer slide. Every file is loaded from the copy's public media endpoint,
// so the jury sees the stored bytes, labelled as a viewer and not as a product screen.
async function viewer(step, text, title, media, height, label) {
  const tags = media
    .map((url) =>
      url.endsWith("#video")
        ? `<video src="${url.replace("#video", "")}" muted autoplay loop playsinline style="height:${height}px;border-radius:10px"></video>`
        : `<img src="${url}" style="height:${height}px;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.5)">`,
    )
    .join("");
  await page.setContent(
    `<!doctype html><html><head><title>${escapeHtml(title)}</title></head>` +
      `<body style="margin:0;background:#0b1020;color:#94a3b8;font:600 14px/1.4 system-ui,Segoe UI,sans-serif">` +
      `<div style="padding:20px 32px 12px;letter-spacing:.08em;text-transform:uppercase">${escapeHtml(title)}</div>` +
      `<div style="display:flex;gap:18px;justify-content:center;align-items:flex-start;padding:0 32px">${tags}</div></body></html>`,
  );
  await page
    .waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 20000 })
    .catch(() => failures.push(`viewer images: ${title}`));
  await page.evaluate(overlayScript);
  await caption(step, text);
  await snap(label);
}

const item = (id) => page.locator(`[data-item-id="${id}"]`);
const creative = (id) => page.locator(`[data-creative-id="${id}"]`);

const S1 = "1 / 7 · Business profile & connected accounts";
const S2 = "2 / 7 · Brand intelligence";
const S3 = "3 / 7 · Content strategy & 30-day calendar";
const S4 = "4 / 7 · Creative generation: image, carousel, Reel";
const S5 = "5 / 7 · Approval, scheduling & simulated publishing";
const S6 = "6 / 7 · Meta advertising campaign proposal";
const S7 = "7 / 7 · Enquiry, CRM attribution & reporting";

// 1. Business profile and accounts
await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
await settle();
await caption(S1, "Social media & advertising demo — a disposable copy of the jury workspace (port 3030). Northstar Digital Services is fictional. Publishing and Meta ads are disabled.");
await snap("login");
await hold(5000);
await page.getByLabel("Email").fill("");
await page.getByLabel("Email").pressSequentially(EMAIL, { delay: DRY ? 0 : 45 });
await page.getByLabel("Password").fill("");
await page.getByLabel("Password").pressSequentially(PASSWORD, { delay: DRY ? 0 : 45 });
await point(page.getByRole("button", { name: "Sign in" }), 600);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
await settle();
await visit("/growth", S1, "Social Growth command centre for Northstar Digital Services, an IT-services company for Indian SMEs: brand facts, accounts, calendar, studio and enquiries in one tenant.", "growth");
await hold(6000);
await visit("/growth/accounts", S1, "Two new accounts: “Northstar Digital Services — Facebook” and “— Instagram Professional”. Both are fixtures (simulated), never connected to Meta.", "accounts");
await reveal(page.getByText("Facebook · Northstar Digital Services — Facebook"), "start");
await hold(6000);
await caption(S1, "Each account has its own posting days, window, time zone (Asia/Kolkata), daily cap and status. Facebook: Mon/Wed/Fri 10:00–18:00, one post a day.");
await hold(5000);
await reveal(page.getByText("Instagram · Northstar Digital Services — Instagram Professional"), "start");
await caption(S1, "Instagram: Tue/Thu/Sat/Sun 11:00–20:00, one post a day. Permissions are listed, and a fixture account can never publish.");
await snap("accounts-instagram");
await hold(5000);

// 2. Brand intelligence
await visit("/growth/brand", S2, "Brand intelligence: every fact keeps its evidence. These are operator-entered SAMPLE facts — positioning, services, themes, colours and voice.", "brand");
await reveal(page.getByText("Facts (", { exact: false }), "start");
await hold(6000);
await page.getByLabel("Filter facts").selectOption("needs_review");
await caption(S2, "Unreviewed facts never reach a caption: the audience note and the claim “saves clients 20 hours every week” wait for a person.");
await snap("brand-needs-review");
await hold(6500);
await page.getByLabel("Filter facts").selectOption("color");
await caption(S2, "Approved brand colours — Navy #0B1F3A, Cyan #0E7490, White #FFFFFF — drive the rendered templates. Contrast is checked (≥ 4.5).");
await snap("brand-colours");
await hold(6000);

// 3. Strategy and calendar
await visit("/growth/calendar", S3, "Strategy version 2 is approved and in force: objective “Generate awareness and demonstration enquiries”, CTA “Request a Demo”, destination the enquiry form.", "strategy");
await hold(7000);
await reveal(page.getByText("Pillars", { exact: true }), "start");
await caption(S3, "Five pillars and cadence per account: Facebook images 3 a week; Instagram 2 images, 1 carousel and 1 Reel a week.");
await snap("pillars");
await hold(6500);
await reveal(page.getByText("Calendar (", { exact: false }), "start");
await caption(S3, "“Plan the next 30 days” created 30 slots — 13 Facebook, 17 Instagram — inside each account’s window. The older fixture slots are from the jury rehearsal.");
await snap("calendar");
await hold(6500);
const brief = item(ids.brief_item);
await reveal(brief, "center");
await point(brief.getByRole("button", { name: "Brief" }), 900);
await brief.getByRole("button", { name: "Brief" }).click();
await page.waitForTimeout(pace(800));
await reveal(brief, "start");
await caption(S3, "Every slot explains itself: pillar, format, and which approved facts it may use and why. Selection is deterministic — no model picks the facts.");
await snap("brief");
await hold(7000);

// 4. Creative generation
const target = item(ids.produce_item);
await reveal(target, "center");
await caption(S4, "Producing a Facebook image live on an expendable slot (Fri 27 Nov). It is rendered on this machine from the brand template and approved facts.");
const produce = target.getByRole("button", { name: "Produce creative" });
await point(produce, 1500);
if (!DRY) {
  await produce.click();
  await target.getByText(/Now |Done\.|failed/).waitFor({ timeout: 120000 }).catch(() => failures.push("produce: no result note"));
  await page.waitForTimeout(800);
}
await caption(S4, "Done: “creative ready — waiting for a person to approve the creative.” Captions here are deterministic templates; no paid AI was called.");
await snap("produced");
await hold(5500);
await visit("/growth/studio", S4, "Creative studio: every creative shows its account, provenance (fixture, not live), who wrote the copy, the caption checks and the facts used.", "studio");
await hold(4500);
const reel = creative(ids.reel_creative);
await reveal(reel, "start");
await caption(S4, "The Instagram Reel waiting for review: cover and video both passed the checks. Caption and hashtags use approved facts and themes only.");
await snap("reel");
await hold(7500);
const reelSrc = await reel.locator("video").first().getAttribute("src").catch(() => null);
if (reelSrc) {
  await viewer(
    S4,
    "Instagram Reel: 1080×1920 H.264 MP4, 15.5 s, five slides with crossfades and a silent AAC track — rendered by FFmpeg on this machine.",
    "Viewer · files served by the copy's media endpoint (localhost:8032) · Reel",
    [`${reelSrc}#video`],
    720,
    "reel-playing",
  );
  await page.waitForTimeout(2000);
  const playing = await page.locator("video").evaluate((video) => video.currentTime).catch(() => 0);
  if (playing < 1) failures.push(`reel did not play (currentTime ${playing})`);
  await hold(9000);
} else {
  failures.push("reel: no video src");
}
await viewer(
  S4,
  "Approved Facebook image “Automate Repetitive Business Tasks” and a different Instagram image “Turn Business Data Into Decisions” — 1080×1350 JPEG each.",
  "Viewer · files served by the copy's media endpoint (localhost:8032) · Facebook and Instagram images",
  [ids.facebook_image, ids.instagram_image],
  700,
  "images",
);
await hold(7500);
await viewer(
  S4,
  "Approved Instagram carousel (AI for Business): title slide, then three fact slides…",
  "Viewer · files served by the copy's media endpoint (localhost:8032) · Carousel slides 1–3 of 5",
  ids.carousel.slice(0, 3),
  600,
  "carousel-1-3",
);
await hold(6500);
await viewer(
  S4,
  "…and the call-to-action slide. Five slides is this renderer’s maximum; every slide is checked together before review.",
  "Viewer · files served by the copy's media endpoint (localhost:8032) · Carousel slides 4–5 of 5",
  ids.carousel.slice(3),
  600,
  "carousel-4-5",
);
await hold(5500);

// 5. Approval, scheduling and simulated publishing
await visit("/growth/studio", S5, "Approval: a person reviews the Reel against the approved facts and the palette, then approves it. Claims or sensitive terms would force this review.", "studio-approve");
const reelCard = creative(ids.reel_creative);
await reveal(reelCard.getByRole("button", { name: "Approve creative" }), "center");
const note = reelCard.getByPlaceholder(/Optional|Name the evidence/);
await point(note, 600);
await note.fill("");
await note.pressSequentially("Checked against the approved facts and the brand palette.", { delay: DRY ? 0 : 25 });
await point(reelCard.getByRole("button", { name: "Approve creative" }), 1200);
if (!DRY) {
  await reelCard.getByRole("button", { name: "Approve creative" }).click();
  await reelCard.waitFor({ state: "detached", timeout: 20000 }).catch(() => failures.push("approve: card stayed"));
}
await hold(2500);
await visit("/growth/calendar", S5, "Scheduling the approved Reel (Thu 26 Nov, 15:30 IST).", "calendar-schedule");
const reelRow = item(ids.reel_item);
await reveal(reelRow, "center");
await point(reelRow.getByRole("button", { name: "Schedule" }), 1500);
if (!DRY) {
  await reelRow.getByRole("button", { name: "Schedule" }).click();
  await reelRow.getByText("No execution grant covers this platform", { exact: false }).waitFor({ timeout: 20000 }).catch(() => failures.push("schedule: no blocker note"));
}
await caption(S5, "Scheduled ≠ published. No execution grant covers Instagram, so a person must approve this exact post in the decision inbox.");
await snap("scheduled");
await hold(6500);
await visit("/automation/approvals", S5, "Decision inbox: who, why, evidence (creative version, quality, fact ids), risk and expected outcome — one post on one account.", "inbox");
const request = page.locator("article").filter({ hasText: ids.reel_request }).first();
await reveal(request, "start");
await hold(5500);
await point(request.getByRole("button", { name: "Approve", exact: true }), 1500);
if (!DRY) {
  await request.getByRole("button", { name: "Approve", exact: true }).click();
  await request.getByText("A fixture account never reaches Meta", { exact: false }).waitFor({ timeout: 30000 }).catch(() => failures.push("inbox: no fixture result"));
}
await caption(S5, "Approved — and the execution gate still refuses: “A fixture account never reaches Meta. Nothing was published.” SOCIAL_GROWTH_PUBLISH_MODE stays disabled.");
await snap("publish-blocked");
await hold(7500);
await caption(S5, "Approved, scheduled, mock and provider-verified are different states. Only a provider post id read back from Meta would mean “published”. One approval per item and creative hash prevents double posting.");
await hold(7000);

// 6. Meta campaign proposal
await visit("/campaigns", S6, "Campaigns: “Northstar — Business Automation Campaign” was saved through this drawer as a Meta traffic proposal — draft, ₹500 proposed, ₹0 spent.", "campaigns");
await hold(5000);
await point(page.getByRole("button", { name: "New campaign" }), 900);
await page.getByRole("button", { name: "New campaign" }).click();
await page.waitForTimeout(pace(800));
await page.getByLabel("Channel").selectOption("meta");
await caption(S6, "The drawer: Meta, website traffic, Facebook feed, INR budget, audience, dates, headline, copy, LEARN_MORE and a stored creative. “Saving does not authorize spend or activation.”");
await snap("drawer");
await hold(7000);
await page.getByRole("button", { name: "Cancel" }).click();
await page.waitForTimeout(pace(600));
await visit(`/campaigns/${ids.campaign_id}`, S6, "Campaign detail: proposed budget INR ₹500 is “not authorization to spend”. Spend, impressions and clicks are “not recorded” — never invented.", "campaign-detail");
await hold(7000);
await scrollBy(780, { pause: 1200 });
await caption(S6, "Assembly was requested and blocked: “Ads stay outside this demonstration. No campaign was sent to Meta.” META_ADS_MODE=disabled; no Meta account connected.");
await snap("campaign-assembly");
await hold(7000);
await caption(S6, "The fixture test builds Campaign → Ad set → Ad creative → Ad, all PAUSED, with a scripted client — 7 Meta assembly tests pass, and activation is always refused.");
await hold(6500);

// 7. Enquiry, attribution and reporting
await visit(ids.landing_url, S7, "The post’s tracking link redirects here: the enquiry form with source = social_post, channel, UTM tags and the growth token. Consent is required.", "enquiry-form");
await hold(6000);
await caption(S7, "Known limitation: this public form still shows the AGRAYIAN brand mark rather than Northstar’s.");
await hold(4000);
await visit(`/leads/${ids.lead_id}`, S7, "Meera Iyer (fictional) submitted that form. She is now a CRM lead with source social_post, channel facebook, campaign social-growth-v2 and the tracking link attached.", "lead");
await hold(6500);
await scrollBy(520, { pause: 1200 });
await caption(S7, "Qualification uses verified facts, so a self-reported enquiry stays “not qualified”. The main walkthrough shows Kavya Rao → Bluepeak Logistics through to opportunity and close.");
await hold(6000);
await visit("/growth/performance", S7, "Performance & leads: 1 tracked click (automated visits excluded), GA4 sessions “Unavailable, not zero”, 2 enquiries. Fixture sales are kept out of real totals.", "performance");
await hold(7500);
await caption(S7, "Everything shown ran locally on fixtures: no Meta account, no publishing, no ad spend, no paid AI. Thank you.");
await snap("closing");
await hold(6000);

const seconds = Math.round((Date.now() - started) / 1000);
const video = page.video();
await context.close();
await browser.close();

if (!DRY && video) {
  const raw = await video.path();
  const target = join(OUT, "social-media-and-ads-demo-raw.webm");
  rmSync(target, { force: true });
  renameSync(raw, target);
  for (const leftover of readdirSync(videoDir)) rmSync(join(videoDir, leftover), { force: true });
  rmSync(videoDir, { recursive: true, force: true });
  console.log(`video: ${target}`);
}
console.log(`elapsed: ${seconds}s${DRY ? ` (planned pauses ${Math.round(planned / 1000)}s, excluding page loads and typing)` : ""}`);
console.log(failures.length ? `issues:\n- ${failures.join("\n- ")}` : "issues: none");
