// Full-page screenshot of one or more routes on the jury stack.
//   node jury-demo/scripts/shoot.mjs <out-dir> <route> [route...]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "..", "..", "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const WEB = process.env.JURY_WEB ?? "http://localhost:3020";
const EMAIL = process.env.JURY_EMAIL ?? "admin@northstar.demo";
const [outDir, ...routes] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
await page.goto(`${WEB}/login`);
await page.getByLabel("Email").fill(EMAIL);
await page.getByLabel("Password").fill("Agrarian!Demo1");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"));
for (const route of routes) {
  await page.goto(`${WEB}${route}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1000);
  const name = route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-").slice(0, 60) || "home";
  await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: true });
  console.log(join(outDir, `${name}.png`));
}
await browser.close();
