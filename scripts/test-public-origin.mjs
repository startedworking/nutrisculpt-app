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
