import { getSql } from "./db.js";
import { validatePublicOrigin } from "./public-origin.mjs";

export function validMailbox(value) {
  if (typeof value !== "string" || value.length > 254 || value.includes("..")) return false;
  const [local] = value.split("@");
  return local.length <= 64 && !local.startsWith(".") && !local.endsWith(".") &&
    /^[a-z0-9._%+-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value);
}

export function mailAvailable() {
  return process.env.ADMIN_AUTH_MODE === "database" && process.env.ADMIN_MAIL_ENABLED === "true" &&
    !!validatePublicOrigin(process.env.ADMIN_MAIL_ORIGIN) && validMailbox(process.env.ADMIN_MAIL_FROM) &&
    !!(process.env.ADMIN_GMAIL_CLIENT_ID && process.env.ADMIN_GMAIL_CLIENT_SECRET && process.env.ADMIN_GMAIL_REFRESH_TOKEN);
}

const events = {
  login: "Password sign-in",
  app: "Authenticator sign-in",
  recovery: "Recovery code used to sign in",
  failures: "Five unsuccessful sign-in attempts within 15 minutes",
  password: "Admin password changed",
  reset: "Admin password reset",
  enabled: "Authenticator enabled",
  replaced: "Authenticator replaced",
  disabled: "Authenticator disabled",
  verified: "Recovery email verified",
  email: "Admin email changed",
};

async function post(url, body, headers = {}) {
  const result = await fetch(url, {
    method: "POST", body, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
  });
  if (!result.ok) throw new Error("Mail unavailable");
  return result.json();
}

// Fixed Google endpoints. The sender must authorize only the gmail.send scope.
// Never log links, mailbox addresses, OAuth responses or provider errors.
export async function sendMail(to, subject, message) {
  if (!mailAvailable() || !validMailbox(to)) return false;
  try {
    const oauth = await post("https://oauth2.googleapis.com/token", new URLSearchParams({
      client_id: process.env.ADMIN_GMAIL_CLIENT_ID,
      client_secret: process.env.ADMIN_GMAIL_CLIENT_SECRET,
      refresh_token: process.env.ADMIN_GMAIL_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }));
    if (!oauth?.access_token) throw new Error();
    const text = [
      `From: NutriSculpt <${process.env.ADMIN_MAIL_FROM}>`, `To: ${to}`,
      `Subject: NutriSculpt - ${subject}`, "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
      Buffer.from(message, "utf8").toString("base64").match(/.{1,76}/g).join("\r\n"),
    ].join("\r\n");
    const result = await post("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      JSON.stringify({ raw: Buffer.from(text).toString("base64url") }),
      { Authorization: "Bearer " + oauth.access_token, "Content-Type": "application/json" });
    if (!result?.id) throw new Error();
    return true;
  } catch {
    try {
      const sql = getSql();
      await sql`UPDATE public.admin_account SET last_mail_error = now() WHERE singleton`;
    } catch { /* Delivery must never undo a completed security change. */ }
    return false;
  }
}

export function sendLink(to, kind, token, target = "") {
  const subject = {
    reset: "Reset your password", verify: "Verify your recovery address",
    current: "Approve a change to your admin email", next: "Confirm your new admin email",
  }[kind];
  const origin = validatePublicOrigin(process.env.ADMIN_MAIL_ORIGIN);
  const link = `${origin}/admin/confirm#${kind}.${token}`;
  const detail = kind === "current" ? `\nRequested new address: ${target}\nBoth addresses must approve this change.\n` : "";
  return sendMail(to, subject,
    `${subject}\n${detail}\nOpen this link and confirm within 15 minutes.\n\n${link}\n\nIf you did not request this, do not share or approve the link. Review your account security.\n\nNutriSculpt Admin`);
}

// Keep only the latest 12 events. No device identifiers, IP addresses or submitted email addresses.
export async function recordEvent(kind, previousEmail) {
  if (process.env.ADMIN_AUTH_MODE !== "database" || !Object.hasOwn(events, kind)) return;
  try {
    const sql = getSql();
    const description = events[kind];
    const [owner] = await sql`
      UPDATE public.admin_account SET activity =
        jsonb_build_array(jsonb_build_object('event', ${description}::text, 'at', now())) ||
        CASE WHEN jsonb_array_length(activity) >= 12 THEN activity - 11 ELSE activity END
      WHERE singleton AND email IS NOT NULL
      RETURNING email, email_verified_at`;
    if (!owner?.email_verified_at || kind === "login" || kind === "app") return;
    const text = `${description}.\n\n${new Date().toUTCString()}\n\nIf this was unexpected, open NutriSculpt directly and review your account. Never share passwords, verification links or recovery codes.`;
    await Promise.all([...new Set([owner.email, previousEmail].filter(Boolean))].map(to => sendMail(to, description, text)));
  } catch { /* Activity and alerts are best effort. */ }
}

export async function recordFailure() {
  try {
    const sql = getSql();
    const [row] = await sql`
      UPDATE public.admin_account SET
        failure_count = CASE WHEN failure_window > now() - interval '15 minutes' THEN failure_count + 1 ELSE 1 END,
        failure_window = CASE WHEN failure_window > now() - interval '15 minutes' THEN failure_window ELSE now() END
      WHERE singleton AND email IS NOT NULL RETURNING failure_count`;
    if (Number(row?.failure_count) === 5) await recordEvent("failures");
  } catch { /* Do not disclose storage availability to the caller. */ }
}
