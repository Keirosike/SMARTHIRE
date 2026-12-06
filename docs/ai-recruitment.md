# AI recruitment intelligence

Phase 4 extends the earlier screening architecture described below with a schedule-callable database queue, bounded retry recovery, and Employer-verified missing-skill revisions. See the [current reliability and release guide](system-reliability.md).

## Evidence-based scoring update

The recruitment extractor reads the submitted PDF across all pages and returns evidenced skills, education, work, projects and certifications without per-section item limits. File size, response size, execution time and field lengths remain bounded. Applicant-facing résumé coaching uses its existing separate schema. Private extraction caches and submitted PDF snapshots remain in their existing storage.

The scorer separates conjunctions and preserves alternatives as a single requirement. It deduplicates normalized criteria across required skills, required qualifications and preferred qualifications, retaining the strongest weight. Education aliases normalize supported degree names. A degree listed without an award date can support a qualification, and an explicitly in-progress degree qualifies only when the listing accepts ongoing study. Fresh-graduate and no-experience statements are excluded from scoring. Projects can support explicitly permitted experience alternatives and relevant skills.

Each required skill or qualification is worth 4 points, education and experience criteria are worth 3, and preferred criteria are worth 1. Exact and equivalent evidence earn full weight, directional semantic relationships earn half, and missing evidence earns zero. Compatibility is the rounded percentage of earned points over possible points. Evidence excerpts are shown when available and screened for contact and protected information.

Applicant previews use saved profile evidence with `concept-v2`. Employer screening uses the submitted PDF with `concept-v2-resume`. Both use the same requirement and weighting rules. The job-wide rank sorts eligible scored applications by stored score, submission time and applicant ID. This migration does not rewrite existing scores, clear prior corrections, or rescreen cached documents.

## Phase 3 · Employer screening workspace

The company owner sees pending, active, completed, scored, recommended and manual-review application totals. A single scoped database call returns these values from stored application rows. Applying or restoring a filter leaves job-wide rank unchanged. Rank is ordered by stored score, submission time and Applicant UUID, and unscorable applications receive no rank number. The Employer can still open and act on those applications.

Candidate review renders a summary from the stored extraction and job-specific score breakdown. It shows the evidence source, unsupported requirements, weighted contributions and the existing recommendation rule. Opening the page does not call Gemini or rerun scoring. AI-derived qualifications and scores are provisional. Applicant correction reports remain separate from the original score for human review. This release does not implement a rescore or revision workflow.

Applicant and Employer views with visible pending work refresh every ten seconds while the tab is visible. Pending work ages into manual review after two minutes and completed states stop polling. The refresh displays committed results and never re-queues screening. Employer preview and download resolve the same consented PDF version through the private route. Older applications without an immutable résumé version retain their existing consent and profile-PDF behavior.

## Phase 2 · Application screening

The apply action validates the Applicant's session and PDF. The database checks the required personal onboarding fields (display name, headline and location), verified active Applicant role, company, job publication and deadline, and the unique application key. Education and work history remain optional. The action copies each distinct submitted PDF once per Applicant into the existing private bucket under an immutable SHA-256 path. Replacing or removing the profile PDF leaves new applications' PDFs intact. Historical applications retain their previous access semantics.

Resume sharing is required to apply. When `SMARTHIRE_RESUME_SCREENING=1` is enabled on the server, new submissions are automatically screened and ranked for the employer. The form links to the résumé privacy section, which explains that Gemini processes submitted PDFs when screening is enabled. My Applications shows recruitment statuses such as Submitted and Declined. Enable `SMARTHIRE_FICTIONAL_SCREENING=1` only in an isolated test deployment with fictional accounts and PDFs. The server uses the private Storage credential and server-side Gemini key.

Submission queues new applications while screening is enabled and starts processing after the response. Configure the authenticated screening worker schedule for delivery and retries as described in [System reliability](system-reliability.md). Existing applications keep their stored screening state.

The application and its private snapshot of job requirements are committed before Next.js `after()` starts screening. It uses the hosting platform's bounded post-response execution and has a 60-second route duration. A database lease allows one active worker per Applicant and resume hash. The worker verifies the stored bytes, reuses a valid cached extraction when available, and makes at most two time-bounded provider attempts. Every provider attempt checks the existing Applicant request budget. Quota exhaustion, invalid provider output and unrecoverable errors leave the application unranked. A stale state is shown as needing manual review after two minutes. There is no independent scheduler. A later eligible submission of the same version can reclaim a stale lease. [Next.js post-response execution](https://nextjs.org/docs/app/api-reference/functions/after)

