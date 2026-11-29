# SmartHire database design

The applicant, employer, administrator, sign-in, and registration routes currently show placeholders. The landing page uses six fictional jobs from `data/sampleJobs.ts`. Those records illustrate job titles, companies, locations, work arrangements, and skills. They don't establish a production data model or seed dataset.

Supabase Auth owns identity, email, and credentials. Each Auth identity has one profile with one platform role. Employers can belong to multiple companies and companies can have multiple employers. All employers have the same membership permissions in this phase. Switching between applicant and employer capabilities on one account would require revisiting the single-role model.

## Initial migration

| Table | Design |
| --- | --- |
| `profiles` | UUID primary key references `auth.users.id`. Optional bounded display name, role enum, account status enum, and creation/update timestamps. New and existing Auth users receive an active applicant profile unless a profile already exists. |
| `companies` | Generated UUID primary key, required display name, unique lowercase slug, and creation/update timestamps. Company names may repeat. |
| `company_members` | Composite primary key on company and profile, plus creation timestamp. A generated employer discriminator and composite foreign key enforce employer-only membership. The reverse index on profile supports user lookups and cascading deletes. |

Deleting an Auth user cascades to their profile and memberships. Deleting a company cascades to its memberships. The application API has no hard-delete permission for profiles or companies. Changing an employer to another role requires removing their memberships first. Perform both steps in one transaction when changing a role and removing memberships together. Suspension blocks access while preserving membership so it can be restored by reactivation.

## Proposed later tables

Use UUID primary keys for standalone records and composite primary keys for pure joins. Use `timestamptz` for event times, bounded `text` for short labels, and explicit checks or enums for workflow states. Index foreign keys used for lookup or referential actions unless an existing index already covers them. Add workload-specific indexes when the associated API queries are designed.

| Table | Requirement and proposed design |
| --- | --- |
| `jobs` | Needed for publishing real job listings. Company FK, title, description, location, employment type, workplace arrangement, lifecycle status, and publication timestamp. Index company and published listing order. Keep employment type and workplace arrangement separate. |
| `resumes` | Needed when applicants can upload resumes. Applicant profile FK and unique private Storage object key. Treat rows as file versions and keep the submitted version associated with the application. |
| `applications` | Needed for submission and tracking. Job and applicant FKs, optional resume version FK, workflow status, and submission/update timestamps. Unique job/applicant pair for one application per job. A composite resume-owner FK should ensure the resume belongs to the applicant. Index applicant history and the job's application queue. |
| `skills` | Needed once structured skills power filtering or matching. Use a unique canonical key and a display label. |
| `applicant_skills` | Add with structured applicant profiles. Composite key on applicant profile and skill. |
| `job_skills` | Add with structured job requirements. Composite key on job and skill, with a required/preferred flag if needed. |
| `resume_extractions` | Defer until resume parsing ships. Resume FK, extractor version, processing state, and JSONB for versioned extraction output. Keep canonical skills in relational tables. |
| `candidate_scores` | Defer until ranking ships. Application FK, model/scoring version, timestamp, and bounded numeric score. Define uniqueness around application and scoring run when the scoring lifecycle is known. |
| `shortlists` | Defer a separate table unless employers need named lists or multiple lists per job. A shared shortlist can start as an application status. For multiple lists, use a list owned by a job and a join table to applications, with same-job integrity. |
| `notifications` | Defer until an in-app inbox exists. Recipient profile FK, event type, created/read timestamps, and minimal payload. Index unread deliveries by recipient. |
| `audit_logs` | Needed before day-to-day privileged operations ship. Append-only events with actor, action, target, and occurrence timestamp. Preserve actor attribution across account deletion according to the retention policy. Keep sensitive resume content and credentials out of event payloads. |

Future hiring records need explicit retention and deletion policies. In particular, decide how applicant erasure affects submitted resumes and how company closure affects application history before adding those foreign keys. Generate TypeScript database types from the deployed schema when application code starts consuming these tables.

See [the ERD](database-erd.md) and [access policies](security-policies.md).
