import test from "node:test";
import assert from "node:assert/strict";
import { pageIndexing, productionOrigin, robotsPolicy, sitemapEntries, validatePublicOrigin } from "../lib/public-origin.mjs";
import { calculatorShareLink } from "../lib/calculator-sharing.mjs";

const origin = "https://fitness.example.org";
const approved = { NODE_ENV: "production", NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN: origin };

test("Launch 3 rejects unsafe origins and cannot create share links from them", () => {
  for (const value of [
    null, undefined, "", [], "//fitness.example.org", "http://fitness.example.org", origin + ":443",
    origin + "/admin", origin + "#fragment", origin + "?id=1", "https://a@fitness.example.org",
    "https://127.1", "https://[::1]", "https://localhost", "https://intranet.local", "https://private.internal",
    "https://preview.vercel.app", "https://preview.netlify.app", "https://deploy.pages.dev", "https://a..org",
  ]) {
    assert.equal(validatePublicOrigin(value), null);
    assert.equal(calculatorShareLink(value, "bmi"), null);
  }
  assert.equal(validatePublicOrigin(" https://FITNESS.example.org/ "), origin);
});

test("Launch 3 unconfigured and preview builds omit destinations and indexing", () => {
  for (const env of [
    {}, { NODE_ENV: "production" }, { ...approved, NODE_ENV: "development" },
    { ...approved, VERCEL_ENV: "preview" }, { ...approved, VERCEL_TARGET_ENV: "staging" },
    { ...approved, CONTEXT: "deploy-preview" }, { ...approved, CONTEXT: "branch-deploy" },
    { NODE_ENV: "production", VERCEL_URL: "fitness.example.org", URL: origin },
  ]) {
    const base = productionOrigin(env);
    assert.equal(base, null);
    assert.deepEqual(pageIndexing(base, "/"), { url: undefined, alternates: null, robots: { index: false, follow: false } });
    assert.deepEqual(sitemapEntries(base, ["example"]), []);
    assert.deepEqual(robotsPolicy(base), { rules: { userAgent: "*", disallow: "/" } });
    assert.equal(calculatorShareLink(base, "bmi"), null);
  }
});

test("Launch 3 canonical, social, sitemap and sharing URLs use the same origin", () => {
  const base = productionOrigin(approved);
  assert.equal(base, origin);
  assert.equal(robotsPolicy(base).sitemap, origin + "/sitemap.xml");
  const pages = sitemapEntries(base, ["example"]);
  assert.equal(new Set(pages.map(p => p.url)).size, pages.length);
  for (const { url } of pages) {
    const path = new URL(url).pathname;
    assert.equal(url, origin + path);
    assert.doesNotMatch(path, /^\/(?:admin|api|_next)\b/);
    assert.deepEqual(pageIndexing(base, path), { url, alternates: { canonical: url }, robots: { index: true, follow: true } });
  }
  assert.equal(calculatorShareLink(base, "bmi"), origin + "/bmi");
  for (const invalid of [null, "//another.example.org", "/?source=personal", "/bmi#weight"]) {
    const metadata = pageIndexing(base, invalid);
    assert.equal(metadata.url, undefined);
    assert.equal(metadata.alternates, null);
    assert.equal(metadata.robots.index, false);
  }
});

const vercelHost = "nutrisculpt-app.vercel.app";
const vercelOrigin = "https://" + vercelHost;
const production = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  VERCEL_PROJECT_PRODUCTION_URL: vercelHost,
  NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN: vercelOrigin,
};

test("the configured Vercel production site uses one origin for indexing and sharing", () => {
  const base = productionOrigin(production);
  assert.equal(base, vercelOrigin);
  assert.equal(pageIndexing(base, "/").alternates.canonical, vercelOrigin + "/");
  assert.equal(pageIndexing(base, "/bmi").robots.index, true);
  assert.equal(calculatorShareLink(base, "bmi"), vercelOrigin + "/bmi");
  assert.equal(robotsPolicy(base).sitemap, vercelOrigin + "/sitemap.xml");
  assert.deepEqual(robotsPolicy(base).rules.disallow, ["/admin", "/api/"]);
  assert.ok(sitemapEntries(base, []).every(({ url }) => url.startsWith(vercelOrigin + "/")));
});

test("Vercel previews, absent settings and mismatched projects stay unindexed", () => {
  for (const overrides of [
    { VERCEL_ENV: "preview" }, { VERCEL_ENV: "development" }, { VERCEL_ENV: undefined },
    { VERCEL_TARGET_ENV: "staging" }, { NODE_ENV: "development" },
    { VERCEL_PROJECT_PRODUCTION_URL: undefined }, { VERCEL_PROJECT_PRODUCTION_URL: "nutrisculpt.vercel.app" },
    { NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN: undefined, VERCEL_URL: vercelHost },
  ]) {
    const base = productionOrigin({ ...production, ...overrides });
    assert.equal(base, null);
    assert.equal(pageIndexing(base, "/").robots.index, false);
    assert.equal(robotsPolicy(base).rules.disallow, "/");
    assert.deepEqual(sitemapEntries(base, []), []);
    assert.equal(calculatorShareLink(base, "bmi"), null);
  }
});

test("other Vercel projects and preview aliases cannot become site or share URLs", () => {
  for (const value of [
    "https://nutrisculpt.vercel.app", "https://nutrisculpt-app-git-dev-nutri-sculpt.vercel.app",
    "https://preview." + vercelHost, "http://" + vercelHost, vercelOrigin + ":443",
    vercelOrigin + "/bmi", vercelOrigin + "?source=home", vercelOrigin + "#fragment",
  ]) {
    assert.equal(validatePublicOrigin(value), null);
    assert.equal(productionOrigin({ ...production, NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN: value }), null);
    assert.equal(calculatorShareLink(value, "bmi"), null);
  }
});