The shared deterministic scorer accepts evidence from the PDF and uses the same requirement categories, weights and recommendation criteria documented below. Versioned application scores use `concept-v1-resume`. Scores and extracted qualifications are provisional, and the Employer still chooses whether to shortlist. The existing browsing estimate continues to use saved profile data. It has a different evidence source from the submitted application score.

Applicants can report a correction through My Applications. The Employer sees the report separately from the extraction. Reports do not alter the score. Applicants can withdraw screening and ranking consent, which clears the shared extraction and score for that application and retains its submitted PDF for manual review. Withdrawal cannot recall a request already sent to Gemini. The private extraction cache is account-scoped and has no automatic expiry. Restoring consent on one application does not restore scores on older ones. Automated correction-based score revisions, retention scheduling, and removal of unreferenced Storage versions still require implementation. Review these limits before release.

The old `/applicant/resume-analysis` page redirects to `/applicant/profile#resume`. The standalone analysis endpoint and coaching controls have been removed. The former screening and ranking sections below document the earlier release and describe the scorer semantics carried forward.

Apply `20261205000200_automatic_resume_screening.sql` only with explicit authorization and coordinate the app cutover. The migration depends on `20261205000100_request_budgets_and_listing_order.sql` for runtime limiting and revokes the legacy application write RPCs from authenticated users. Run the local Employer database suite and `node --env-file=.env.local tests/employer/resume-live.mjs --automatic` before reviewing a hosted Preview. Use fictional data exclusively.

### Phase 2 local verification

| Check | Observed result |
| --- | --- |
| Build and static checks | ESLint, TypeScript and the production build passed. |
| Unit and database checks | Four unit tests and all three database suites passed. The Employer suite passed all 22 semantic labels plus versioned submission, duplicate denial, consent separation, rate budgets, cached extraction reuse, stale-lease recovery, failed-screening handling and company isolation. |
| Live Gemini | Generated complete and sparse PDFs passed. Output included evidenced skills, education, experience, a certification and a project where present. The sparse fixture did not gain qualifications from an embedded instruction. |
| Browser fixtures | Auth, Applicant file management, Employer onboarding, private submitted résumé access, shortlisting and Admin MFA passed. The focused browser workflow verified that the fictional PDF earned a score independently of the saved profile and that a Gemini HTTP 429 left the application visible and unranked. |

The provider test exercises live Gemini with fictional documents, and the browser uses local Auth, Storage and Gemini fixtures. A hosted deployment with the new migration has yet to be verified.

## Original standalone screening workflow (historical)

The Applicant-only endpoint `POST /applicant/resume/analysis` requires an active verified Applicant, the application origin, and affirmative consent for a fictional PDF. It downloads the current account's private resume and validates the PDF bytes. When private Storage refuses the session download, the endpoint first checks that the exact file is visible under that Applicant's Storage policy. It then uses the configured server-side Storage reader for that exact path. Generic binary response metadata does not invalidate a readable PDF. This path still requires the existing resume Storage credential.

Gemini 3.1 Flash-Lite accepts the PDF and a generated JSON response schema. The wrapper rejects blocked, incomplete, oversized, invalid, and failed responses. The interface handles provider rate limits and timeouts and keeps manual profile editors available. The PDF is untrusted input. The prompt excludes document instructions, protected traits, and contact information. Gemini has no tools or write access. Applicants can edit, confirm, or dismiss proposals. Only explicitly saved entries reach the profile tables.

| Field | Schema |
| --- | --- |
| Skills | Up to 12 objects with name and a supporting excerpt |
| Education | Up to six rows with nullable institution, degree or credential, field and dates, plus an excerpt |
| Work experience | Up to six rows with nullable employer, position, responsibilities and dates, up to eight relevant skills, plus an excerpt |
| Feedback | One to three private improvement suggestions |

Ambiguous standalone years remain in evidence with no inferred start or end. Explicit partial dates remain visible during review. The profile editor needs an accurate complete start date before an Applicant can save an entry. No placeholder dates are fabricated. Suggestions and coaching are returned only to the Applicant. The application snapshot never uses raw Gemini output.

## Semantic matching and ranking

