import test, { after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mailAvailable, recordEvent, recordFailure, validMailbox } from "../lib/admin-mail.mjs";
import { requestVerification, confirmAddress, requestReset, resetPassword } from "../lib/admin-recovery.mjs";
import { URI } from "otpauth";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { __setSqlForTesting } from "../lib/db.js";
import { createSessionToken, hashPassword, requireAdmin, verifyAdminSession } from "../lib/admin-auth.js";
import { accountSession, loginAccount, manageAuthenticator, verifyLoginChallenge, revokeSession, updateAccount, validPasswordChange } from "../lib/admin-account.mjs";

// Run in a dedicated Node test process. No network, real credentials or live SQL.
// Set AS1_TEST_MODULES to a temporary npm prefix containing the optional PGlite test dependency.
const email = "owner@example.invalid";
const password = randomBytes(24).toString("hex");
const nextPassword = randomBytes(24).toString("hex");
const change = { action: "change-password", currentPassword: password, newPassword: nextPassword, confirmation: nextPassword };
const all = { action: "sign-out-all" };
const secret = randomBytes(32).toString("hex");
const legacyToken = createSessionToken(email, secret);
const hash = hashPassword(password);
const env = process.env;
delete env.DATABASE_URL;
delete env.DATABASE_URL_POOLED;
const fixture = { ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: hash, ADMIN_SESSION_SECRET: secret,
  ADMIN_AUTH_MODE: "database", ADMIN_BOOTSTRAP_ENABLED: "true" };
const request = (token) => new Request("https://offline.invalid", { headers: { cookie: "ns_admin_session=" + token } });
const offline = () => { throw new Error("simulated outage"); };
beforeEach(() => {
  Object.assign(env, fixture, { ADMIN_MAIL_ENABLED: "false", ADMIN_TOTP_KEY: randomBytes(32).toString("hex") });
  __setSqlForTesting(offline);
});

test("default mode accepts the current signed cookie and never accesses SQL", async () => {
  delete env.ADMIN_AUTH_MODE;
  assert.equal((await requireAdmin(request(legacyToken))).ok, true);
  assert.equal((await loginAccount(email, password)).status, 503);
});

test("database and unknown modes reject legacy cookies even with the same secret", async () => {
  assert.equal(await verifyAdminSession(legacyToken), null);
  env.ADMIN_AUTH_MODE = "invalid";
  assert.equal((await requireAdmin(request(legacyToken))).status, 503);
});

test("missing secret and storage failures cannot switch to legacy authentication", async () => {
  const token = "db1." + randomBytes(32).toString("base64url");
  assert.equal((await requireAdmin(request(token))).status, 503);
  delete env.ADMIN_SESSION_SECRET;
  assert.equal((await requireAdmin(request(token))).status, 503);
});

test("new password rules preserve spaces, reject mismatches and count Unicode characters", () => {
  const valid = (value) => validPasswordChange({ ...change, newPassword: value, confirmation: value });
  assert.ok(valid("🔥".repeat(15)));
  assert.ok(valid("  many words for this passphrase  "));
  for (const value of [password, "🔥".repeat(14), " ".repeat(15), "a".repeat(1025), null, 1]) assert.equal(valid(value), false);
  assert.equal(validPasswordChange({ ...change, confirmation: password }), false);
});

test("factor requests require an authenticated database session", async () => {
  assert.equal((await manageAuthenticator(legacyToken, 1, { action: "enable" })).status, 401);
  assert.equal((await verifyLoginChallenge("", "000000")).status, 400);
  delete env.ADMIN_AUTH_MODE;
  assert.equal((await verifyLoginChallenge("invalid", "000000")).status, 503);
});

test("email is opt-in and rejects header injection and recipient lists", () => {
  assert.equal(mailAvailable(), false);
  assert.equal(validMailbox(email), true);
  for (const input of [email + "\r\nBcc: other@example.invalid", email + "," + email, "bad..address@example.invalid"]) {
    assert.equal(validMailbox(input), false);
  }
});

