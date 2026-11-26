// Drive the social media and advertising demo in the disposable copy (web 3030, API 8032)
// one verified UI step at a time, saving 1600x900 screenshots.
//   node jury-demo/scripts/social-steps.mjs <step> [arg]
// Steps that change data (approve-strategy, plan, produce, approve-creative, schedule,
// approve-publish, campaign) refuse to run against anything but the copy.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "..", "..", "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const WEB = process.env.SOCIAL_WEB ?? "http://localhost:3030";
const OUT = join(here, "..", "screenshots", "social-media");
if (WEB !== "http://localhost:3030") {
  console.error(`STOP: ${WEB} is not the disposable social copy. Nothing was changed.`);
  process.exit(1);
}

const [step, arg, extra, itemId] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
// The API allows 10 sign-ins per 15 minutes, so the refresh cookie is reused between steps.
// It holds a session token, so it lives in the temp folder and never in the repository.
const STATE = join(tmpdir(), "social-demo", "session.json");
mkdirSync(dirname(STATE), { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  ...(existsSync(STATE) ? { storageState: STATE } : {}),
});
const page = await context.newPage();

async function login() {
  if (existsSync(STATE)) {
    await page.goto(`${WEB}/growth`);
    await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1000);
    if (!new URL(page.url()).pathname.startsWith("/login")) return;
  }
  await page.goto(`${WEB}/login`);
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.getByLabel("Email").fill(process.env.JURY_EMAIL ?? "admin@northstar.demo");
  await page.getByLabel("Password").fill(process.env.JURY_PASSWORD ?? "Agrarian!Demo1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
}

async function open(route) {
  await page.goto(`${WEB}${route}`);
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200);
}

async function scrollTo(locator, block = "start") {
  await locator.first().evaluate((node, where) => {
    node.scrollIntoView({ block: where });
    if (where === "start") window.scrollBy(0, -90);
  }, block);
  await page.waitForTimeout(500);
}

async function shot(name) {
  const path = join(OUT, `${name}.png`);
  await page.screenshot({ path });
  console.log(`saved ${path}`);
}

async function element(name, locator) {
  const path = join(OUT, `${name}.png`);
  await page.addStyleTag({ content: "header.topbar{position:static !important}" });
  await locator.first().screenshot({ path });
  console.log(`saved ${path}`);
}

function item(id) {
  return page.locator(`[data-item-id="${id}"]`);
}

function creative(id) {
  return page.locator(`[data-creative-id="${id}"]`);
}

await login();