Preview and submission call the same versioned database scorer, `concept-v1`. This is a small compositional domain matcher. It recognizes supported actions and objects jointly, then maps paraphrased evidence to a broader requirement concept. For example, producing reports with SQL supports database querying, responsive interface development supports frontend development, and reconciling warehouse stock supports inventory control. A bare technology mention earns no broader inference, and a broad concept does not prove the use of a requested technology. Negated and learning-only statements fail the evidence gate. There is no similarity number or embedding threshold. Semantic credit requires both a supported action/object interpretation and the corresponding requirement concept.

The alternative considered was a lightweight pretrained sentence transformer such as all-MiniLM-L6-v2. It creates dense embeddings and would need a pinned model runtime and separately calibrated thresholds. Keeping scoring inside the database transaction allows an identical result in previews and at application submission without shipping a model, creating a paid dependency, or sending confirmed profile data to another service. The trade-off is limited English domain and phrasing coverage. Unknown paraphrases remain unevidenced. The example dataset does not establish broad accuracy, fairness, or suitability for automated hiring. [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)

| Requirement | Weight per item |
| --- | --- |
| Required skills and explicitly required qualifications | 4 |
| Explicit education and experience | 3 |
| Preferred qualifications | 1 |

Each required skill is a separate item. Free-text qualification fields split on newlines and semicolons. Repeated labels in the same group count once. Compound criteria are handled conservatively. Exact and equivalent matches earn 100% of an item's weight. A related concept earns 50%. Missing evidence earns zero. The app rounds `100 × earned points ÷ available points`. This measures compatibility evidence, with no probability or automated outcome implied. Clearly sensitive criteria are excluded. Names, contact details, photographs, and profile demographics are outside the scorer. Industry-specific abbreviations and complex Boolean requirements can need human interpretation.

Education uses completed structured education entries. An explicit duration such as “2 years of Analyst” uses completed months in one relevant dated experience entry. Overlapping roles are never added together, and an unstated end date earns no duration credit. Education and duration wording outside the supported patterns can remain unevidenced.

The job review sorts by descending stored percentage, then ascending application time and Applicant ID. Older or unshared applications appear after scored applications, with the earlier basic skill match still visible when it exists. Recommendations require at least one scored required item, evidence for every scored required item, and a score of 75% or higher. Related evidence earns partial credit, so it can support a recommendation alongside stronger evidence. Employer confirmation is required to shortlist or decline.

## Storage and release

The Applicant can opt in to sharing confirmed qualifications and the compatibility breakdown with a specific company when applying. The application stores the requirements, per-item category and points, safe confirmed evidence labels or derived duty concepts, version and score. No unapproved extraction, private coaching, or raw duty excerpt is shared through the score. Existing applications and applicants who decline the optional consent retain their existing visibility and have no new shared score. Applicant previews are authenticated and scoped to the requesting Applicant. Existing RLS continues to constrain applications and resumes to authorized parties.

Use the unpaid Gemini API only for fictional resumes. The consent declaration cannot independently prove that a PDF is fictional. Production screening of real personal information is outside the validated setup. [Gemini API pricing and data use](https://ai.google.dev/gemini-api/docs/pricing)

## Evaluation and objective compliance

Run the fictional provider test with `node --env-file=.env.local tests/employer/resume-live.mjs`. It generates the labeled complete and sparse/injection PDFs in memory, uses the live structured schema and validator, and reports only boolean checks. Run the existing Employer database suite with PGlite to exercise the SQL matcher on `tests/employer/semantic-pairs.json`.

| Official objective | Implementation | Evidence |
| --- | --- | --- |
| 1. Screen resumes | Private PDF retrieval, structured Gemini extraction, evidence and Applicant review | Both live fictional PDFs passed the labeled checks for full extraction, missing fields, ignored document instructions, and feedback. |
| 2. Match qualifications semantically | Directional compositional concept rules with exact, equivalent, related and missing categories | All 22 labeled fictional pairs passed, including supported paraphrases, negations and distractors. |
| 3. Rank candidates | Versioned weighted scores and per-item evidence stored on consented applications | Database tests verify role isolation, immutable snapshots, reproducibility, weighted scoring, and tie order. |
| 4. Support Employer review | Candidate summaries, compatibility breakdowns, recommendations, and confirmed status changes | Browser tests exercise review and status controls. Database tests cover recommendation eligibility and company isolation. |
