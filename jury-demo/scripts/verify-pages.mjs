// Signs in to the jury stack and opens every page used in the walkthrough.
// Records HTTP 4xx/5xx API responses, page errors, and a desktop screenshot per page.
//   node jury-demo/scripts/verify-pages.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const require = createRequire(join(root, "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const WEB = process.env.JURY_WEB ?? "http://localhost:3020";
const EMAIL = process.env.JURY_EMAIL ?? "admin@northstar.demo";
const PASSWORD = "Agrarian!Demo1";
const OUT = join(here, "..", "screenshots", "verify");
const state = JSON.parse(readFileSync(join(here, "..", "fixtures", "northstar_state.json"), "utf8"));
const customerId = state.close_won?.customer_id;

const pages = [
  ["/", "command-centre"],
  ["/flow", "revenue-journey"],
  ["/intelligence", "ai-research"],
  ["/strategy", "revenue-strategy"],
  ["/icps", "icps"],
  ["/market", "market-overview"],
  [`/market/${state.markets?.[0]}`, "market-detail"],
  ["/market/signals", "market-signals"],
  ["/campaigns", "campaigns"],
  ["/acquisition", "inbound-acquisition"],
  ["/growth", "growth-command-center"],
  ["/growth/brand", "growth-brand"],
  ["/growth/accounts", "growth-accounts"],
  ["/growth/calendar", "growth-calendar"],
  ["/growth/studio", "growth-studio"],
  ["/growth/performance", "growth-performance"],
  ["/growth/acceptance", "growth-acceptance"],
  ["/leads", "leads"],
  [`/leads/${state.lead_id}`, "lead-detail"],
  ["/accounts", "accounts"],
  [`/accounts/${state.bluepeak_account_id}`, "account-detail"],
  ["/contacts", "contacts"],
  ["/pipeline", "pipeline"],
  [`/opportunities/${state.opportunity_id}`, "opportunity-detail"],
  [`/opportunities/${state.pipeline?.[1]?.opportunity_id}`, "opportunity-open"],
  ["/deals", "deal-risk"],
  ["/tasks", "work-queue"],
  ["/commercial", "quotes"],
  [`/commercial/quotes/${state.quote_id}`, "quote-detail"],
  ["/commercial/proposal", "proposal"],
  ["/customers", "customers"],
  [`/customers/${customerId}`, "customer-detail"],
  ["/onboarding", "onboarding"],
  ["/success", "success"],
  ["/automation/runs", "execution-centre"],
  ["/automation/approvals", "decision-inbox"],
  ["/playbooks", "playbooks"],
  ["/policies", "policies"],
  ["/forecast", "forecast"],
  ["/insights/attribution", "attribution"],
  ["/insights/automation", "automation-performance"],
  ["/knowledge", "knowledge"],
  ["/models", "models"],
  ["/admin/integrations", "integrations"],
  ["/admin/users", "users"],
  ["/admin/audit", "audit"],
  ["/admin/pilot", "readiness"],
  ["/security", "security"],
  ["/settings/company", "company"],
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await context.newPage();
const problems = [];
let current = "";
page.on("response", (response) => {
  const url = response.url();
  if (url.includes("/api/") && response.status() >= 400) problems.push({ page: current, status: response.status(), url });
});
page.on("pageerror", (error) => problems.push({ page: current, status: "pageerror", url: String(error).slice(0, 300) }));

await page.goto(`${WEB}/login`);
await page.getByLabel("Email").fill(EMAIL);
await page.getByLabel("Password").fill(PASSWORD);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });

const results = [];
for (const [path, name] of pages) {
  current = path;
  const started = Date.now();
  let status = "ok";
  try {
    await page.goto(`${WEB}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    const text = await page.locator("body").innerText();
    if (/Application error|Unhandled Runtime Error|Internal Server Error|Something went wrong/i.test(text)) status = "error-text";
    if (/permission|not allowed|forbidden/i.test(text) && /denied|forbidden|not allowed/i.test(text)) status = status === "ok" ? "permission-text" : status;
    await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  } catch (error) {
    status = `exception: ${String(error).slice(0, 160)}`;
  }
  results.push({ path, name, status, ms: Date.now() - started, apiErrors: problems.filter((row) => row.page === path).length });
}

await browser.close();
writeFileSync(join(OUT, "results.json"), JSON.stringify({ results, problems }, null, 2));
for (const row of results) console.log(`${row.status.padEnd(16)} ${String(row.apiErrors).padStart(2)} api-errors  ${row.ms}ms  ${row.path}`);
console.log(`\n${problems.length} API/page problems recorded in ${join(OUT, "results.json")}`);