switch (step) {
  case "accounts": {
    await open("/growth/accounts");
    await scrollTo(page.getByText("Facebook · Northstar Digital Services — Facebook"));
    await shot("01-accounts-facebook-instagram");
    await scrollTo(page.getByText("Instagram · Northstar Digital Services — Instagram Professional"));
    await shot("01b-accounts-instagram-window");
    break;
  }
  case "brand": {
    await open("/growth/brand");
    await scrollTo(page.getByText("Facts (", { exact: false }));
    await shot("02-brand-facts");
    await page.getByLabel("Filter facts").selectOption("needs_review");
    await page.waitForTimeout(600);
    await shot("03-brand-facts-needs-review");
    await page.getByLabel("Filter facts").selectOption("color");
    await page.waitForTimeout(600);
    await shot("04-brand-colours");
    break;
  }
  case "strategy-draft": {
    await open("/growth/calendar");
    await shot("05-strategy-draft-version-2");
    await scrollTo(page.getByText("Pillars", { exact: true }));
    await shot("05b-strategy-pillars-cadence");
    break;
  }
  case "approve-strategy": {
    await open("/growth/calendar");
    await page.getByRole("button", { name: /Approve version \d+/ }).click();
    await page.getByText("In force: version 2").waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    await shot("06-strategy-version-2-approved");
    break;
  }
  case "plan": {
    await open("/growth/calendar");
    await page.getByRole("button", { name: "Plan the next 30 days" }).click();
    await page.getByText("Calendar planned").waitFor({ timeout: 60000 });
    await page.waitForTimeout(800);
    await shot("07-calendar-planned-notice");
    await scrollTo(page.getByText("Calendar (", { exact: false }));
    await shot("08-calendar-30-days");
    break;
  }
  case "brief": {
    await open("/growth/calendar");
    const row = item(arg);
    await row.getByRole("button", { name: "Brief" }).click();
    await page.waitForTimeout(500);
    await scrollTo(row, "center");
    await shot(extra ?? "09-calendar-brief");
    break;
  }
  case "produce": {
    await open("/growth/calendar");
    const row = item(arg);
    await scrollTo(row, "center");
    await row.getByRole("button", { name: "Produce creative" }).click();
    await row.getByText(/Now |Done\.|No creative|failed|not approved/).waitFor({ timeout: 180000 });
    await page.waitForTimeout(800);
    await scrollTo(row, "center");
    await shot(extra ?? "10-produce-creative");
    break;
  }
  case "studio": {
    await open("/growth/studio");
    await creative(arg).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(2500);
    await element(extra ?? "11-studio-creative", creative(arg));
    break;
  }
  case "approve-creative": {
    await open("/growth/studio");
    const card = creative(arg);
    await card.getByPlaceholder(/Optional|Name the evidence/).fill("Checked against the approved facts and the brand palette.");
    await card.getByRole("button", { name: "Approve creative" }).click();
    await card.waitFor({ state: "detached", timeout: 20000 });
    await open("/growth/calendar");
    await scrollTo(itemId ? item(itemId) : page.getByText("Creative v1 · approved").first(), "center");
    await shot(extra ?? "12-creative-approved");
    break;
  }
  case "schedule": {
    await open("/growth/calendar");
    const row = item(arg);
    await scrollTo(row, "center");
    await row.getByRole("button", { name: "Schedule" }).click();
    await row.getByText("No execution grant covers this platform", { exact: false }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(600);
    await scrollTo(row, "center");
    await shot(extra ?? "13-scheduled-waiting-for-approval");
    break;
  }
  case "inbox": {
    await open("/automation/approvals");
    const card = page.locator("article").filter({ hasText: arg });
    await scrollTo(card, "start");
    await shot(extra ?? "14-decision-inbox-publish-request");
    break;
  }
  case "approve-publish": {
    await open("/automation/approvals");
    const card = page.locator("article").filter({ hasText: arg });
    await card.getByRole("button", { name: "Approve", exact: true }).click();
    await card.getByText("Approved", { exact: false }).first().waitFor({ timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await scrollTo(card, "start");
    await shot(extra ?? "15-publish-approved-in-inbox");
    break;
  }
  case "calendar-item": {
    await open("/growth/calendar");
    await scrollTo(item(arg), "center");
    await shot(extra ?? "16-calendar-item");
    break;
  }
  case "page": {
    await open(arg);
    if (itemId) {
      await page.mouse.move(980, 520);
      await page.mouse.wheel(0, Number(itemId));
      await page.waitForTimeout(800);
    }
    await shot(extra ?? "page");
    break;
  }
  case "campaign": {
    const values = JSON.parse(readFileSync(arg, "utf8"));
    await open("/campaigns");
    await page.getByRole("button", { name: "New campaign" }).click();
    const drawer = page.locator("form").filter({ has: page.getByLabel("Name") }).last();
    await drawer.getByLabel("Name").fill(values.name);
    await drawer.getByLabel("Channel").selectOption("meta");
    await drawer.getByLabel("Proposed budget").fill(values.budget);
    await drawer.getByLabel("Operating plan id").fill(values.operating_plan_id);
    await drawer.getByLabel("Creative version id").fill(values.creative_version_id);
    await drawer.getByLabel("Audience").fill(values.audience);
    await drawer.getByLabel("Geography").fill(values.geography);
    await drawer.getByLabel("Time zone").fill(values.timezone);
    await drawer.getByLabel("Start").fill(values.start_date);
    await drawer.getByLabel("End").fill(values.end_date);
    await drawer.getByLabel("Currency").fill(values.currency);
    await drawer.getByLabel("Headline").fill(values.headline);
    await drawer.getByLabel("Copy").fill(values.body);
    await drawer.getByLabel("Call to action").selectOption(values.call_to_action);
    await drawer.getByLabel("Creative asset").fill(values.asset_ref);
    await drawer.getByLabel("Notes").fill(values.notes);
    await page.waitForTimeout(500);
    await shot("17-campaign-drawer-filled");
    await drawer.getByLabel("Notes").scrollIntoViewIfNeeded();
    await drawer.getByRole("button", { name: /Save|Create|Submit/ }).click();
    await page.getByRole("link", { name: values.name }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    await shot("18-campaign-proposal-saved");
    const href = await page.getByRole("link", { name: values.name }).getAttribute("href");
    writeFileSync(join(OUT, "campaign-href.txt"), href ?? "");
    console.log(`campaign ${href}`);
    break;
  }
  case "enquiry": {
    const contact = JSON.parse(readFileSync(extra, "utf8"));
    if (!arg.startsWith("http://localhost:8032/api/v1/public/r/")) {
      console.error(`STOP: ${arg} is not a tracking link of the social copy.`);
      process.exitCode = 1;
      break;
    }
    await page.goto(arg);
    await page.waitForURL(/\/capture\//, { timeout: 20000 });
    await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
    await page.getByRole("heading", { name: contact.form }).waitFor({ timeout: 20000 });
    writeFileSync(join(OUT, "enquiry-landing-url.txt"), page.url());
    console.log(`landed ${page.url()}`);
    await shot("19-tracking-link-enquiry-form");
    await page.getByLabel("First name").fill(contact.first_name);
    await page.getByLabel("Last name").fill(contact.last_name);
    await page.getByLabel("Work email").fill(contact.email);
    await page.getByLabel("Company").fill(contact.company_name);
    await page.getByLabel("Role").fill(contact.title);
    await page.getByLabel("What do you want?").fill(contact.request_note);
    await page.getByLabel("I agree to be contacted about this request.").check();
    await shot("19b-enquiry-form-filled");
    await page.getByRole("button", { name: "Submit request" }).click();
    await page.getByText(/Received\.|could not be submitted/).waitFor({ timeout: 20000 });
    await page.waitForTimeout(600);
    await shot("20-enquiry-submitted");
    break;
  }
  default:
    console.error(`Unknown step ${step}`);
    process.exitCode = 1;
}

await context.storageState({ path: STATE });
await browser.close();
