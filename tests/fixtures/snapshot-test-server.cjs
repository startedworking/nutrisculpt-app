const { createServer } = require("node:http");
const { neonConfig } = require("@neondatabase/serverless");
const next = require("next");

// Start the existing production build in a private process. The browser
// intercepts admin data. Simulate the Neon HTTP response and forwarding sink
// without contacting a database or webhook.
const sqlUrl = neonConfig.fetchEndpoint(new URL(process.env.DATABASE_URL).hostname, 443, {});
const empty = { fields: [], rows: [] };
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (resource, options) => {
  const url = new URL(resource instanceof Request ? resource.url : resource);
  if (url.href === sqlUrl) {
    const { queries, query } = JSON.parse(options?.body ?? await resource.text());
    if (/^\s*SELECT a\.attachment, e\.submitted_at/.test(query)) return Response.json(empty);
    if (/\bFROM enquiries\b/.test(query)) {
      throw new TypeError("synthetic private connection detail", { cause: { code: "ENOTFOUND" } });
    }
    if (!queries) throw new Error("Unexpected query in the Snapshot browser fixture.");
    return Response.json({
      results: queries.map(({ query, params }) => /INSERT INTO enquiries\b/.test(query) ? {
        fields: [
          { name: "outcome", dataTypeID: 25 },
          { name: "enquiry", dataTypeID: 3802 },
        ],
        rows: [["created", JSON.stringify({ id: params[5], status: "new" })]],
      } : empty),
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
  server.listen(0, "127.0.0.1", () => process.send({ port: server.address().port }));
}).catch(() => {
  process.send({ error: "Could not start the isolated production build." }, () => process.exit(1));
});
