// Records the Agrayian AI Labs social growth path on http://localhost:3060.
// Brand intelligence, strategy, the 30-day plan, then a rendered image, carousel, and reel.
// Publishing stays off. Nothing is sent to Meta.
//   node jury-demo/agrayian-labs/scripts/record-social-workflow.mjs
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
const SHOTS = join(OUT, "workflow-frames");
const SIZE = { width: 1600, height: 900 };

mkdirSync(SHOTS, { recursive: true });

const overlayScript = () => {
  const install = () => {
    if (document.getElementById("jury-overlay") || !document.body) return;
    const style = document.createElement("style");
    style.textContent = `
      #jury-cursor{position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;
        background:rgba(250,204,21,.85);box-shadow:0 0 0 3px rgba(17,24,39,.7);pointer-events:none;transition:transform .12s}
      #jury-cursor.down{transform:scale(1.8);background:rgba(250,204,21,.55)}
      #jury-overlay{position:fixed;z-index:2147483646;left:24px;top:72px;max-width:720px;
        padding:12px 16px;border-radius:12px;background:rgba(8,12,24,.92);border:1px solid rgba(148,163,184,.35);
        color:#f8fafc;font:500 16px/1.4 system-ui,Segoe UI,sans-serif;pointer-events:none;box-shadow:0 10px 30px rgba(0,0,0,.45)}
      #jury-overlay small{display:block;font:600 11px/1.3 system-ui,Segoe UI,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#facc15;margin-bottom:3px}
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

const browser = await chromium.launch({ channel: "chrome", headless: true });
const videoDir = join(OUT, "social-growth-workflow-raw");
rmSync(videoDir, { recursive: true, force: true });
mkdirSync(videoDir, { recursive: true });
const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1, recordVideo: { dir: videoDir, size: SIZE } });
await context.addInitScript(overlayScript);
const page = await context.newPage();
page.setDefaultTimeout(45000);

async function caption(step, text) {
  const html = `<small>${escapeHtml(step)}</small>${escapeHtml(text)}`;
  await page.evaluate((value) => {
    const node = document.getElementById("jury-overlay");
    if (node) node.innerHTML = value;
  }, html).catch(() => {});
}

async function hold(ms) {
  await page.waitForTimeout(ms);
}

async function point(locator) {
  const box = await locator.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + Math.min(box.width / 2, 180), box.y + box.height / 2, { steps: 14 });
  await hold(350);
}

async function shot(name) {
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

async function openGrowth(path) {
  await page.goto(`${WEB}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.getByRole("navigation", { name: "Social growth sections" }).waitFor({ timeout: 30000 });
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
}

try {
  await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.getByRole("button", { name: "Sign in" }).waitFor({ timeout: 30000 });
  await caption("Agrayian AI Labs", "Social growth, from brand facts through a rendered reel. Publishing stays off.");
  await hold(1600);
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  const signIn = page.getByRole("button", { name: "Sign in" });
  await point(signIn);
  await signIn.click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });

  await openGrowth("/growth");
  await caption("Command centre", "The workspace starts from stored brand facts. Live Meta publishing is off.");
  await hold(3500);
  await shot("01-command");

  await openGrowth("/growth/brand");
  await page.getByRole("heading", { name: "Brand intelligence" }).waitFor();
  await caption("Brand intelligence", "Four approved facts for AGRAYIAN AI Labs. Copy may use only these.");
  await hold(2500);
  await page.getByText("Facts (").scrollIntoViewIfNeeded();
  await hold(1200);
  await page.mouse.wheel(0, 420);
  await hold(3500);
  await shot("02-brand");

  await openGrowth("/growth/accounts");
  await caption("Connected account", "One Instagram account, labeled fixture. It never calls Meta.");
  await hold(4000);
  await shot("03-accounts");

  await openGrowth("/growth/calendar");
  await page.getByRole("heading", { name: "Strategy and rolling calendar" }).waitFor();
  await caption("Content strategy", "No strategy is in force yet. This recording writes one from the approved facts.");
  await hold(2000);

  const objective = page.getByLabel("Objective");
  await objective.scrollIntoViewIfNeeded();
  await point(objective);
  await objective.fill("Show Indian companies how the Sales Revenue OS finds accounts, writes, and opens onboarding.");
  await page.getByLabel("Call to action").fill("See the Sales Revenue OS");
  await page.getByLabel("Audiences (comma separated)").fill("Founders of Indian B2B companies, Revenue leaders");
  await page.getByLabel("Destination").selectOption("website");
  const site = page.getByLabel("Website address (https)");
  await site.fill("https://agrayianailabs.com");
  const imageCount = page.getByLabel(/image posts per week/i);
  await imageCount.scrollIntoViewIfNeeded();
  await imageCount.fill("2");
  await page.getByLabel(/carousel posts per week/i).fill("1");
  await page.getByLabel(/reel posts per week/i).fill("1");
  const auto = page.getByRole("checkbox", { name: "Create creative automatically" });
  if (await auto.isChecked()) await auto.uncheck();
  await caption("Content strategy", "One pillar from the approved product fact. Two images, one carousel, and one reel each week.");
  await hold(2500);
  await shot("04-strategy-form");

  const save = page.getByRole("button", { name: "Save draft" });
  await point(save);
  await save.click();
  const approve = page.getByRole("button", { name: /Approve version/ });
  await approve.waitFor({ timeout: 30000 });
  await caption("Content strategy", "Draft saved. Approving it is what the calendar is allowed to follow.");
  await hold(1800);
  await point(approve);
  await approve.click();
  await page.getByText(/In force: version/).waitFor({ timeout: 30000 });
  await caption("Content strategy", "Strategy approved. The calendar can now be planned.");
  await hold(2500);
  await shot("05-strategy-approved");

  const plan = page.getByRole("button", { name: "Plan the next 30 days" });
  await point(plan);
  await plan.click();
  await page.getByTestId("growth-calendar-item").first().waitFor({ timeout: 60000 });
  await caption("30-day calendar", "Slots are planned inside the account's posting window. Nothing is published.");
  await hold(2000);
  await page.getByText(/^Calendar \(/).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 520);
  await hold(3500);
  await shot("06-calendar");

  async function produce(format, line) {
    const item = page.locator('[data-testid="growth-calendar-item"]').filter({ hasText: format }).first();
    await item.scrollIntoViewIfNeeded();
    await hold(600);
    const id = await item.getAttribute("data-item-id");
    const button = item.getByRole("button", { name: "Produce creative" });
    await point(button);
    await caption(format === "reel" ? "Reel" : format === "carousel" ? "Carousel" : "Image post", line);
    await button.click();
    await page.waitForFunction(
      (itemId) => {
        const row = document.querySelector(`[data-item-id="${itemId}"]`);
        if (!row) return false;
        const text = row.innerText || "";
        return text.includes("Open creative") || /failed|not produced|could not|request failed/i.test(text);
      },
      id,
      { timeout: 180000 },
    );
    const text = (await item.innerText()).replace(/\s+/g, " ");
    if (!text.includes("Open creative")) throw new Error(`${format} was not rendered: ${text.slice(0, 400)}`);
    await hold(2500);
    await shot(`07-produced-${format}`);
    return text;
  }

  await produce("image", "Rendering the next image post from the brand template and the approved fact.");
  await produce("carousel", "Rendering the carousel. Each slide is checked before it can be approved.");
  await produce("reel", "Rendering the 9:16 reel with FFmpeg from the same brand cards.");

  await openGrowth("/growth/studio");
  await page.getByRole("heading", { name: "Creative studio" }).waitFor();
  const cards = page.getByTestId("growth-creative");
  await cards.first().waitFor({ timeout: 30000 });
  const count = await cards.count();
  await caption("Creative studio", `${count} rendered posts are waiting for a person. No post has been sent.`);
  await hold(2000);
  for (let index = 0; index < count; index += 1) {
    const card = cards.nth(index);
    await card.scrollIntoViewIfNeeded();
    const title = ((await card.innerText()) || "").split("\n")[0];
    await caption("Creative studio", title || "Rendered creative");
    const video = card.locator("video");
    if (await video.count()) {
      await video.first().evaluate((node) => {
        node.muted = true;
        return node.play();
      }).catch(() => {});
      await hold(5000);
    } else {
      await hold(3500);
    }
    await shot(`08-studio-${index}`);
  }

  const imageCard = cards.filter({ hasText: "image" }).first();
  const approveCreative = imageCard.getByRole("button", { name: "Approve creative" });
  if (await approveCreative.count() && await approveCreative.isEnabled()) {
    await imageCard.scrollIntoViewIfNeeded();
    await point(approveCreative);
    await caption("Review", "The image passed its checks. Approving it here does not publish it.");
    await approveCreative.click();
    await imageCard.getByText("Approved", { exact: false }).first().waitFor({ timeout: 30000 }).catch(() => {});
    await hold(3000);
    await shot("09-approved");
  }

  await caption("Done", "Brand facts, an approved strategy, a 30-day plan, and rendered image, carousel, and reel. Publishing stayed off.");
  await hold(4000);
  await shot("10-done");
  console.log("workflow recorded");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  await caption("Stopped", message.slice(0, 220));
  await hold(4000);
  await shot("error").catch(() => {});
  process.exitCode = 1;
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) {
    const raw = await video.path();
    const target = join(OUT, "social-growth-workflow.webm");
    rmSync(target, { force: true });
    renameSync(raw, target);
    for (const leftover of readdirSync(videoDir)) rmSync(join(videoDir, leftover), { force: true });
    rmSync(videoDir, { recursive: true, force: true });
    console.log(`video: ${target}`);
  }
}
