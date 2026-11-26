// Read-only final check before the jury. Opens every presentation page on the jury stack
// (3020) and on the social copy (3030), confirms the expected text, that images load and that
// the Reel and both recordings play. The only button pressed is "Sign in".
//   node jury-demo/scripts/verify-final.mjs
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const demo = join(here, "..");
const require = createRequire(join(demo, "..", "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const JURY = "http://localhost:3020";
const SOCIAL = "http://localhost:3030";
const SOCIAL_API = "http://localhost:8032";
const EMAIL = "admin@northstar.demo";
const PASSWORD = process.env.JURY_PASSWORD ?? "Agrarian!Demo1";
const OUT = join(demo, "screenshots", "final-check");
const SOCIAL_SESSION = join(tmpdir(), "social-demo", "session.json");
const ids = JSON.parse(readFileSync(join(here, "social-recording.json"), "utf8"));
const state = JSON.parse(readFileSync(join(demo, "fixtures", "northstar_state.json"), "utf8"));

const juryPages = [
  ["/", "jury-01-command-centre", [/northstar digital services/i, /18,42,000/]],
  ["/flow", "jury-02-revenue-journey", [/plan/i]],
  ["/strategy", "jury-03-revenue-strategy", [/Mid-market logistics/i]],
  ["/icps", "jury-04-icps", [/logistics/i]],
  ["/market", "jury-05-market-overview", [/rules-v1/i]],
  [`/market/${state.markets[0]}`, "jury-06-market-detail", [/Deterministic/i]],
  ["/growth", "jury-07-growth", [/fixture/i]],
  ["/growth/brand", "jury-08-growth-brand", [/Facts/]],
  ["/growth/accounts", "jury-09-growth-accounts", [/Fixture/i]],
  ["/growth/calendar", "jury-10-growth-calendar", [/scheduled/i]],
  ["/growth/studio", "jury-11-growth-studio", [/Deterministic/]],
  ["/growth/performance", "jury-12-growth-performance", [/Unavailable/]],
  ["/acquisition", "jury-13-acquisition", [/kavya\.rao@bluepeak-logistics\.example/i]],
  ["/leads", "jury-14-leads", [/Kavya Rao/]],
  [`/leads/${state.lead_id}`, "jury-15-lead-kavya", [/Kavya Rao/]],
  ["/automation/approvals", "jury-16-decision-inbox", [/Acknowledge kavya\.rao@bluepeak-logistics\.example/i]],
  ["/automation/runs", "jury-17-execution-centre", [/mock/i]],
  ["/policies", "jury-18-policies", [/score/i]],
  ["/pipeline", "jury-19-pipeline", [/Bluepeak Logistics - Managed Cloud Operations/]],
  [`/opportunities/${state.opportunity_id}`, "jury-20-opportunity", [/Bluepeak/]],
  ["/deals", "jury-21-deal-risk", [/rules-v1/i]],
  ["/tasks", "jury-22-work-queue", [/Onboard Managed Cloud Operations/]],
  ["/commercial", "jury-23-quotes", [/Managed Cloud Operations/]],
  [`/commercial/quotes/${state.quote_id}`, "jury-24-quote", [/25,22,250|2522250/]],
  [`/customers/${state.close_won.customer_id}`, "jury-25-customer", [/Bluepeak Logistics/]],
  ["/onboarding", "jury-26-onboarding", [/Bluepeak Logistics/]],
  ["/intelligence", "jury-27-ai-research", [/research/i]],
  ["/models", "jury-28-models", [/DATA_COLLECTION|data collection/i]],
  ["/admin/integrations", "jury-29-connections", [/mock/i]],
  ["/admin/audit", "jury-30-audit", [/close_won|auth\.login/i]],
  ["/admin/users", "jury-31-people", [/Neel Joshi/]],
];

const socialPages = [
  ["/growth", "social-01-command-centre", [/northstar/i]],
  ["/growth/accounts", "social-02-accounts", [/Northstar Digital Services — Facebook/, /Northstar Digital Services — Instagram Professional/]],
  ["/growth/brand", "social-03-brand", [/#0B1F3A/i]],
  ["/growth/calendar", "social-04-strategy-calendar", [/version 2/i, /Calendar \(/]],
  ["/growth/studio", "social-05-studio", [/Deterministic/]],
  ["/growth/performance", "social-06-performance", [/Unavailable/]],
  ["/campaigns", "social-07-campaigns", [/Business Automation Campaign/]],
  [`/campaigns/${ids.campaign_id}`, "social-08-campaign-detail", [/Not authorization to spend/i, /Ads stay outside this demonstration/]],
  [`/leads/${ids.lead_id}`, "social-09-lead-meera", [/Meera Iyer/, /social_post/]],
];

const localVideos = [
  ["recording/jury-walkthrough.mp4", 600],
  ["recording/social-media-and-ads-demo.mp4", 350],
  ["social-media-assets/instagram-reel.mp4", 0],
  ["screenshots/creatives/instagram-reel-approved-1080x1920.mp4", 0],
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const results = [];

async function imageStats(page) {
  for (let y = 0; y < 6000; y += 700) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(1200);
  const stats = await page.evaluate(() => {
    const images = [...document.images];
    return {
      total: images.length,
      loaded: images.filter((img) => img.complete && img.naturalWidth > 0).length,
      broken: images.filter((img) => img.complete && img.naturalWidth === 0).length,
    };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  return stats;
}

async function checkPages(context, base, pages) {
  const page = await context.newPage();
  let current = "";
  const apiErrors = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400) apiErrors.push({ page: current, status: response.status(), url: response.url() });
  });
  page.on("pageerror", (error) => apiErrors.push({ page: current, status: "pageerror", url: String(error).slice(0, 200) }));
  for (const [path, name, expected] of pages) {
    current = path;
    let status = "ok";
    let images = null;
    const missing = [];
    try {
      await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(800);
      const text = await page.locator("body").innerText();
      if (/Application error|Unhandled Runtime Error|Internal Server Error|Something went wrong/i.test(text)) status = "error-text";
      if (new URL(page.url()).pathname.startsWith("/login")) status = "signed-out";
      for (const pattern of expected) if (!pattern.test(text)) missing.push(String(pattern));
      images = await imageStats(page);
      await page.screenshot({ path: join(OUT, `${name}.png`) });
    } catch (error) {
      status = `exception: ${String(error).slice(0, 160)}`;
    }
    const errors = apiErrors.filter((row) => row.page === path);
    results.push({ app: base, path, status, missing, images, apiErrors: errors.length });
  }
  await page.close();
  return apiErrors;
}

async function signIn(context, base) {
  const page = await context.newPage();
  await page.goto(`${base}/growth`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  if (new URL(page.url()).pathname.startsWith("/login")) {
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30000 });
  }
  await page.close();
}

// 1. Jury stack (fresh sign-in, nothing stored).
const jury = await browser.newContext({ viewport: { width: 1600, height: 900 } });
await signIn(jury, JURY);
const juryProblems = await checkPages(jury, JURY, juryPages);
await jury.close();

// 2. Social copy (reuses the rehearsal session when present).
const social = await browser.newContext({ viewport: { width: 1600, height: 900 }, ...(existsSync(SOCIAL_SESSION) ? { storageState: SOCIAL_SESSION } : {}) });
await signIn(social, SOCIAL);
const socialProblems = await checkPages(social, SOCIAL, socialPages);
await social.storageState({ path: SOCIAL_SESSION }).catch(() => {});

// 3. Creatives served by the copy's media endpoint, including the Reel.
const login = await fetch(`${SOCIAL_API}/api/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
}).then((response) => response.json());
const reel = await fetch(`${SOCIAL_API}/api/v1/social-growth/creatives/${ids.reel_creative}`, {
  headers: { authorization: `Bearer ${login.data.access_token}` },
}).then((response) => response.json());
const reelUrl = reel.data.assets.find((asset) => asset.role === "reel")?.preview_url;
const viewer = await social.newPage();
const images = [ids.facebook_image, ids.instagram_image, ...ids.carousel];
await viewer.setContent(
  `<html><body style="background:#0b1020">${images.map((url) => `<img src="${url}" style="height:300px">`).join("")}` +
    `<video src="${reelUrl}" muted autoplay playsinline style="height:400px"></video></body></html>`,
);
await viewer.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 30000 }).catch(() => {});
await viewer.waitForTimeout(3500);
const media = await viewer.evaluate(() => ({
  images: [...document.images].map((img) => `${img.naturalWidth}x${img.naturalHeight}`),
  reel: (() => {
    const video = document.querySelector("video");
    return { size: `${video.videoWidth}x${video.videoHeight}`, currentTime: Number(video.currentTime.toFixed(2)), duration: video.duration };
  })(),
}));
await viewer.screenshot({ path: join(OUT, "social-10-media-endpoint.png") });
await social.close();

// 4. Local video files: start playback, and for recordings seek near the end.
const player = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const videos = [];
for (const [file, seek] of localVideos) {
  const page = await player.newPage();
  await page.goto(pathToFileURL(join(demo, file)).href);
  const video = page.locator("video");
  await video.waitFor({ timeout: 15000 });
  const result = await video.evaluate(async (element, at) => {
    element.muted = true;
    if (at) element.currentTime = at;
    await element.play();
    const start = element.currentTime;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return { size: `${element.videoWidth}x${element.videoHeight}`, duration: Number(element.duration.toFixed(2)), start: Number(start.toFixed(2)), after: Number(element.currentTime.toFixed(2)) };
  }, seek);
  videos.push({ file, ...result, plays: result.after - result.start > 1.5 });
  await page.close();
}
await player.close();
await browser.close();

const report = { checked_at: new Date().toISOString(), pages: results, problems: [...juryProblems, ...socialProblems], media, reelUrl: Boolean(reelUrl), videos };
writeFileSync(join(OUT, "results.json"), JSON.stringify(report, null, 2));
for (const row of results) {
  const imgs = row.images ? `img ${row.images.loaded}/${row.images.total} broken ${row.images.broken}` : "";
  console.log(`${row.status.padEnd(10)} api-err ${String(row.apiErrors).padStart(2)}  ${imgs.padEnd(22)} ${row.app.slice(-4)}${row.path}${row.missing.length ? `  MISSING ${row.missing.join(" ")}` : ""}`);
}
console.log(`media endpoint images: ${media.images.join(", ")}`);
console.log(`reel from media endpoint: ${JSON.stringify(media.reel)}`);
for (const row of videos) console.log(`video ${row.plays ? "PLAYS" : "STALLED"} ${row.file} ${row.size} ${row.duration}s (${row.start}s -> ${row.after}s)`);
console.log(`problems: ${report.problems.length}; report ${join(OUT, "results.json")}`);
