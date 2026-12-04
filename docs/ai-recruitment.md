# AI recruitment intelligence

## Screening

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
