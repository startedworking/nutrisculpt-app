import { expect, test } from "@playwright/test";
import { productionOrigin } from "../lib/public-origin.mjs";
import { SERVICE_CATEGORIES } from "../constants/services";

const origin = productionOrigin(process.env);
const legal = ["/privacy-policy", "/terms", "/disclaimer"];
const routes = [
  "/", "/bmi", "/calories", "/macros", "/one-rm", "/ideal-weight", "/water-intake", "/heart-rate",
  "/transformation", "/expert-connect", ...legal, ...SERVICE_CATEGORIES.map(({ slug }) => "/services/category/" + slug),
];

test("Launch 3 public metadata, sitemap and robots agree", async ({ page, request }) => {
  test.setTimeout(120_000);
  const sitemap = await request.get("/sitemap.xml");
  const robots = await request.get("/robots.txt");
  expect(sitemap.ok() && robots.ok()).toBeTruthy();
  const xml = await sitemap.text();
  expect(xml).toContain("<urlset");
  expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort())
    .toEqual(origin ? routes.map(route => origin + route).sort() : []);
  const directives = await robots.text();
  if (origin) {
    expect(directives).toContain("Sitemap: " + origin + "/sitemap.xml");
    expect(directives).toContain("Disallow: /admin");
    expect(directives).toContain("Disallow: /api/");
  } else {
    expect(directives).not.toContain("Sitemap:");
    expect(directives).toMatch(/^Disallow: \/$/m);
  }

  for (const route of routes) {
    const response = await page.goto(route + "?source=fixture");
    expect(response?.status(), route).toBe(200);
    const canonical = page.locator('link[rel="canonical"]');
    const social = page.locator('meta[property="og:url"]');
    await expect(canonical, route).toHaveCount(origin ? 1 : 0);
    await expect(social, route).toHaveCount(origin ? 1 : 0);
    const indexing = page.locator('meta[name="robots"]');
    await expect(indexing).toHaveAttribute("content", origin ? /^index, follow$/ : /noindex/);
    if (origin) {
      for (const href of [await canonical.getAttribute("href"), await social.getAttribute("content")]) {
        expect(new URL(href!).href).toBe(origin + route);
      }
    }
    const entities = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes =>
      nodes.map(node => JSON.parse(node.textContent!)));
    expect(entities.filter(item => item["@type"] === "WebSite")).toHaveLength(1);
    for (const item of entities) {
      expect(item.publisher["@type"]).toBe("Person");
      expect(item.publisher.url).toBe(origin ?? undefined);
      expect(item.url).toBe(origin ? item["@type"] === "WebSite" ? origin : origin + route : undefined);
    }
  }
});

test("Launch 3 admin, private endpoints and missing pages cannot advertise a public canonical", async ({ page, request }) => {
  for (const path of ["/admin/login", "/admin/enquiries", "/services/category/no-such-service", "/missing-fixture"]) {
    const response = await page.goto(path);
    if (path.startsWith("/admin/")) expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    if (path === "/missing-fixture") expect(response?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0);
    await expect(page.locator('meta[name="robots"][content^="index"], link[rel="canonical"], meta[property="og:url"]')).toHaveCount(0);
  }
  for (const url of ["/api/admin/login", "/api/expert-connect"]) {
    const res = await request.fetch(url, { method: "OPTIONS" });
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
  }
});

test("Launch 3 readable legal pages and guardian guidance have no optional analytics", async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 360, height: 810 } : { width: 1280, height: 900 });
  await page.addInitScript(dark => localStorage.setItem("darkMode", String(dark)), isMobile);
  const tracking: string[] = [];
  page.on("request", req => {
    const path = new URL(req.url()).pathname;
    if (/\/_vercel\/(?:insights|speed-insights)|\/analytics\//.test(path)) tracking.push(path);
  });
  for (const path of [...legal, "/expert-connect"]) {
    await page.goto(path);
    await expect(page.getByLabel(isMobile ? "Switch to light mode" : "Switch to dark mode")).toBeVisible();
    if (path === "/expert-connect") {
      await expect(page.locator("#ageGroup")).toHaveValue("");
      await expect(page.getByText(/A parent or lawful guardian must submit/)).toBeVisible();
      await expect(page.locator("#privacyConsent")).not.toBeChecked();
      await expect(page.locator("#enquiry-privacy-link")).toHaveAttribute("href", "/privacy-policy");
      await expect(page.locator("#under18Guardian")).toHaveCount(0);
    } else {
      const article = page.getByRole("article");
      await expect(article.locator("h1")).toHaveCount(1);
      await expect(article).not.toContainText(/owner action|placeholder|draft|pending approval|registered office/i);
      await expect(article.locator("time")).toBeVisible();
      if (path === "/privacy-policy") {
        for (const phrase of [/three calendar months/i, /30 days in Trash/i, /time zone/i, /how you heard/i,
          /cannot verify age or guardianship/i, /session storage/i, /access, correction or deletion/i]) {
          await expect(article).toContainText(phrase);
        }
        await expect(article.locator('a[href^="mailto:"]')).toHaveCount(2);
      }
      if (path === "/terms") await expect(article).toContainText(/consumer rights/);
      if (path === "/disclaimer") await expect(article).toContainText(/prescribed fluid limits/);
      await page.evaluate(() => { document.documentElement.style.fontSize = "125%"; });
    }
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBe(0);
    await expect(page.locator('script[src*="/_vercel/insights"]')).toHaveCount(0);
  }
  expect(tracking).toEqual([]);
});
