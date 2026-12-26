const { createServer } = require("node:http");
const { neonConfig } = require("@neondatabase/serverless");
const next = require("next");
const fixturePasswordHash = process.env.ADMIN_PASSWORD_HASH;

// Start the existing production build in a private process. The browser
// intercepts admin data. Simulate the Neon HTTP response and forwarding sink
// without contacting a database or webhook.
const sqlUrl = neonConfig.fetchEndpoint(new URL(process.env.DATABASE_URL).hostname, 443, {});
const empty = { fields: [], rows: [] };
const syntheticEnquiries = new Map([
  ["synthetic-recent-detail", { id: "synthetic-recent-detail", full_name: "Synthetic Recent Detail", status: "new" }],
]);
const submissions = new Map();
const submissionResult = (outcome, enquiry) => ({
  fields: [{ name: "outcome", dataTypeID: 25 }, { name: "enquiry", dataTypeID: 3802 }],
  rows: [[outcome, enquiry ? JSON.stringify(enquiry) : null]],
});
const enquiryInsertColumns = (query) => /INSERT INTO enquiries\s*\(([^)]*)\)/.exec(query)?.[1] ?? "";
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (resource, options) => {
  const url = new URL(resource instanceof Request ? resource.url : resource);
  if (url.href === sqlUrl) {
    const { queries, query, params } = JSON.parse(options?.body ?? await resource.text());
    if (/AS appointment_availability\b/.test(query)) {
      return Response.json({ fields: [{ name: "appointment_availability", dataTypeID: 25 }], rows: [["migration-required"]] });
    }
    if (/^\s*SELECT a\.attachment, e\.submitted_at/.test(query)) return Response.json(empty);
    if (/FROM enquiries WHERE id = \$1 AND deleted_at IS NULL LIMIT 1/.test(query) && syntheticEnquiries.has(params?.[0])) {
      const enquiry = syntheticEnquiries.get(params[0]);
      return Response.json({
        fields: Object.keys(enquiry).map((name) => ({ name, dataTypeID: 25 })),
        rows: [Object.values(enquiry)],
      });
    }
    if (/\bFROM enquiries\b/.test(query)) {
      throw new TypeError("synthetic private connection detail", { cause: { code: "ENOTFOUND" } });
    }
    if (!queries) throw new Error("Unexpected query in the Snapshot browser fixture.");
    if (queries.some(({ query, params }) => params?.[0] === "synthetic-pre-007" && /\bdiscovery_source\b/.test(enquiryInsertColumns(query)))) {
      return Response.json({ code: "42703", message: 'column "discovery_source" of relation "enquiries" does not exist' }, { status: 400 });
    }
    return Response.json({
      results: queries.map(({ query, params }) => {
        if (!/INSERT INTO enquiries\b/.test(query)) return empty;
        const [key, hash] = params;
        const prior = submissions.get(key);
        if (prior) {
          return prior.hash === hash
            ? submissionResult("replay", prior.enquiry)
            : submissionResult("conflict");
        }
        const insertColumns = enquiryInsertColumns(query);
        const hasClientZone = /\bclient_time_zone\b/.test(insertColumns);
        const hasDiscoverySource = /\bdiscovery_source\b/.test(insertColumns);
        const enquiry = {
          id: params[5], full_name: params[6], status: "new",
          selected_service_category: params[10], source: params[17],
          ...(hasClientZone && { client_time_zone: params.at(hasDiscoverySource ? -2 : -1) }),
          ...(hasDiscoverySource && { discovery_source: params.at(-1) }),
        };
        syntheticEnquiries.set(enquiry.id, enquiry);
        if (key) submissions.set(key, { hash, enquiry });
        process.send({ persisted: { id: enquiry.id, category: enquiry.selected_service_category, source: enquiry.source } });
        return submissionResult("created", enquiry);
      }),
    });
  }
  if (url.href === process.env.GOOGLE_APPS_SCRIPT_URL) {
    const forwarded = JSON.parse(options?.body ?? await resource.text());
    process.send({ forwarded });
    if (forwarded.email === "unavailable@example.invalid") throw new Error("synthetic delivery failure");
    if (forwarded.email === "rejected@example.invalid") return new Response("synthetic rejection", { status: 503 });
    return new Response("synthetic-forwarded");
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("Network access is disabled in the Snapshot browser fixture.");
  }
  return nativeFetch(resource, { ...options, redirect: "error" });
};

const server = createServer();
let app;

async function stop() {
  if (server.listening) {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  await app?.close();
  process.exit(0);
}

process.once("disconnect", stop);
async function start() {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const { port } = server.address();
  // Next normalizes loopback request URLs to localhost. Publish that origin
  // with the bound port so browser admin POSTs use the same origin.
  app = next({ dev: false, hostname: "localhost", port, quiet: true });
  await app.prepare();
  server.on("request", app.getRequestHandler());
  // Next expands dollar signs while loading dotenv files. Keep the synthetic
  // hash supplied by the test worker in its original PBKDF2 format.
  process.env.ADMIN_PASSWORD_HASH = fixturePasswordHash;
  process.send({ origin: `http://localhost:${port}` });
}

start().catch(() => {
  process.send({ error: "Could not start the isolated production build." }, () => process.exit(1));
});
