import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

export const password = "Initial-test-password1!";
export const emailFor = (name) => `${name}@example.test`;
const recoveryTemplate = readFileSync(new URL("../../supabase/templates/recovery.html", import.meta.url), "utf8");

function textFilters(url, row) {
  return url.searchParams.getAll("or").every((group) => {
    const [, minimum] = /application_deadline\.gte\.([\d-]+)/.exec(group) ?? [];
    if (minimum) return !row.application_deadline || row.application_deadline >= minimum;
    return [...group.matchAll(/(\w+)\.ilike\.("%(?:\\.|[^"\\])*%")/g)].some(([, field, pattern]) =>
      String(row[field] ?? "").toLowerCase().includes(JSON.parse(pattern).slice(1, -1).replace(/\\([%_\\])/g, "$1").toLowerCase()));
  });
}

function sliceRange(url, rows) {
  const offset = Number(url.searchParams.get("offset") ?? 0);
  return url.searchParams.has("limit") ? rows.slice(offset, offset + Number(url.searchParams.get("limit"))) : rows.slice(offset);
}

export function createAuthMock({ beforeRequest } = {}) {
  const accounts = new Map();
  const sessions = new Map();
  const emailLinks = new Map();
  const recoveryEmails = new Map();
  const signupCodes = new Map();
  const oauthCodes = new Map();
  const calls = [];
  const resumes = new Map();
  const logos = new Map();
  const employerRequests = [];
  const verifications = [];
  const jobs = [];
  const applications = [];
  const evidence = new Map();
  const challenges = new Map();
  let refreshes = 0;
  let googleAccount = "google-new";

  function account(name, role = "applicant", status = "active", verified = true, onboarded = verified) {
    const email = emailFor(name);
    const record = {
      user: { id: randomUUID(), email, role: "authenticated", aud: "authenticated", app_metadata: {},
        user_metadata: {}, email_confirmed_at: verified ? new Date().toISOString() : undefined },
      password, profile: { role, account_status: status, display_name: null,
        applicant_onboarding_completed_at: onboarded && role === "applicant" ? new Date().toISOString() : null,
        applicant_education_reviewed_at: null },
      details: null, entries: { education: [], experience: [], skills: [] },
    };
    accounts.set(email, record);
    return record;
  }
  account("employer", "employer");
  account("admin", "admin");
  const recoveryAdmin = account("recovery-admin", "admin");
  recoveryAdmin.user.factors = [{ id: randomUUID(), factor_type: "totp", status: "verified" }];
  account("suspended", "employer", "suspended");
  account("unverified", "applicant", "active", false);
  account("missing").profile = null;

  function createSession(record, sessionId = randomUUID(), aal = "aal1") {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const claims = { sub: record.user.id, session_id: sessionId, exp: expiresAt, role: "authenticated", aal };
    const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");
    const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
    const signature = createHmac("sha256", "local-test-only").update(`${header}.${payload}`).digest("base64url");
    const access = `${header}.${payload}.${signature}`;
    const refresh = randomUUID();
    sessions.set(access, { record, sessionId, refresh, access, aal });
    return { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: 3600,
      expires_at: expiresAt, user: record.user };
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.headers.origin) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] ?? "",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
      }).end();
      return;
    }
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
    if (beforeRequest) await beforeRequest(url);

    const isApplicant = current?.profile?.role === "applicant"
      && current.profile.account_status === "active" && current.user.email_confirmed_at;
    const isEmployer = current?.profile?.role === "employer"
      && current.profile.account_status === "active" && current.user.email_confirmed_at;
    const isAdmin = current?.profile?.role === "admin" && current.profile.account_status === "active";
    const canReview = isAdmin && session.aal === "aal2";
    if (url.pathname === "/rest/v1/rpc/consume_request_budget") {
      const allowed = body.operation_name === "logo-upload" ? isEmployer :
        ["resume-analysis", "resume-upload"].includes(body.operation_name) && isApplicant;
      return respond(allowed ? true : null);
    }
    const single = req.headers.accept === "application/vnd.pgrst.object+json";
    if (url.pathname === "/rest/v1/rpc/enroll_employer") {
      if (!isApplicant && !isEmployer) return fail("42501", 403);
      current.profile.role = "employer";
      return respond(null);
    }
    const profiles = [...accounts.values()];
    if (url.pathname === "/rest/v1/rpc/mark_applicant_education_reviewed") {
      if (!isApplicant) return fail("42501", 403);
      current.profile.applicant_education_reviewed_at ??= new Date().toISOString();
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/complete_applicant_onboarding") {
      if (req.headers.apikey !== "sb_secret_mock") return fail("42501", 403);
      const selected = profiles.find(({ user }) => user.id === body.candidate);
      if (selected?.profile?.role !== "applicant" || selected.profile.account_status !== "active" || !selected.user.email_confirmed_at
        || !selected.profile.display_name || !selected.details?.headline || !selected.details?.location || !selected.entries.skills.length
        || !(selected.details.no_work_experience || selected.entries.experience.length) || !resumes.has(selected.user.id + "/resume.pdf")) return fail("22023");
      selected.profile.applicant_onboarding_completed_at ??= new Date().toISOString();
      return respond(null);
    }
    const complete = (record) => Boolean(record?.company?.company_size && record.company?.business_address && record.representative);
    const recruiting = (record) => Boolean(complete(record) && record.profile.account_status === "active" &&
      record.profile.role === "employer" && record.user.email_confirmed_at);
    const companyOwner = (id) => profiles.find((profile) => profile.company?.id === id);
    if (url.pathname === "/rest/v1/rpc/employer_screening_totals") {
      const owned = recruiting(current) && current.company?.id === body.target
        ? applications.filter((row) => jobs.some((job) => job.id === row.job_id && job.company_id === body.target)) : [];
      const fresh = (row) => Date.now() - Date.parse(row.screening_started_at ?? row.submitted_at) <= 120000;
      const count = (predicate) => owned.filter(predicate).length;
      return respond({ total: owned.length, shortlisted: count((row) => row.status === "shortlisted"),
        pending: count((row) => row.screening_status === "pending" && fresh(row)),
        processing: count((row) => row.screening_status === "processing" && fresh(row)),
        completed: count((row) => row.screening_status === "completed"), ranked: count((row) => row.compatibility?.breakdown.length),
        recommended: count((row) => row.compatibility?.recommended), manual_review: count((row) => !row.compatibility?.breakdown.length &&
          (!["pending", "processing"].includes(row.screening_status) || !fresh(row))) });
    }
    if (url.pathname === "/rest/v1/rpc/employer_candidate_ranks") {
      if (!recruiting(current) || !jobs.some((job) => job.id === body.target && job.company_id === current.company.id)) return respond([]);
      return respond(applications.filter((row) => row.job_id === body.target && row.compatibility?.breakdown.length)
        .sort((a, b) => b.compatibility.score - a.compatibility.score || a.submitted_at.localeCompare(b.submitted_at) || a.applicant_id.localeCompare(b.applicant_id))
        .map((row, index) => ({ applicant_id: row.applicant_id, rank: index + 1 }))
        .filter((row) => body.candidates.includes(row.applicant_id)));
    }
    const fixtureCompatibility = (job, skills = current.entries.skills) => {
      const breakdown = job.required_skills.map((requirement) => {
        const normalize = (value) => value.toLowerCase().replace(/^microsoft /, "");
        const skill = skills.find(({ name }) => normalize(name) === normalize(requirement));
        return { requirement, kind: "skill", weight: 4, credit: Number(!!skill), source: skill ? "skill" : null,
          category: skill ? skill.name.toLowerCase() === requirement.toLowerCase() ? "exact" : "equivalent" : "missing" };
      });
      return { version: "concept-v1", score: Math.round(100 * breakdown.reduce((sum, item) => sum + item.credit, 0) / breakdown.length),
        breakdown, recommended: breakdown.length > 0 && breakdown.every(({ credit }) => credit === 1) };
    };
    if (url.pathname === "/rest/v1/rpc/my_job_compatibility") {
      if (!isApplicant) return fail("42501", 403);
      if (body.targets.length > 20) return fail("22023");
      return respond(Object.fromEntries(jobs.filter((job) => body.targets.includes(job.id) && job.published_at &&
        !job.closed_at && recruiting(companyOwner(job.company_id))).map((job) => [job.id, fixtureCompatibility(job)])));
    }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const expired = (job) => job.application_deadline && job.application_deadline < today;
    const listingStatus = (job) => job.closed_at ? "closed" : !job.published_at ? "draft" :
      expired(job) ? "expired" : recruiting(companyOwner(job.company_id)) ? "published" : "paused";
    if (url.pathname === "/rest/v1/rpc/admin_workspace") {
      if (!canReview) return fail("42501", 403);
      const { section, search, filter, page_number: page } = body;
      const registered = profiles.filter(({ profile }) => profile);
      const companies = registered.filter(({ company }) => company);
      if (section === "dashboard") return respond({
        users: registered.length, applicants: registered.filter(({ profile }) => profile.role === "applicant").length,
        employers: registered.filter(({ profile }) => profile.role === "employer").length, companies: companies.length,
        active_jobs: jobs.filter((job) => listingStatus(job) === "published").length,
        closed_jobs: jobs.filter((job) => listingStatus(job) === "closed").length,
        suspended: registered.filter(({ profile }) => profile.account_status === "suspended").length, applications: applications.length,
        ...Object.fromEntries(["submitted", "shortlisted", "declined"].map((status) => [status, applications.filter((row) => row.status === status).length])),
      });
      const rows = section === "companies" ? companies.map((record) => ({
        ...record.company, owner_name: record.profile.display_name, account_status: record.profile.account_status, complete: complete(record),
        listings: jobs.filter(({ company_id }) => company_id === record.company.id).length,
      })) : section === "jobs" ? jobs.map((job) => ({ ...job, status: listingStatus(job) })) :
        section === "applications" ? applications.map(({ job_id, job_title, company_name, submitted_at, status }) => ({
          job_id, job_title, company_name, submitted_at, status,
        })) : registered.filter(({ profile }) => section === "users" || profile.role === section.slice(0, -1))
          .map(({ user, profile, details, company }) => ({ ...profile, id: user.id, created_at: "2026-12-01T00:00:00Z",
            email_verified: !!user.email_confirmed_at, headline: details?.headline, location: details?.location, company_name: company?.name }));
      const offset = (page - 1) * 15;
      return respond(rows.filter((row) => (!filter || filter === (row.account_status ?? row.status)) &&
        [row.display_name, row.name, row.title, row.job_title, row.company_name].some((value) => value?.toLowerCase().includes(search.toLowerCase()) || !search))
        .slice(offset, offset + 16));
    }
    if (url.pathname === "/rest/v1/rpc/admin_recruitment_overview") {
      if (!canReview) return fail("42501", 403);
      return respond({ accounts: profiles.filter(({ profile }) => profile && profile.role !== "admin")
        .map(({ user, profile }) => ({ id: user.id, ...profile })),
        companies: profiles.filter(({ company }) => company).map((profile) => ({
          id: profile.company.id, name: profile.company.name, complete: complete(profile),
        })),
        jobs: jobs.map((job) => ({ ...job, status: job.closed_at ? "closed" : !job.published_at ? "draft" :
          recruiting(companyOwner(job.company_id)) ? "published" : "paused" })) });
    }
    if (url.pathname === "/rest/v1/rpc/admin_set_account_status") {
      if (!canReview) return fail("42501", 403);
      const target = profiles.find(({ user, profile }) => user.id === body.target && profile?.role !== "admin");
      if (!target) return fail("22023");
      target.profile.account_status = body.new_status;
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/company_can_publish") {
      return respond(Boolean(recruiting(current) && current.company?.id === body.target));
    }
    if (["/rest/v1/rpc/save_job_draft", "/rest/v1/rpc/save_job_draft_details", "/rest/v1/rpc/save_recruitment_draft"].includes(url.pathname)) {
      if (!recruiting(current) || current.company?.id !== body.target) return fail("42501", 403);
      const job = body.draft ? jobs.find((row) => row.id === body.draft && row.company_id === body.target && !row.published_at) :
        { id: randomUUID(), company_id: body.target, company_name: current.company.name, published_at: null, closed_at: null };
      if (!job) return fail("42501", 403);
      Object.assign(job, { title: body.job_title, location: body.job_location, description: body.job_description, required_skills: body.skills });
      if ("include_logo" in body) Object.assign(job, { employment_type: body.job_type, work_arrangement: body.arrangement,
        salary_label: body.salary, show_company_logo: body.include_logo });
      if (body.fields) {
        const { show_company_logo, ...fields } = body.fields;
        Object.assign(job, fields, { show_company_logo: show_company_logo === "Show on this listing",
          required_skills: body.skills.map((skill) => skill.toLowerCase()) });
      }
      if (!body.draft) jobs.unshift(job);
      return respond(job.id);
    }
    if (url.pathname === "/rest/v1/rpc/edit_recruitment_listing") {
      const job = jobs.find((row) => row.id === body.target && row.published_at && row.company_id === current.company?.id);
      if (!recruiting(current) || !job) return fail("42501", 403);
      const { show_company_logo, ...fields } = body.fields;
      Object.assign(job, fields, { show_company_logo: show_company_logo === "Show on this listing",
        required_skills: body.skills.map((skill) => skill.toLowerCase()) });
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/delete_listing_with_applications") {
      const index = jobs.findIndex((row) => row.id === body.target && row.company_id === current.company?.id);
      if (!isEmployer || index < 0) return fail("42501", 403);
      for (let index = applications.length - 1; index >= 0; index--) {
        if (applications[index].job_id === body.target) applications.splice(index, 1);
      }
      jobs.splice(index, 1);
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/publish_job_draft") {
      const job = jobs.find((row) => row.id === body.target && !row.published_at);
      if (!recruiting(current) || !job || current.company?.id !== job.company_id) return fail("42501", 403);
      if (expired(job)) return fail("22023");
      job.published_at = new Date().toISOString();
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/publish_job") {
      if (!recruiting(current) || current.company?.id !== body.target) return fail("42501", 403);
      const id = randomUUID();
      jobs.unshift({ id, company_id: body.target, company_name: current.company.name, title: body.job_title,
        location: body.job_location, description: body.job_description, required_skills: body.skills.map((skill) => skill.toLowerCase()),
        closed_at: null });
      return respond(id);
    }
    if (url.pathname === "/rest/v1/rpc/claim_queued_screening") {
      if (req.headers.apikey !== "sb_secret_mock") return fail("42501", 403);
      const row = applications.find(({ job_id, applicant_id }) => job_id === body.requested_job && applicant_id === body.requested_candidate);
      if (row?.screening_status !== "pending") return respond(null);
      row.screening_status = "processing";
      return respond({ applicant: row.applicant_id, version: row.submitted_resume_version, cached: null });
    }
    if (url.pathname === "/rest/v1/rpc/reserve_screening_request") return req.headers.apikey === "sb_secret_mock" ? respond("allowed") : fail("42501", 403);
    if (url.pathname === "/rest/v1/rpc/settle_queued_screening") {
      if (req.headers.apikey !== "sb_secret_mock") return fail("42501", 403);
      for (const row of applications.filter((item) => item.applicant_id === body.candidate && item.submitted_resume_version === body.version_key && item.screening_status === "processing")) {
        const result = body.extracted;
        row.screening_status = result ? "completed" : body.outcome === "provider_quota" ? "pending" : "failed";
        row.shared_qualifications = result ? { ...result, skills: result.skills.map(({ name }) => name) } : null;
        row.compatibility = null;
        if (result && row.ranking_consent) {
          const score = fixtureCompatibility(jobs.find(({ id }) => id === row.job_id), result.skills);
          row.compatibility = { ...score, version: "concept-v2-resume", breakdown: score.breakdown.map((item) => ({
            ...item, evidenceExcerpt: result.skills.find(({ name }) => name.toLowerCase() === item.requirement.toLowerCase())?.evidence,
          })) };
        }
      }
      return respond(null);
    }
    if (["/rest/v1/rpc/apply_with_profile_resume", "/rest/v1/rpc/submit_recruitment_application", "/rest/v1/rpc/submit_scored_application", "/rest/v1/rpc/submit_resume_application"].includes(url.pathname)) {
      const versioned = url.pathname.endsWith("/submit_resume_application");
      const job = jobs.find(({ id, closed_at }) => id === body.target && !closed_at);
      if (!isApplicant || !current.profile.applicant_onboarding_completed_at || !(versioned ? resumes.has(current.user.id + "/applications/" + body.version + ".pdf") : body.share_resume)
        || !resumes.has(current.user.id + "/resume.pdf") || !job || body.employer !== job.company_id || !job.published_at || !recruiting(companyOwner(job.company_id))) return fail("42501", 403);
      if (expired(job)) return fail("22023");
      if (applications.some((row) => row.job_id === job.id && row.applicant_id === current.user.id)) return fail("23505", 409);
      applications.push({ job_id: job.id, applicant_id: current.user.id, applicant_name: current.profile.display_name,
        contact_email: current.user.email, job_title: job.title, company_name: job.company_name, share_profile_resume: true,
        submitted_resume_version: versioned ? body.version : null,
        screening_status: versioned ? body.screen ? "pending" : "not_authorized" : null,
        screening_consent: versioned && body.screen,
        ranking_consent: versioned && body.screen && body.rank,
        matched_skills: versioned ? [] : job.required_skills.filter((skill) => current.entries.skills.some(({ name }) =>
          name.toLowerCase().replace(/^microsoft /, "") === skill.toLowerCase().replace(/^microsoft /, ""))),
        required_skill_count: job.required_skills.length, status: "submitted", submitted_at: new Date().toISOString(),
        compatibility: body.share_qualifications ? fixtureCompatibility(job) : null,
        shared_qualifications: body.share_qualifications ? {
          headline: current.details?.headline, skills: current.entries.skills.map(({ name }) => name),
          education: structuredClone(current.entries.education), experience: structuredClone(current.entries.experience),
        } : null });
      return respond(null);
    }
    if (["/rest/v1/rpc/close_job", "/rest/v1/rpc/admin_close_recruitment_job"].includes(url.pathname)) {
      const job = jobs.find(({ id }) => id === body.target);
      const authorized = url.pathname.endsWith("/admin_close_recruitment_job") ? canReview : isEmployer && job?.company_id === current.company?.id;
      if (!authorized || !job || !job.published_at || job.closed_at) return fail("42501", 403);
      job.closed_at = new Date().toISOString();
      job.employer_closed = url.pathname.endsWith("/close_job");
      return respond(null);
    }
    if (url.pathname === "/rest/v1/rpc/reopen_job") {
      const job = jobs.find(({ id }) => id === body.target);
      if (!recruiting(current) || job?.company_id !== current.company?.id || !job.published_at || !job.closed_at || !job.employer_closed || expired(job)) {
        return fail("22023");
      }
      job.closed_at = null;
      job.employer_closed = false;
      return respond(null);
    }
    if (url.pathname === "/rest/v1/jobs") {
      const visible = jobs.filter((job) => ((listingStatus(job) === "published") || (isEmployer && current.company?.id === job.company_id))
        && ["closed_at", "published_at"].every((key) => !url.searchParams.has(key) || (!!job[key] === (url.searchParams.get(key) === "not.is.null")))
        && (!url.searchParams.has("application_deadline") || expired(job))
        && ["id", "company_id", "employment_type", "work_arrangement", "show_company_logo"].every((key) => !url.searchParams.has(key) || url.searchParams.get(key) === `eq.${job[key]}`)
        && textFilters(url, job)
        && (!url.searchParams.has("required_skills") ||
          job.required_skills.includes(JSON.parse("[" + url.searchParams.get("required_skills").slice(4, -1) + "]")[0])))
        .map((job) => {
          const items = recruiting(current) && current.company?.id === job.company_id ? applications.filter(({ job_id }) => job_id === job.id) : [];
          return { ...job, job_applications: url.searchParams.get("select")?.includes("job_applications(count)") ? [{ count: items.length }] : items };
        });
      if (url.searchParams.get("order")?.startsWith("published_at.asc")) visible.sort((a, b) => String(a.published_at).localeCompare(String(b.published_at)));
      if (req.headers.prefer?.includes("count=exact")) res.setHeader("Content-Range", "*/" + visible.length);
      return respond(single ? visible[0] : sliceRange(url, visible));
    }
    if (url.pathname === "/rest/v1/rpc/hide_declined_candidate") {
      const job = jobs.find((row) => row.id === body.target && row.company_id === current.company?.id);
      const row = applications.find(({ job_id, applicant_id, status }) => job_id === body.target && applicant_id === body.candidate && status === "declined");
      if (!recruiting(current) || !job || !row) return fail("42501", 403);
      row.employer_hidden_at ??= new Date().toISOString();
      return respond(null);
    }
    if (["/rest/v1/rpc/application_hiring_history", "/rest/v1/rpc/advance_application_hiring"].includes(url.pathname)) {
      const row = applications.find((item) => item.job_id === body.target && item.applicant_id === body.candidate);
      const employerView = recruiting(current) && jobs.some((job) => job.id === body.target && job.company_id === current.company?.id);
      if (!row || !(employerView || (isApplicant && current.user.id === body.candidate))) return fail("42501", 403);
      const events = row.hiring_events ??= [];
      if (url.pathname.endsWith("/application_hiring_history")) {
        return respond(employerView ? events : events.map(({ private_notes, ...event }) => event));
      }
      if ((events[0]?.id ?? null) !== body.expected_event) return fail("22023");
      row.status = body.next_stage;
      row.hiring_updated_at = new Date().toISOString();
      events.unshift({ id: events.length + 1, stage: row.status, created_at: row.hiring_updated_at,
        interview_at: body.scheduled_at, details: body.message, private_notes: body.employer_notes });
      return respond(null);
    }
    if (url.pathname === "/rest/v1/job_applications") {
      const visible = applications.filter((row) => ((req.method === "GET" && isApplicant && row.applicant_id === current.user.id) ||
        (recruiting(current) && jobs.some(({ id, company_id }) => id === row.job_id && company_id === current.company?.id)))
        && (!url.searchParams.has("share_profile_resume") || row.share_profile_resume)
        && (!url.searchParams.has("employer_hidden_at") || !row.employer_hidden_at)
        && ["job_id", "applicant_id", "status", "screening_status", "screening_consent", "submitted_resume_version"].every((key) => {
          const filter = url.searchParams.get(key);
          return !filter || filter === `eq.${row[key]}` || (filter.startsWith("in.(") && filter.slice(4, -1).split(",").includes(row[key]));
        })
        && (!url.searchParams.has("jobs.company_id") || jobs.some((job) => job.id === row.job_id && url.searchParams.get("jobs.company_id") === `eq.${job.company_id}`))
        && textFilters(url, row));
      if (req.method === "PATCH") visible.forEach((row) => { row.status = body.status; });
      if (req.headers.prefer?.includes("count=exact")) res.setHeader("Content-Range", "*/" + visible.length);
      if (url.searchParams.get("order")?.startsWith("compatibility_score.desc")) visible.sort((a, b) =>
        (b.compatibility?.score ?? -1) - (a.compatibility?.score ?? -1) || a.submitted_at.localeCompare(b.submitted_at));
      const rows = url.searchParams.has("jobs.company_id") ? visible.map((row) => ({ ...row, jobs: jobs.find((job) => job.id === row.job_id) })) : visible;
      return respond(single ? rows[0] : sliceRange(url, rows));
    }
    const evidencePrefix = "/storage/v1/object/company-verification-documents";
    const canReadEvidence = (row) => !!row && (canReview || (isEmployer && row.company_id === current.company?.id));
    if (url.pathname.startsWith(evidencePrefix + "/")) {
      const key = url.pathname.slice(evidencePrefix.length + 1);
      const [companyId, submissionId] = key.split("/");
      const row = verifications.find(({ company_id, id }) => company_id === companyId && id === submissionId);
      if (req.method === "POST" && req.headers.apikey === "sb_secret_mock") {
        evidence.set(key, raw);
        return respond({ Id: randomUUID(), Key: key });
      }
      if (req.method === "GET" && canReadEvidence(row) && evidence.has(key)) {
        res.writeHead(200, { "Content-Type": "application/pdf" }).end(evidence.get(key));
        return;
      }
      return fail("not_found", 404);
    }
    if (url.pathname === evidencePrefix && req.method === "DELETE") {
      if (req.headers.apikey !== "sb_secret_mock") return fail("not_allowed", 403);
      body.prefixes.forEach((key) => evidence.delete(key));
      return respond([]);
    }
    if (url.pathname === "/rest/v1/companies") {
      if (!isEmployer || url.searchParams.get("id") !== `eq.${current.company?.id}`) return fail("not_allowed", 403);
      return respond(single ? current.company : [current.company]);
    }
    if (url.pathname === "/rest/v1/company_representatives") {
      return respond(isEmployer && current.representative ? [current.representative] : []);
    }
    if (url.pathname === "/rest/v1/company_verifications") {
      const visible = verifications.filter((row) => canReadEvidence(row) && ["id", "status", "company_id"].every((key) =>
        !url.searchParams.has(key) || url.searchParams.get(key) === `eq.${row[key]}`));
      return respond(url.searchParams.get("limit") === "1" ? visible.slice(0, 1) : visible);
    }
    if (url.pathname === "/rest/v1/rpc/save_company_onboarding_step") {
      if (!isEmployer) return fail("not_allowed", 403);
      current.company ??= { id: randomUUID(), owner_profile_id: current.user.id, identity_version: 0 };
      if (body.step === "representative") current.representative = body.fields;
      else {
        if (body.step === "information" && (body.fields.name !== current.company.name || body.fields.company_type !== current.company.company_type)) {
          current.company.identity_version += 1;
        }
        Object.assign(current.company, body.fields);
      }
      return respond(current.company.id);
    }
    const companyPrefix = "/storage/v1/object/company-logos";
    if (url.pathname.startsWith(companyPrefix + "/")) {
      const key = url.pathname.slice(companyPrefix.length + 1);
      if (req.method === "POST" && req.headers.apikey === "sb_secret_mock") {
        logos.set(key, raw);
        return respond({ Id: randomUUID(), Key: `company-logos/${key}` });
      }
      if (req.method === "GET" && req.headers.apikey === "sb_secret_mock" && logos.has(key)) {
        res.writeHead(200, { "Content-Type": "image/webp" }).end(logos.get(key));
        return;
      }
      // Reproduce the hosted Storage behavior where the session can list the logo but GET hides it.
      return fail("not_found", 400);
    }
    if (url.pathname === "/storage/v1/object/list/company-logos") {
      if (!isEmployer || body.prefix !== current.company?.id) return fail("not_allowed", 403);
      return respond(!current.logoListingDenied && logos.has(`${body.prefix}/logo.webp`) ? [{ name: "logo.webp" }] : []);
    }
    if (url.pathname === companyPrefix && req.method === "DELETE") {
      if (req.headers.apikey !== "sb_secret_mock") return fail("not_allowed", 403);
      body.prefixes.forEach((key) => logos.delete(key));
      return respond([]);
    }
    const factorRequest = /^\/auth\/v1\/factors\/([^/]+)\/(challenge|verify)$/.exec(url.pathname);
    if (url.pathname === "/auth/v1/factors" && req.method === "POST") {
      if (!isAdmin || body.factor_type !== "totp") return fail("not_allowed", 403);
      const id = randomUUID();
      current.user.factors = [{ id, factor_type: "totp", status: "unverified" }];
      return respond({ id, type: "totp", totp: {
        qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"></svg>',
        secret: "SYNTHETICFIXTURE",
      } });
    }
    if (factorRequest && req.method === "POST") {
      const [, factorId, operation] = factorRequest;
      const factor = current?.user.factors?.find(({ id }) => id === factorId);
      if (!isAdmin || !factor) return fail("not_allowed", 403);
      if (operation === "challenge") {
        const id = randomUUID();
        challenges.set(id, factor.id);
        return respond({ id, type: "totp", expires_at: Math.floor(Date.now() / 1000) + 60 });
      }
      if (challenges.get(body.challenge_id) !== factor.id || body.code !== "123456") return fail("mfa_verification_failed");
      challenges.delete(body.challenge_id);
      factor.status = "verified";
      return respond(createSession(current, session.sessionId, "aal2"));
    }
    if (url.pathname === "/rest/v1/employer_requests") {
      if (req.method === "POST") {
        if (!isApplicant || body.acknowledgement !== true) return fail("not_allowed", 403);
        if (employerRequests.some(({ applicant_id, status }) => applicant_id === current.user.id && status === "pending")) {
          return fail("23505", 409);
        }
        employerRequests.unshift({ id: randomUUID(), company_name: body.company_name, applicant_id: current.user.id,
          profiles: current.profile, status: "pending" });
        return respond(null, 201);
      }
      const requestedId = url.searchParams.get("applicant_id");
      const status = url.searchParams.get("status");
      const visible = employerRequests.filter((request) =>
        (canReview || current?.user.id === request.applicant_id)
        && (!requestedId || requestedId === `eq.${request.applicant_id}`) && (!status || status === `eq.${request.status}`));
      return respond(url.searchParams.get("limit") === "1" ? visible.slice(0, 1) : visible);
    }
    if (url.pathname === "/rest/v1/rpc/review_employer_request") {
      if (!canReview) return fail("not_allowed", 403);
      const request = employerRequests.find(({ id }) => id === body.p_request_id);
      const applicant = [...accounts.values()].find(({ user }) => user.id === request?.applicant_id);
      if (request?.status !== "pending" || applicant?.profile.role !== "applicant") return fail("not_pending", 409);
      request.status = body.p_decision;
      if (request.status === "approved") applicant.profile.role = "employer";
      return respond(null);
    }
    if (url.pathname === "/rest/v1/company_members") {
      if (!isEmployer || url.searchParams.get("profile_id") !== `eq.${current.user.id}`) return fail("not_allowed", 403);
      return respond(current.company ? [{ company: current.company }] : []);
    }
    if (url.pathname === "/rest/v1/rpc/save_my_company") {
      if (!isEmployer) return fail("not_allowed", 403);
      const fields = Object.fromEntries(Object.entries(body).map(([key, value]) => [key.slice(2), value]));
      current.company ??= { id: randomUUID(), owner_profile_id: current.user.id };
      Object.assign(current.company, fields);
      return respond(current.company.id);
    }
    const resumePrefix = "/storage/v1/object/applicant-resumes";
    if (url.pathname.startsWith(resumePrefix + "/")) {
      const key = url.pathname.slice(resumePrefix.length + 1);
      if (req.method === "POST" && req.headers.apikey === "sb_secret_mock") {
        resumes.set(key, raw);
        return respond({ Id: randomUUID(), Key: `applicant-resumes/${key}` });
      }
      if (req.method === "GET" && resumes.has(key) &&
        (req.headers.apikey === "sb_secret_mock" || (isApplicant && !current.resumeDownloadDenied && key === `${current.user.id}/resume.pdf`))) {
        res.writeHead(200, { "Content-Type": current?.resumeDownloadDenied || key.split("/")[0] === profiles.find((profile) => profile.resumeDownloadDenied)?.user.id
          ? "application/octet-stream" : "application/pdf" }).end(resumes.get(key));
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
        const existing = accounts.get(body.email);
        if (existing?.user.email_confirmed_at) return respond({ id: randomUUID(), email: body.email,
          role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: {}, identities: [] });
        if (existing) return fail("user_already_exists", 422);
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
          const existing = accounts.get(emailFor(pending.accountName));
          const record = existing ?? account(pending.accountName, "applicant", "active", true, false);
          if (!existing) record.user.user_metadata.full_name = "Fictional Google Applicant";
          return respond(createSession(record));
        }
        if (url.searchParams.get("grant_type") === "refresh_token") {
          const previous = [...sessions.values()].find((value) => value.refresh === body.refresh_token);
          if (!previous) return fail("refresh_token_not_found");
          sessions.delete(previous.access);
          refreshes++;
          return respond(createSession(previous.record, previous.sessionId, previous.aal));
        }
        const record = accounts.get(body.email);
        if (!record || record.password !== body.password) return fail("invalid_credentials");
        if (!record.user.email_confirmed_at) return fail("email_not_confirmed");
        return respond(createSession(record));
      }
      case "/auth/v1/user":
        if (!current) return fail("session_not_found", 401);
        if (req.method === "PUT") {
          if (current.user.factors?.some(({ status }) => status === "verified") && session.aal !== "aal2") {
            return fail("insufficient_aal", 401);
          }
          current.password = body.password;
        }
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
    verifications,
    evidence,
    resumes,
    jobs,
    applications,
    server, accounts, calls, recoveryEmails, employerRequests, account, createSession, refreshCount: () => refreshes,
    expireSignupCode: (email) => signupCodes.delete(email),
    selectGoogleAccount: (name) => { googleAccount = name; },
  };
}
