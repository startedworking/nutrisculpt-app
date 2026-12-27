const VERCEL_PRODUCTION_HOST = "nutrisculpt-app.vercel.app";

// Only an explicitly supplied public HTTPS origin can be used. Never derive one
// from request headers, a deployment URL, a query string or a return link.
export function validatePublicOrigin(value) {
  if (typeof value !== "string" || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(value.trim())) return null;
  try {
    const { hostname, origin } = new URL(value.trim());
    // Allow just this project's stable address, never arbitrary Vercel aliases.
    if (hostname === VERCEL_PRODUCTION_HOST) return origin;
    const publicHost = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
    const blocked = /(?:^|\.)(?:localhost|local|internal|localdomain|test|invalid|onion|lan|home|corp|vercel\.app|netlify\.app|pages\.dev|web\.app)$/i;
    if (hostname.length > 253 || !publicHost.test(hostname) || blocked.test(hostname)) return null;
    return origin;
  } catch {
    return null;
  }
}

// Resolve at build time so static metadata and client-side sharing agree.
// Other hosts must also scope the origin exclusively to production builds.
export function productionOrigin(env) {
  if (env.NODE_ENV !== "production") return null;
  if ([env.VERCEL_ENV, env.VERCEL_TARGET_ENV, env.CONTEXT].some(stage => stage != null && stage !== "production")) return null;
  const origin = validatePublicOrigin(env.NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN);
  // Vercel also exposes the production hostname during Preview builds.
  if (origin === "https://" + VERCEL_PRODUCTION_HOST &&
      (env.VERCEL_ENV !== "production" || env.VERCEL_PROJECT_PRODUCTION_URL !== VERCEL_PRODUCTION_HOST)) {
    return null;
  }
  return origin;
}

export function pageIndexing(origin, path) {
  const url = origin && typeof path === "string" && /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(path)
    ? origin + path
    : undefined;
  return {
    url,
    robots: { index: !!url, follow: !!url },
    alternates: url ? { canonical: url } : null,
  };
}

export function robotsPolicy(origin) {
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    sitemap: origin + "/sitemap.xml",
  };
}

export function sitemapEntries(origin, slugs) {
  if (!origin) return [];
  const paths = [
    "/", "/bmi", "/calories", "/macros", "/one-rm", "/ideal-weight", "/water-intake", "/heart-rate",
    "/transformation", "/expert-connect", "/privacy-policy", "/terms", "/disclaimer",
    ...slugs.map(slug => "/services/category/" + slug),
  ];
  return paths.map(path => ({ url: origin + path }));
}
