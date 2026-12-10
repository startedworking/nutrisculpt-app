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
    return Response.json({
      results: queries.map(({ query, params }) => {
        if (!/INSERT INTO enquiries\b/.test(query)) return empty;
        const enquiry = {
          id: params[5], full_name: params[6], status: "new",
          selected_service_category: params[10], source: params[17],
        };
        syntheticEnquiries.set(enquiry.id, enquiry);
        process.send({ persisted: { id: enquiry.id, category: enquiry.selected_service_category, source: enquiry.source } });
        return {
          fields: [{ name: "outcome", dataTypeID: 25 }, { name: "enquiry", dataTypeID: 3802 }],
          rows: [["created", JSON.stringify(enquiry)]],
        };
      }),
    });
  }
  if (url.href === process.env.GOOGLE_APPS_SCRIPT_URL) {
    process.send({ forwarded: JSON.parse(options?.body ?? await resource.text()) });
    return new Response("synthetic-forwarded");
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("Network access is disabled in the Snapshot browser fixture.");
  }
  return nativeFetch(resource, { ...options, redirect: "error" });
};

const app = next({ dev: false, hostname: "127.0.0.1", quiet: true });
const server = createServer(app.getRequestHandler());

async function stop() {
  if (server.listening) {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  await app.close();
  process.exit(0);
}

process.once("disconnect", stop);
app.prepare().then(() => {
  // Next expands dollar signs while loading dotenv files. Keep the synthetic
  // hash supplied by the test worker in its original PBKDF2 format.
  process.env.ADMIN_PASSWORD_HASH = fixturePasswordHash;
  server.listen(0, "127.0.0.1", () => process.send({ port: server.address().port }));
}).catch(() => {
  process.send({ error: "Could not start the isolated production build." }, () => process.exit(1));
});
