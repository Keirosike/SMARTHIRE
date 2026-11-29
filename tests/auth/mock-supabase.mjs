import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

export const password = "Initial-test-password1!";
export const emailFor = (name) => `${name}@example.test`;
const recoveryTemplate = readFileSync(new URL("../../supabase/templates/recovery.html", import.meta.url), "utf8");

export function createAuthMock() {
  const accounts = new Map();
  const sessions = new Map();
  const emailLinks = new Map();
  const recoveryEmails = new Map();
  const signupCodes = new Map();
  const oauthCodes = new Map();
  const calls = [];
  const resumes = new Map();
  let refreshes = 0;
  let googleAccount = "google-new";

  function account(name, role = "applicant", status = "active", verified = true) {
    const email = emailFor(name);
    const record = {
      user: { id: randomUUID(), email, role: "authenticated", aud: "authenticated", app_metadata: {},
        user_metadata: {}, email_confirmed_at: verified ? new Date().toISOString() : undefined },
      password, profile: { role, account_status: status, display_name: null },
      details: null, entries: { education: [], experience: [], skills: [] },
    };
    accounts.set(email, record);
    return record;
  }
  account("employer", "employer");
  account("admin", "admin");
  account("suspended", "employer", "suspended");
  account("unverified", "applicant", "active", false);
  account("missing").profile = null;

  function createSession(record, sessionId = randomUUID()) {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const claims = { sub: record.user.id, session_id: sessionId, exp: expiresAt, role: "authenticated" };
    const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");
    const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
    const signature = createHmac("sha256", "local-test-only").update(`${header}.${payload}`).digest("base64url");
    const access = `${header}.${payload}.${signature}`;
    const refresh = randomUUID();
    sessions.set(access, { record, sessionId, refresh, access });
    return { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: 3600,
      expires_at: expiresAt, user: record.user };
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const body = raw.length && req.headers["content-type"]?.startsWith("application/json") ? JSON.parse(raw) : {};
    const session = sessions.get(req.headers.authorization?.replace("Bearer ", ""));
    const current = session?.record;
    const respond = (value, status = 200) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Supabase-Api-Version": "2024-01-01",
      });
      res.end(JSON.stringify(value));
    };
    const fail = (code, status = 400) => respond({ code, message: code }, status);
    calls.push({ path: url.pathname, method: req.method, body });

    const isApplicant = current?.profile?.role === "applicant"
      && current.profile.account_status === "active" && current.user.email_confirmed_at;
    const single = req.headers.accept === "application/vnd.pgrst.object+json";
    const resumePrefix = "/storage/v1/object/applicant-resumes";
    if (url.pathname.startsWith(resumePrefix + "/")) {
      const key = url.pathname.slice(resumePrefix.length + 1);
      if (req.method === "POST" && req.headers.apikey === "sb_secret_mock") {
        resumes.set(key, raw);
        return respond({ Id: randomUUID(), Key: `applicant-resumes/${key}` });
      }
      if (req.method === "GET" && isApplicant && key === `${current.user.id}/resume.pdf` && resumes.has(key)) {
        res.writeHead(200, { "Content-Type": "application/pdf" }).end(resumes.get(key));
        return;
      }
      return fail("resume_not_found", 404);
    }
    if (url.pathname === "/storage/v1/object/list/applicant-resumes") {
      if (!isApplicant || body.prefix !== current.user.id) return fail("not_allowed", 403);
      return respond(resumes.has(`${body.prefix}/resume.pdf`) ? [{ name: "resume.pdf" }] : []);
    }
    if (url.pathname === resumePrefix && req.method === "DELETE") {
      if (req.headers.apikey !== "sb_secret_mock") return fail("not_allowed", 403);
      body.prefixes.forEach((key) => resumes.delete(key));
      return respond([]);
    }
    if (url.pathname === "/rest/v1/rpc/save_applicant_details") {
      if (!isApplicant) return fail("not_allowed", 403);
      current.profile.display_name = body.applicant_name;
      current.details = { ...current.details, headline: body.applicant_headline, location: body.applicant_location,
        phone: body.applicant_phone, summary: body.applicant_summary };
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/add_applicant_skills") {
      if (!isApplicant) return fail("not_allowed", 403);
      for (const name of body.skill_names) {
        if (!current.entries.skills.some((skill) => skill.name.toLowerCase() === name.toLowerCase())) {
          current.entries.skills.push({ id: randomUUID(), name, applicant_id: current.user.id });
        }
      }
      return respond(null);
    }
    if (url.pathname.startsWith("/rest/v1/applicant_")) {
      if (!isApplicant) return fail("not_allowed", 403);
      const kind = url.pathname.split("applicant_")[1];
      if (kind === "details") {
        if (url.searchParams.get("applicant_id") !== `eq.${current.user.id}`) return fail("not_allowed", 403);
        if (req.method === "PATCH" && current.details) Object.assign(current.details, body);
        const detail = current.details ? { applicant_id: current.user.id, ...current.details } : null;
        return respond(single ? detail : detail ? [detail] : []);
      }
      const entries = current.entries[kind];
      if (!entries) return fail("not_found", 404);
      if (req.method === "POST") {
        if (body.applicant_id !== current.user.id) return fail("not_allowed", 403);
        const entry = { ...body, id: randomUUID() };
        entries.push(entry);
        if (kind === "experience" && current.details) current.details.no_work_experience = false;
        return respond(single ? entry : [entry], 201);
      }
      if (url.searchParams.get("applicant_id") !== `eq.${current.user.id}`) return fail("not_allowed", 403);
      if (req.method === "GET") return respond(entries);
      const index = entries.findIndex(({ id }) => url.searchParams.get("id") === `eq.${id}`);
      if (index < 0) return respond([]);
      if (req.method === "PATCH") Object.assign(entries[index], body);
      const result = req.method === "DELETE" ? entries.splice(index, 1) : [entries[index]];
      return respond(single ? result[0] : result);
    }

    switch (url.pathname) {
      case "/auth/v1/signup": {
        if (accounts.has(body.email)) return fail("user_already_exists", 422);
        assert.deepEqual(Object.keys(body.data), ["display_name"]);
        const record = account(body.email.split("@")[0], "applicant", "active", false);
        record.user.user_metadata = body.data;
        signupCodes.set(body.email, "012345");
        return respond(record.user);
      }
      case "/auth/v1/authorize": {
        assert.equal(url.searchParams.get("provider"), "google");
        assert.equal(url.searchParams.get("code_challenge_method")?.toLowerCase(), "s256");
        const callback = new URL(url.searchParams.get("redirect_to"));
        assert.equal(callback.hostname, "127.0.0.1");
        assert.equal(callback.pathname, "/auth/callback");
        const code = randomUUID();
        oauthCodes.set(code, { challenge: url.searchParams.get("code_challenge"), accountName: googleAccount });
        callback.searchParams.set("code", code);
        callback.searchParams.set("next", "https://example.test");
        res.writeHead(303, { Location: callback.href }).end();
        return;
      }
      case "/auth/v1/token": {
        if (url.searchParams.get("grant_type") === "pkce") {
          const pending = oauthCodes.get(body.auth_code);
          const challenge = createHash("sha256").update(body.code_verifier ?? "").digest("base64url");
          if (!pending || pending.challenge !== challenge) return fail("bad_code_verifier");
          oauthCodes.delete(body.auth_code);
          const record = accounts.get(emailFor(pending.accountName)) ?? account(pending.accountName);
          return respond(createSession(record));
        }
        if (url.searchParams.get("grant_type") === "refresh_token") {
          const previous = [...sessions.values()].find((value) => value.refresh === body.refresh_token);
          if (!previous) return fail("refresh_token_not_found");
          sessions.delete(previous.access);
          refreshes++;
          return respond(createSession(previous.record, previous.sessionId));
        }
        const record = accounts.get(body.email);
        if (!record || record.password !== body.password) return fail("invalid_credentials");
        if (!record.user.email_confirmed_at) return fail("email_not_confirmed");
        return respond(createSession(record));
      }
      case "/auth/v1/user":
        if (!current) return fail("session_not_found", 401);
        if (req.method === "PUT") current.password = body.password;
        return respond(current.user);
      case "/auth/v1/recover": {
        const record = accounts.get(body.email);
        const redirectTo = new URL(url.searchParams.get("redirect_to"));
        assert.equal(redirectTo.pathname, "/auth/confirm");
        assert.equal(redirectTo.search, "");
        if (record) {
          const tokenHash = randomUUID();
          emailLinks.set(tokenHash, { record, type: "recovery" });
          const html = recoveryTemplate.replace("{{ .RedirectTo }}", redirectTo.href).replace("{{ .TokenHash }}", tokenHash);
          recoveryEmails.set(body.email, html.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&"));
        }
        return respond({});
      }
      case "/auth/v1/verify": {
        if (body.type === "signup") {
          const record = accounts.get(body.email);
          if (!record || signupCodes.get(body.email) !== body.token) return fail("otp_expired");
          signupCodes.delete(body.email);
          record.user.email_confirmed_at = new Date().toISOString();
          return respond(createSession(record));
        }
        const link = emailLinks.get(body.token_hash);
        if (!link || link.type !== body.type) return fail("otp_expired");
        emailLinks.delete(body.token_hash);
        link.record.user.email_confirmed_at ??= new Date().toISOString();
        return respond(createSession(link.record));
      }
      case "/auth/v1/resend":
        assert.equal(body.type, "signup");
        if (accounts.has(body.email)) signupCodes.set(body.email, "654321");
        return respond({});
      case "/auth/v1/logout":
        for (const [access, value] of sessions) {
          if (value.sessionId === session?.sessionId || (url.searchParams.get("scope") === "global" && value.record === current)) {
            sessions.delete(access);
          }
        }
        res.writeHead(204).end();
        return;
      case "/rest/v1/profiles":
        if (!current || url.searchParams.get("id") !== `eq.${current.user.id}`) return fail("not_allowed", 403);
        if (req.method === "PATCH") {
          assert.deepEqual(Object.keys(body), ["display_name"]);
          if (current.profile.display_name === null) current.profile.display_name = body.display_name;
          res.writeHead(204).end();
          return;
        }
        return respond(single ? current.profile : current.profile ? [current.profile] : []);
      default:
        return fail("unexpected_mock_request", 404);
    }
  });

  return {
    server, accounts, calls, recoveryEmails, refreshCount: () => refreshes,
    expireSignupCode: (email) => signupCodes.delete(email),
    selectGoogleAccount: (name) => { googleAccount = name; },
  };
}
