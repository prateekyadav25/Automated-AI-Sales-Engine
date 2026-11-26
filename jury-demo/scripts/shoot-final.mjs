// Numbered 1600x900 screenshots of the demo story, for slides and as a fallback.
//   node jury-demo/scripts/shoot-final.mjs [name-prefix]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "..", "..", "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const WEB = process.env.JURY_WEB ?? "http://localhost:3020";
const OUT = join(here, "..", "screenshots", "final");

const SHOTS = [
  { name: "01-command-centre", route: "/" },
  { name: "02-revenue-strategy", route: "/strategy" },
  { name: "03-revenue-journey", route: "/flow" },
  { name: "04-market-brief", route: "/market/e5d7de96-6490-499a-8cc0-6d4e65d7a93c" },
  { name: "05-growth-command-center", route: "/growth" },
  { name: "06-growth-calendar", route: "/growth/calendar", text: "Calendar (" },
  { name: "07-creative-studio-sensitive-term", route: "/growth/studio" },
  { name: "08-growth-performance", route: "/growth/performance" },
  { name: "09-inbound-acquisition", route: "/acquisition" },
  { name: "10-lead-assessment", route: "/leads/c60d3c2e-3c35-461f-9fcc-19eb5ed5f492" },
  { name: "11-lead-score", route: "/leads/c60d3c2e-3c35-461f-9fcc-19eb5ed5f492", text: "ICP fit", block: "center" },
  { name: "12-decision-inbox", route: "/automation/approvals" },
  { name: "13-opportunity-pipeline", route: "/pipeline" },
  { name: "14-opportunity-closed-won", route: "/opportunities/422283e5-b0ec-4e20-9756-a75b80cfadf2" },
  { name: "15-deal-risk", route: "/deals" },
  { name: "16-quote-accepted", route: "/commercial/quotes/fb5b0b2a-18f3-4ca0-b026-071dd5f5773a" },
  { name: "17-customer-onboarding", route: "/customers/dc5b0ae3-0bd1-4acb-888a-e54eae780e67" },
  { name: "18-model-governance", route: "/models" },
  { name: "19-connections-mock", route: "/admin/integrations" },
  { name: "20-audit-trail", route: "/admin/audit" },
  { name: "21-people-and-access", route: "/admin/users" },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
await page.goto(`${WEB}/login`);
await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
await page.getByLabel("Email").fill(process.env.JURY_EMAIL ?? "admin@northstar.demo");
await page.getByLabel("Password").fill(process.env.JURY_PASSWORD ?? "Agrarian!Demo1");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });

const only = process.argv[2];
for (const shot of SHOTS.filter((s) => !only || s.name.startsWith(only))) {
  await page.goto(`${WEB}${shot.route}`);
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  if (shot.text) {
    await page
      .getByText(shot.text, { exact: shot.exact ?? false })
      .first()
      .evaluate((node, block) => node.scrollIntoView({ block }), shot.block ?? "start");
    await page.waitForTimeout(600);
  }
  const path = join(OUT, `${shot.name}.png`);
  await page.screenshot({ path });
  console.log(path);
}
await browser.close();
