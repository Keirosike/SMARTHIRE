# SmartHire entity relationships

`auth.users` is managed by Supabase. The initial migration adds the other three entities in this diagram.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "has via trigger and backfill"
    PROFILES ||--o{ COMPANY_MEMBERS : "belongs as employer"
    COMPANIES ||--o{ COMPANY_MEMBERS : "has"

    AUTH_USERS {
        uuid id PK
    }
    PROFILES {
        uuid id PK, FK
        profile_role role
        account_status account_status
        text display_name
    }
    COMPANIES {
        uuid id PK
        text slug UK
        text name
    }
    COMPANY_MEMBERS {
        uuid company_id PK, FK
        uuid profile_id PK, FK
        profile_role profile_role FK "generated employer"
    }
```

Deferred hiring relationships. A submitted application can reference one resume version owned by its applicant. Standalone shortlists are optional and omitted from the diagram.

```mermaid
erDiagram
    COMPANIES ||--o{ JOBS : posts
    PROFILES ||--o{ RESUMES : owns
    PROFILES ||--o{ APPLICATIONS : submits
    JOBS ||--o{ APPLICATIONS : receives
    RESUMES o|--o{ APPLICATIONS : attaches_to
    PROFILES ||--o{ APPLICANT_SKILLS : lists
    SKILLS ||--o{ APPLICANT_SKILLS : categorizes
    JOBS ||--o{ JOB_SKILLS : lists
    SKILLS ||--o{ JOB_SKILLS : categorizes
    RESUMES ||--o{ RESUME_EXTRACTIONS : has
    APPLICATIONS ||--o{ CANDIDATE_SCORES : has
    PROFILES ||--o{ NOTIFICATIONS : receives
    PROFILES o|--o{ AUDIT_LOGS : acts
```