if (env.AS1_TEST_MODULES) {
  const { PGlite } = createRequire(resolve(env.AS1_TEST_MODULES, "package.json"))("@electric-sql/pglite");
  const db = new PGlite();
  const migration = await readFile(new URL("../migrations/008_admin_account.sql", import.meta.url), "utf8");
  await db.exec(migration);
  await db.exec(await readFile(new URL("../migrations/009_admin_authenticator.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../migrations/010_admin_email.sql", import.meta.url), "utf8"));
  after(() => db.close());
  const sql = async (strings, ...args) => {
    const query = strings.reduce((text, part, i) => text + (i ? "$" + i : "") + part, "");
    return (await db.query(query, args)).rows;
  };
  const login = async (value = password) => {
    const result = await loginAccount(email, value);
    assert.equal(result.status, 200);
    return result.token;
  };
  const setup = async () => {
    __setSqlForTesting(sql);
    await db.exec(`TRUNCATE public.admin_sessions, public.admin_account;
      INSERT INTO public.admin_account DEFAULT VALUES;
      UPDATE public.admin_attempts SET attempts=0, started_at=now();`);
  };

  test("bootstrap requires the explicit flag, matching credentials and an existing pending row", async () => {
    await setup();
    delete env.ADMIN_BOOTSTRAP_ENABLED;
    assert.equal((await loginAccount(email, password)).status, 503);
    env.ADMIN_BOOTSTRAP_ENABLED = "true";
    assert.equal((await loginAccount("other@example.invalid", password)).status, 401);
    assert.equal((await loginAccount(email, nextPassword)).status, 401);
    assert.equal((await sql`SELECT email FROM public.admin_account`)[0].email, null);
    await db.exec("DELETE FROM public.admin_account");
    assert.equal((await loginAccount(email, password)).status, 503);
  });

  test("enrolment is single use, sessions are opaque and local sign-out only revokes one", async () => {
    await setup();
    const a = await login();
    delete env.ADMIN_BOOTSTRAP_ENABLED;
    delete env.ADMIN_PASSWORD_HASH;
    delete env.ADMIN_EMAIL;
    const b = await login();
    assert.ok(a !== b);
    assert.ok(!(JSON.stringify(await sql`SELECT * FROM public.admin_sessions`)).includes(a));
    await revokeSession(a);
    assert.equal(await accountSession(a), null);
    assert.equal((await accountSession(b)).sub, email);
    env.ADMIN_SESSION_SECRET = randomBytes(32).toString("hex");
    assert.equal(await accountSession(b), null);
  });

  test("password change verifies current password and revokes every session without an environment fallback", async () => {
    await setup();
    const a = await login(), b = await login();
    const { generation } = await accountSession(a);
    assert.equal(await updateAccount(a, generation, { ...change, currentPassword: "incorrect" }), 403);
    assert.equal(await updateAccount(a, generation, { ...change, confirmation: "" }), 400);
    assert.equal(await updateAccount(a, generation, change), 200);
    assert.equal(await accountSession(a), null);
    assert.equal(await accountSession(b), null);
    assert.equal(await updateAccount(b, generation, all), 401);
    assert.equal((await loginAccount(email, password)).status, 401);
    await login(nextPassword);
  });

  test("global sign-out, idle expiry and absolute expiry invalidate old sessions", async () => {
    await setup();
    const a = await login(), b = await login();
    const { generation } = await accountSession(a);
    assert.equal(await updateAccount(a, generation, all), 200);
    assert.equal(await accountSession(a), null);
    assert.equal(await accountSession(b), null);
    const c = await login();
    await db.exec("UPDATE public.admin_sessions SET last_seen_at=now()-interval '31 minutes'");
    assert.equal(await accountSession(c), null);
    const d = await login();
    await db.exec("UPDATE public.admin_sessions SET issued_at=now()-interval '8 hours'");
    assert.equal(await accountSession(d), null);
  });

  test("parallel attempts share a fixed window and the two budgets recover independently", async () => {
    await setup();
    const a = await login();
    const { generation } = await accountSession(a);
    await db.exec("UPDATE public.admin_attempts SET attempts=9 WHERE action='login'");
    const results = await Promise.all([loginAccount(email, password), loginAccount(email, password)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 429]);
    await db.exec("UPDATE public.admin_attempts SET attempts=5 WHERE action='password'");
    assert.equal(await updateAccount(a, generation, change), 429);
    await db.exec("UPDATE public.admin_attempts SET started_at=now()-interval '6 minutes'");
    await login();
    assert.equal(await updateAccount(a, generation, change), 200);
  });

  const manage = async (token, body) => {
    const session = await accountSession(token);
    return manageAuthenticator(token, session?.generation, body);
  };
  const begin = (token, action = "enable", code) => manage(token, { action, currentPassword: password, code });
  const otp = (pending, offset = 0) => URI.parse(pending.uri).generate({ timestamp: Date.now() + offset });
  const confirm = (token, pending, code) => manage(token, { action: "confirm", setup: pending.setup, saved: true, code });
  const challenge = async () => {
    const result = await loginAccount(email, password);
    assert.equal(result.status, 202);
    assert.ok(!result.token);
    return result.challenge;
  };
  const enrolled = async () => {
    await setup();
    const token = await login();
    const pending = await begin(token);
    assert.equal(pending.status, 200);
    const first = otp(pending, -27000);
    assert.equal((await confirm(token, pending, first)).status, 200);
    assert.equal(await accountSession(token), null);
    return { ...pending, first };
  };

  test("setup requires password, explicit saving, correct app and the initiating session", async () => {
    await setup();
    const a = await login(), b = await login();
    assert.equal((await manage(a, { action: "enable", currentPassword: "wrong" })).status, 403);
    const pending = await begin(a);
    assert.equal(new Set(pending.codes).size, 10);
    assert.ok(URI.parse(pending.uri).secret.base32 === pending.secret);
    assert.equal((await confirm(b, pending, otp(pending))).status, 409);
    assert.equal((await manage(a, { action: "confirm", setup: pending.setup, code: otp(pending) })).status, 400);
    assert.equal((await confirm(a, pending, "bad")).status, 403);
    assert.equal((await manage(a, { action: "cancel", setup: pending.setup })).status, 200);
    assert.equal((await confirm(a, pending, otp(pending))).status, 409);
    assert.equal((await accountSession(b)).enabled, 0);
    const expired = await begin(a);
    await db.exec("UPDATE public.admin_sessions SET setup_until=now()");
    assert.equal((await confirm(a, expired, otp(expired))).status, 409);
  });

  test("enrolled account stores no raw seed or codes, only issues a session after a fresh proof", async () => {
    const pending = await enrolled();
    const stored = JSON.stringify(await sql`SELECT totp_secret, recovery_hashes FROM public.admin_account`);
    assert.ok(!stored.includes(pending.secret) && pending.codes.every(code => !stored.includes(code.replaceAll("-", ""))));
    assert.equal((await sql`SELECT generation FROM public.admin_sessions`).length, 0);
    const id = await challenge();
    assert.equal((await verifyLoginChallenge(id, pending.first)).status, 403);
    const proof = otp(pending, 10000);
    const concurrent = await Promise.all([verifyLoginChallenge(id, proof), verifyLoginChallenge(id, proof)]);
    assert.equal(concurrent.filter(result => result.status === 200).length, 1);
    const { token } = concurrent.find(result => result.status === 200);
    assert.equal((await accountSession(token)).remaining, 10);
    assert.equal((await verifyLoginChallenge(await challenge(), proof)).status, 403);
    assert.equal(await updateAccount(token, (await accountSession(token)).generation, change), 403);
    assert.equal((await begin(token, "disable", proof)).status, 403);
  });

  test("a challenge expires, is replaced on a new login and is limited to five attempts", async () => {
    const pending = await enrolled();
    const old = await challenge(), id = await challenge();
    assert.equal((await verifyLoginChallenge(old, pending.codes[0])).status, 401);
    for (let i = 0; i < 5; i++) assert.equal((await verifyLoginChallenge(id, "bad")).status, 403);
    assert.equal((await verifyLoginChallenge(id, pending.codes[0])).status, 401);
    const expired = await challenge();
    await db.exec("UPDATE public.admin_account SET challenge_until=now()");
    assert.equal((await verifyLoginChallenge(expired, pending.codes[0])).status, 401);
    delete env.ADMIN_TOTP_KEY;
    await assert.rejects(challenge, /key unavailable/);
  });

  test("recovery is single-use, revokes other sessions and permits safe replacement", async () => {
    const pending = await enrolled();
    const before = await verifyLoginChallenge(await challenge(), otp(pending, 12000));
    assert.equal(before.status, 200);
    const recovered = await verifyLoginChallenge(await challenge(), pending.codes[0]);
    assert.equal(recovered.status, 200);
    assert.equal(await accountSession(before.token), null);
    const session = await accountSession(recovered.token);
    assert.equal(session.remaining, 9);
    assert.equal(session.recovered, 1);
    assert.equal((await verifyLoginChallenge(await challenge(), pending.codes[0])).status, 403);
    assert.equal((await begin(recovered.token, "disable")).status, 403);
    const next = await begin(recovered.token, "replace");
    assert.equal(next.status, 200);
    assert.equal((await confirm(recovered.token, next, otp(next))).status, 200);
    assert.equal(await accountSession(recovered.token), null);
    const id = await challenge();
    assert.equal((await verifyLoginChallenge(id, pending.codes[1])).status, 403);
    assert.equal((await verifyLoginChallenge(id, next.codes[0])).status, 200);
  });

  test("recovery grace expires and disabling requires a fresh factor, revoking pending logins", async () => {
    const pending = await enrolled();
    const { token } = await verifyLoginChallenge(await challenge(), pending.codes[2]);
    await db.exec("UPDATE public.admin_sessions SET recovered_at=now()-interval '11 minutes'");
    assert.equal((await begin(token, "replace")).status, 403);
    const id = await challenge();
    assert.equal((await begin(token, "disable", otp(pending, 10000))).status, 200);
    assert.equal((await verifyLoginChallenge(id, pending.codes[3])).status, 401);
    assert.equal(await accountSession(token), null);
    assert.equal((await accountSession(await login())).enabled, 0);
  });

  function mailbox(t, fail = false) {
    const messages = [];
    Object.assign(env, {
      ADMIN_MAIL_ENABLED: "true", ADMIN_MAIL_ORIGIN: "https://nutrisculpt-app.vercel.app",
      ADMIN_MAIL_FROM: "sender@example.invalid", ADMIN_GMAIL_CLIENT_ID: "offline",
      ADMIN_GMAIL_CLIENT_SECRET: randomBytes(12).toString("hex"), ADMIN_GMAIL_REFRESH_TOKEN: randomBytes(12).toString("hex"),
    });
    t.mock.method(globalThis, "fetch", async (url, options) => {
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "offline" });
      if (url !== "https://gmail.googleapis.com/gmail/v1/users/me/messages/send" || fail) throw new Error("offline");
      const raw = Buffer.from(JSON.parse(options.body).raw, "base64url").toString();
      const [headers, data] = raw.split("\r\n\r\n");
      const message = Buffer.from(data, "base64").toString();
      const link = message.match(/https:\/\/nutrisculpt-app\.vercel\.app\/admin\/confirm#(\w+)\.([\w-]{43})/);
      messages.push({ headers, kind: link?.[1], token: link?.[2] });
      return Response.json({ id: "offline" });
    });
    return messages;
  }

  test("initial verification requires the owner, stays private and consumes the proof once", async t => {
    await setup();
    const inbox = mailbox(t);
    const token = await login();
    const { generation } = await accountSession(token);
    await requestReset(email);
    assert.equal(inbox.length, 0);
    assert.equal(await requestVerification(token, generation, { action: "verify-email", currentPassword: nextPassword }), 403);
    assert.equal(await requestVerification(token, generation, { action: "verify-email", currentPassword: password }), 200);
    const proof = inbox[0].token;
    assert.ok(proof && !(JSON.stringify(await sql`SELECT current_proof FROM public.admin_account`)).includes(proof));
    assert.equal((await confirmAddress("next", proof)).status, 409);
    assert.equal((await confirmAddress("verify", proof)).status, 200);
    assert.equal((await confirmAddress("verify", proof)).status, 409);
    assert.equal(await accountSession(token), null);
  });

  test("reset enforces expiry, throttling, single use, password rotation and session revocation", async t => {
    await setup();
    const inbox = mailbox(t);
    const token = await login();
    await db.exec("UPDATE public.admin_account SET email_verified_at=now()");
    await requestReset("someone@example.invalid");
    await requestReset(email);
    await requestReset(email);
    assert.equal(inbox.length, 1);
    const form = { newPassword: nextPassword, confirmation: nextPassword, token: inbox[0].token };
    assert.ok(form.token && !(JSON.stringify(await sql`SELECT reset_digest FROM public.admin_account`)).includes(form.token));
    await db.exec("UPDATE public.admin_account SET reset_until=now(), reset_requested_at=NULL");
    assert.equal(await resetPassword(form), 409);
    await requestReset(email);
    form.token = inbox[1].token;
    const results = await Promise.all([resetPassword(form), resetPassword(form)]);
    assert.deepEqual(results.sort(), [200, 409]);
    assert.equal(await accountSession(token), null);
    assert.equal((await loginAccount(email, password)).status, 401);
    assert.ok(await login(nextPassword));
  });

  test("email changes require both inboxes in either order and revoke outstanding reset links", async t => {
    const inbox = mailbox(t);
    for (const first of ["current", "next"]) {
      await setup();
      inbox.length = 0;
      const token = await login();
      const { generation } = await accountSession(token);
      await db.exec("UPDATE public.admin_account SET email_verified_at=now()");
      await requestReset(email);
      const newEmail = "new@example.invalid";
      assert.equal(await requestVerification(token, generation, { action: "change-email", currentPassword: password, email: newEmail }), 200);
      const second = first === "current" ? "next" : "current";
      const proof = kind => inbox.find(row => row.kind === kind).token;
      assert.equal((await confirmAddress(first, proof(first))).status, 202);
      assert.equal((await accountSession(token)).sub, email);
      assert.equal((await confirmAddress(first, proof(first))).status, 409);
      assert.equal((await confirmAddress(second, proof(second))).status, 200);
      assert.equal(await accountSession(token), null);
      assert.equal(await resetPassword({ ...change, token: proof("reset") }), 409);
      assert.equal((await loginAccount(email, password)).status, 401);
      assert.equal((await loginAccount(newEmail, password)).status, 200);
    }
  });

  test("reset preserves the enrolled factor and a password change cancels earlier challenges", async t => {
    const pending = await enrolled();
    const inbox = mailbox(t);
    await db.exec("UPDATE public.admin_account SET email_verified_at=now()");
    const old = await challenge();
    await requestReset(email);
    const form = { ...change, token: inbox[0].token };
    assert.equal(await resetPassword(form), 403);
    assert.equal(await resetPassword({ ...form, code: pending.first }), 403);
    assert.equal(await resetPassword({ ...form, code: otp(pending, 10000) }), 200);
    assert.equal((await verifyLoginChallenge(old, pending.codes[0])).status, 401);
    assert.equal((await loginAccount(email, nextPassword)).status, 202);
  });

  test("alerts are limited to verified addresses, repeated failures alert once and history is bounded", async t => {
    await setup();
    const inbox = mailbox(t);
    const token = await login();
    await recordEvent("password");
    assert.equal(inbox.length, 0);
    await db.exec("UPDATE public.admin_account SET email_verified_at=now()");
    for (let i = 0; i < 7; i++) await recordFailure();
    assert.equal(inbox.length, 1);
    for (const event of ["enabled", "replaced", "disabled", "password", "recovery"]) await recordEvent(event);
    assert.equal(inbox.length, 6);
    for (let i = 0; i < 15; i++) await recordEvent("login");
    const history = JSON.parse((await accountSession(token)).activity);
    assert.equal(history.length, 12);
    assert.ok(history.every(row => Object.keys(row).sort().join(",") === "at,event"));
  });

  test("a mail outage leaves no usable reset proof and cannot lock out the owner", async t => {
    await setup();
    mailbox(t, true);
    const token = await login();
    await db.exec("UPDATE public.admin_account SET email_verified_at=now()");
    await requestReset(email);
    const [row] = await sql`SELECT reset_digest FROM public.admin_account`;
    assert.equal(row.reset_digest, null);
    assert.ok((await accountSession(token)).mail_error);
  });
}
