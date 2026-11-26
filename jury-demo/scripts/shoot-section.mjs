// Screenshots the viewport after scrolling a heading into view.
//   node jury-demo/scripts/shoot-section.mjs <out.png> <route> "<heading text>"
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "..", "..", "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const [out, route, heading] = process.argv.slice(2);
const WEB = process.env.JURY_WEB ?? "http://localhost:3020";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${WEB}/login`);
await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
await page.getByLabel("Email").fill(process.env.JURY_EMAIL ?? "admin@northstar.demo");
await page.getByLabel("Password").fill(process.env.JURY_PASSWORD ?? "Agrarian!Demo1");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
await page.goto(`${WEB}${route}`);
await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
await page.getByText(heading, { exact: false }).first().evaluate((node) => node.scrollIntoView({ block: "start" }));
await page.waitForTimeout(800);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
