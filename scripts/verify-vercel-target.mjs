// Only Vercel's build command invokes this. No database connection or secret output.
function matchesTarget(value, pooled) {
  try {
    const url = new URL(value);
    const endpoint = "ep-bold-bonus-a1l2h7cc" + (pooled ? "-pooler" : "");
    if (!["postgres:", "postgresql:"].includes(url.protocol) ||
        url.hostname !== endpoint + ".ap-southeast-1.aws.neon.tech" ||
        (url.port && url.port !== "5432") || url.pathname !== "/neondb" ||
        url.username !== "neondb_owner" || !url.password || url.hash) return false;

    // Reject alternate routing parameters, including encoded or duplicate keys.
    const allowed = new Map([
      ["sslmode", ["require", "verify-ca", "verify-full"]],
      ["channel_binding", ["prefer", "require"]],
      ["connect_timeout", null],
      ["application_name", null]
    ]);
    for (const [key, setting] of url.searchParams) {
      if (!allowed.has(key) || (allowed.get(key) && !allowed.get(key).includes(setting))) return false;
      allowed.delete(key);
    }
    return true;
  } catch {
    // URL parsing errors may include the entire connection string.
    return false;
  }
}

const environment = process.env.VERCEL_ENV;
if (environment === "production") {
  for (const key of ["DATABASE_URL", "DATABASE_URL_POOLED"]) {
    if (!matchesTarget(process.env[key], key === "DATABASE_URL_POOLED")) {
      console.error(key + " failed production target validation. Check the Neon connection settings.");
      process.exit(1);
    }
  }
  console.info("Both production Neon targets matched.");
} else if (environment !== "preview" && environment !== "development") {
  console.error("Missing or unknown VERCEL_ENV. Check Vercel system environment variables.");
  process.exit(1);
}
