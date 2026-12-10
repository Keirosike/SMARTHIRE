# SMARTHIRE AGENT
## Project Documentation

### 1. Project Overview

SmartHire Agent is a web-based recruitment management system developed to improve the recruitment and applicant evaluation process through artificial intelligence and automated qualification matching. The system provides a centralized platform where applicants can create accounts, submit their qualifications, upload resumes, browse available job opportunities, and monitor their application status. Employers can manage company information, publish job vacancies, review applicant qualifications, compare compatibility scores, and confirm candidate shortlisting decisions.

The system combines traditional recruitment management functionalities with AI-assisted resume screening and semantic skill matching. It aims to reduce the manual effort required to review applications while providing employers with organized information that supports candidate evaluation and recruitment decisions.

SmartHire Agent is developed using Next.js App Router, TypeScript, Tailwind CSS, Supabase Authentication, PostgreSQL, private Supabase Storage, and Gemini 3.1 Flash-Lite. These technologies support the development of the web application, user authentication, database management, document storage, and AI-assisted recruitment processes.

The system follows a role-based workspace structure consisting of three primary user types: Applicant, Employer, and Administrator. Each user type has different functionalities and permissions depending on their responsibilities within the recruitment process.

### 2. Background and Rationale

Recruitment involves several activities, including publishing job vacancies, receiving applications, reviewing resumes, evaluating applicant qualifications, and selecting suitable candidates. These activities can become time-consuming when employers manually examine numerous resumes and compare each applicant against the requirements of a particular position.

Manual resume evaluation may also result in inconsistent assessments, especially when applicants describe similar skills and experiences using different terms. Employers need an organized approach to identify relevant qualifications and compare available evidence against the requirements of a job posting.

SmartHire Agent was developed to address these challenges by providing an integrated recruitment platform with automated resume screening and semantic qualification matching.

Through the system, applicants can maintain their professional information and submit applications electronically. Employers can review extracted qualifications and use compatibility results as additional information during candidate evaluation. The system also provides candidate ranking and shortlisting capabilities while keeping final recruitment decisions under employer control.

The integration of AI is intended to assist the recruitment process rather than completely replace human evaluation. Generated screening results and compatibility assessments remain subject to review and verification.

### 3. Problem Addressed

SmartHire Agent addresses several challenges associated with conventional recruitment processes:

**3.1 Manual Resume Screening**

Reviewing resumes individually requires employers to examine applicant information and identify relevant qualifications. This can require considerable time, particularly when a job posting receives multiple applications.

**3.2 Difficulty in Comparing Qualifications**

Applicants may describe similar skills using different words or expressions. Direct keyword comparisons may fail to recognize equivalent qualifications.

**3.3 Disorganized Application Monitoring**

Employers and applicants need a centralized way to manage recruitment information, including job postings, submitted applications, screening results, and application decisions.

**3.4 Limited Recruitment Evaluation Support**

Employers need organized information that helps them compare applicant qualifications against specific job requirements. Without structured evaluation, reviewing applicants may become inconsistent.

**3.5 Need for Secure Recruitment Information Management**

Applicant resumes and personal information must be protected through appropriate authentication, authorization, ownership validation, and database security policies.

### 4. Project Objectives

#### 4.1 General Objective

To develop SmartHire Agent, a web-based system that uses generative AI to automate resume screening, semantic skill matching, candidate ranking, and shortlisting, helping employers hire faster and more consistently.

#### 4.2 Specific Objectives

1. To develop an automated resume screening feature that extracts applicants' skills, education, and work experience from uploaded resumes.
2. To implement a semantic skill matching feature that identifies relevant and equivalent qualifications based on job requirements.
3. To develop a candidate ranking feature that evaluates and compares applicants based on their qualifications and compatibility with job requirements.
4. To provide an applicant management feature that allows applicants to register, maintain their information, upload resumes, browse job opportunities, and monitor application decisions.
5. To provide an employer management feature that allows employers to manage company information, publish job vacancies, review applicant qualifications, and confirm shortlisting decisions.
6. To implement administrative features for managing user accounts and monitoring recruitment activities.
7. To implement appropriate authentication, authorization, and data protection mechanisms to secure recruitment information.

### 5. Intended Users

SmartHire Agent is designed for three primary categories of users.

#### 5.1 Applicants

Applicants are individuals seeking employment opportunities through the platform.

Their available functionalities include:

- Creating an account through the registration process.
- Verifying their email address.
- Completing mandatory applicant onboarding.
- Managing their applicant profile.
- Uploading and managing a private PDF resume.
- Browsing published job opportunities.
- Viewing job compatibility information.
- Submitting job applications.
- Monitoring resume screening results and application decisions.
- Reporting corrections to qualifications in the My Applications section.

#### 5.2 Employers

Employers are organizations or authorized representatives responsible for publishing vacancies and evaluating applicants.

Their available functionalities include:

- Creating and managing employer accounts.
- Completing company onboarding.
- Managing company information.
- Creating and publishing job listings.
- Reviewing submitted job applications.
- Viewing consented applicant qualifications.
- Comparing candidate compatibility scores.
- Reviewing provisional resume screening results.
- Confirming candidate shortlisting decisions.
- Managing recruitment activities associated with their company.

#### 5.3 Administrators

Administrators are responsible for overseeing the platform and managing user accounts and recruitment activities.

Their available functionalities include:

- Accessing the administrative workspace.
- Verifying an authenticator before accessing protected administrative functions.
- Monitoring recruitment activities.
- Suspending user accounts.
- Restoring suspended accounts.
- Closing published job listings.
- Managing platform-related administrative operations.

### 6. System Features and Functional Modules

SmartHire Agent is organized into several functional modules that support the recruitment process.

#### 6.1 Applicant Management Module

This module handles applicant registration, authentication, onboarding, and profile management.

Applicants must complete the required onboarding process before accessing the applicable recruitment functionalities. They can maintain their information and manage their private PDF resume through the platform.

The module also provides access to published job opportunities, compatibility previews, application submissions, and application monitoring.

#### 6.2 Employer Management Module

The employer management module provides the functionalities needed by employers to establish and manage their company presence.

Employers complete company onboarding and maintain their company information. Authorized employers can access their company's recruitment activities and manage job listings associated with their organization.

#### 6.3 Job Posting Management Module

This module allows employers to create, manage, and publish job opportunities.

Job listings contain the requirements and qualifications that applicants should possess when applying for a particular position.

Employers can manage their published listings, while applicants can browse available opportunities and review the relevant job information.

#### 6.4 Resume Management Module

The resume management module allows applicants to upload and manage their PDF resumes.

Uploaded documents are maintained in private Supabase Storage. Access to these documents is handled through authorized application workflows rather than unrestricted public file access.

The system uses the submitted resume as the source document for the applicable screening process.

#### 6.5 AI-Assisted Resume Screening Module

The resume screening module uses Gemini 3.1 Flash-Lite to assist in extracting relevant information from submitted resumes.

The screening process is designed to identify qualifications such as:

- Technical and professional skills.
- Educational background.
- Work experience.
- Other relevant qualifications supported by the submitted document.

The optional AI screening workflow evaluates versioned PDF documents after application submission. The workflow is also configured for fictional-document evaluation during testing.

AI-generated qualifications are treated as provisional evidence. Employers are expected to review the extracted information before relying on it during recruitment decisions.

#### 6.6 Semantic Skill Matching Module

The semantic matching module compares applicant qualifications against the requirements of a job posting.

Instead of relying exclusively on exact keyword matches, the system uses a local, versioned matching implementation to classify qualification evidence into four categories:

- **Exact Match:** The applicant's qualification directly matches the stated job requirement.
- **Equivalent Match:** The applicant has a qualification that represents an equivalent skill or concept.
- **Related Match:** The applicant has related evidence that partially supports the requirement.
- **Missing Evidence:** The submitted qualifications do not provide sufficient evidence for the requirement.

Related evidence receives half credit in the matching calculation.

The system uses weighted qualification scores to summarize the available evidence. When applicable, the scores are persisted at application submission to maintain a consistent evaluation record.

Semantic coverage is currently limited to supported English concepts. Therefore, compatibility percentages represent the available qualification evidence and should not be interpreted as a guarantee of applicant suitability.

#### 6.7 Candidate Ranking Module

The candidate ranking module provides employers with an organized way to compare applicants based on their available qualifications and compatibility results.

The system uses the matching information and weighted scores to help identify applicants whose submitted qualifications correspond to the requirements of a particular job.

Ranking is subject to a separate opt-in process. The results are intended to support employer evaluation rather than independently determine hiring outcomes.

#### 6.8 Candidate Shortlisting Module

This module allows employers to confirm which applicants should be considered for further recruitment evaluation.

Employers can review applicant qualifications, screening information, and compatibility results before making shortlisting decisions.

The system does not automatically finalize hiring decisions. Employers retain responsibility for confirming recruitment workflow decisions.

#### 6.9 Administrative Management Module

The administrative module provides tools for monitoring and managing platform activities.

Administrators can access protected administrative functions after authenticator verification. They can suspend or restore accounts and close published job listings when necessary.

These controls help maintain the integrity and proper management of the recruitment platform.

### 7. Technologies Used

SmartHire Agent uses a modern web development technology stack.

#### 7.1 Frontend Technologies

**Next.js App Router**

Next.js is used as the primary web application framework. It provides application routing, page organization, server-side functionality, Route Handlers, and Server Actions.

**TypeScript**

TypeScript is used to provide static typing and improve the consistency and maintainability of the application's code.

**Tailwind CSS**

Tailwind CSS is used to develop the application's user interface through utility-based styling. It supports the implementation of responsive layouts and reusable interface components.

#### 7.2 Backend and Database Technologies

**Supabase**

Supabase provides backend services for authentication, database access, and file storage.

**PostgreSQL**

PostgreSQL serves as the primary relational database for storing application information, user records, company information, job listings, and recruitment-related data.

**Supabase Authentication**

Supabase Authentication manages user authentication and supported account verification and recovery workflows.

**Supabase Storage**

Private Supabase Storage is used to maintain uploaded PDF resumes and other company-related documents.

#### 7.3 Artificial Intelligence Technology

**Gemini 3.1 Flash-Lite**

Gemini 3.1 Flash-Lite is integrated into the optional AI-assisted resume screening workflow. It supports the processing of fictional PDF documents during evaluation and the extraction of relevant applicant qualifications.

**Local Semantic Matching Implementation**

The system also uses a local, versioned qualification matcher to evaluate the relationship between applicant qualifications and job requirements. This matching process classifies evidence into exact, equivalent, related, and missing categories.

#### 7.4 Development and Deployment Tools

The project uses GitHub for source code management and version control. Vercel is the intended deployment platform for hosting the Next.js application.

Node.js is used as the JavaScript runtime environment during local development.

### 8. System Architecture

SmartHire Agent follows a web-based application architecture composed of frontend interfaces, server-side application logic, database services, authentication services, file storage, and AI-assisted processing.

The main architectural components are:

**Frontend Layer**

The frontend provides the user interfaces for applicants, employers, and administrators. Users interact with the application through the appropriate workspace and available functionalities.

**Application Layer**

Next.js pages, Route Handlers, and Server Actions handle application requests, validate sessions, process inputs, and coordinate operations between the frontend and backend services.

**Authentication and Authorization Layer**

Supabase Authentication manages user sessions. Additional server-side checks validate user permissions, verified-email requirements, ownership rules, and protected administrative operations.

**Database Layer**

PostgreSQL stores structured recruitment information. Row Level Security policies help enforce access restrictions at the database level.

**File Storage Layer**

Private Supabase Storage maintains uploaded resumes and company-related documents. Access is provided through authorized application workflows.

**AI Processing Layer**

The optional Gemini workflow processes versioned PDF documents for resume screening. The local semantic matcher evaluates qualification evidence against job requirements and generates compatibility information.

### 9. Database Design and Data Management

The system uses PostgreSQL through Supabase to maintain structured recruitment information.

Database operations are managed through ordered SQL migrations. These migrations serve as the authoritative source of the database schema and its changes.

The database supports the relationships and operations needed for applicant management, employer management, company information, job listings, resumes, and recruitment applications.

Foreign-key relationships maintain connections between related records. Database access is further controlled through Row Level Security policies, ownership validation, and application-level authorization.

For database documentation, the project includes the following supporting references:

- Database Structure: `docs/database-schema.md`
- Entity Relationship Diagram: `docs/database-erd.md`
- Security Policies: `docs/security-policies.md`

The ordered SQL migration files should be used when verifying the actual table definitions, columns, constraints, and foreign-key relationships.

### 10. Security and Privacy Implementation

Security and privacy are important considerations because SmartHire Agent handles applicant information, resumes, company records, and recruitment activities.

The application implements multiple security measures.

**10.1 Authentication**

Users must authenticate before accessing protected application functionalities. Supabase Authentication manages the supported authentication workflows.

**10.2 Email Verification**

Verified-email checks are applied to relevant application operations to help ensure that users complete the required account verification process.

**10.3 Role-Based Authorization**

The system distinguishes Applicant, Employer, and Administrator workspaces. Access to protected functions is determined by the user's role and authorization.

**10.4 Row Level Security**

PostgreSQL Row Level Security policies restrict database operations based on the applicable access rules.

**10.5 Ownership Validation**

Server-side application logic validates ownership before processing protected operations. This helps prevent users from accessing or modifying records that do not belong to them.

**10.6 Private File Storage**

Uploaded resumes are maintained in private Supabase Storage. Resume access is handled through authorized application workflows instead of unrestricted public access.

**10.7 Administrative Protection**

Protected administrative functions require authenticator verification. This provides an additional security measure for sensitive administrative activities.

**10.8 Input and Session Validation**

Next.js application routes, Route Handlers, and Server Actions validate sessions and application inputs before processing requests.

### 11. System Installation and Configuration

The following procedures describe how to prepare the development environment and run SmartHire Agent locally.

#### 11.1 System Requirements

The development environment requires:

- Node.js 22.x
- npm
- Git
- A code editor such as Visual Studio Code
- A Supabase project
- Gemini API credentials for optional AI screening evaluation

A disposable Supabase database is recommended for development and testing.

#### 11.2 Repository Setup

Clone the project repository:

`git clone https://github.com/Keirosike/SMARTHIRE.git`

Navigate to the project directory:

`cd SMARTHIRE`

Install the required dependencies:

`npm ci`

#### 11.3 Environment Configuration

Create a local environment configuration file by copying `.env.example` to `.env.local`.

Configure the required Supabase URL, publishable key, server-only recovery secret, and application origin.

The server-only recovery secret must contain at least 32 characters. The `APP_ORIGIN` value must match the browser origin used by the application.

Configure the matching server credentials required for testing resume Storage, company logos, and historical company documents.

For optional Gemini evaluation, configure:

- `GEMINI_API_KEY`
- `GEMINI_MODEL` (optional)

Actual environment variable names and requirements must follow the repository's `.env.example` and deployment documentation.

#### 11.4 Database Preparation

Apply the repository's ordered SQL migrations to the disposable Supabase database.

Verify that the required tables, relationships, database functions, and security policies have been created.

#### 11.5 Running the Application

Start the local development server:

`npm run dev`

Open the application through:

`http://localhost:3000`

The application can then be accessed through a supported web browser.

### 12. System Testing and Verification

SmartHire Agent includes development and verification procedures intended to evaluate application reliability, code quality, and functionality.

The following commands are used for project verification:

**Linting**

`npm run lint`

Checks the source code for applicable coding and linting issues.

**Type Checking**

`npm run typecheck`

Checks TypeScript code for type-related errors.

**Release Unit Tests**

`node --test tests/release.unit.mjs`

Executes the project's release-related unit tests.

**Production Build**

`npm run build`

Builds the Next.js application for production.

Additional testing procedures, including Playwright and PGlite setup, are documented in the repository's authentication and local verification guide.

The team should also perform functional testing of the applicant, employer, and administrator workflows, including authentication, resume management, job posting, application submission, screening, matching, ranking, and access restrictions.

### 13. Deployment and Version Control

GitHub is used to maintain the source code and development history of SmartHire Agent.

The project repository is:

https://github.com/Keirosike/SMARTHIRE

GitHub provides version control and allows the development team to maintain changes to the application's source code.

Vercel is used as the intended hosting platform for the Next.js application. Deployment requires the correct environment variables, database configuration, and application settings.

The release process involves coordinating changes across GitHub, Supabase, and Vercel.

The deployment procedure includes:

1. Reviewing the latest source code changes.
2. Applying the required database migrations.
3. Configuring production environment variables.
4. Deploying the application through Vercel.
5. Checking the production build.
6. Testing important application workflows.
7. Verifying authentication, database operations, and authorized file access.

Additional deployment procedures are available in `docs/mvp-deployment.md`.

### 14. Project Documentation and Technical References

The repository contains additional technical documents that describe different parts of SmartHire Agent.

| Document | Description |
|---|---|
| `PRODUCTION_READINESS.md` | Optimization audit, migration order, and release checklist |
| `docs/applicant-onboarding.md` | Applicant onboarding process |
| `docs/ai-recruitment.md` | AI recruitment architecture and evaluation |
| `docs/database-schema.md` | Database structure |
| `docs/database-erd.md` | Entity Relationship Diagram |
| `docs/security-policies.md` | Database and application security policies |
| `docs/authentication.md` | Authentication and local verification procedures |
| `docs/release-readiness.md` | Release readiness results and remaining limitations |
| `docs/mvp-deployment.md` | Deployment procedures |
| `docs/system-reliability.md` | System reliability and Chrome testing guide |

These documents provide additional information for understanding, maintaining, testing, and deploying the application.

### 15. Current Limitations

Although SmartHire Agent provides AI-assisted recruitment functionalities, certain limitations should be considered.

**15.1 Language Support**

Semantic qualification matching is currently limited to supported English concepts. Other languages and unsupported expressions may not be recognized accurately.

**15.2 AI Screening Evaluation**

The Gemini free-tier workflow has been tested using fictional PDF documents. Testing with actual hosted documents and production credentials requires an approved hosted smoke test.

**15.3 Provisional Screening Results**

AI-extracted qualifications are provisional and may require correction or verification. Employers must review applicant evidence before making recruitment decisions.

**15.4 Compatibility Score Interpretation**

Compatibility percentages summarize the available qualification evidence. They do not independently measure a person's overall ability, work performance, or suitability for employment.

**15.5 Production Verification**

Actual hosting, email delivery, and private document downloads require additional approved production testing to verify their behavior in the hosted environment.

### 16. Conclusion

SmartHire Agent provides an integrated web-based platform for managing recruitment activities and supporting applicant evaluation. By combining applicant and employer management, job posting, resume screening, semantic qualification matching, candidate ranking, and shortlisting, the system aims to make recruitment activities more organized and efficient.

The use of Next.js, TypeScript, Tailwind CSS, Supabase, PostgreSQL, private file storage, and Gemini 3.1 Flash-Lite supports the implementation of the system's core functionalities.

The system also incorporates security measures such as authentication, verified-email checks, ownership validation, Row Level Security, and protected administrative operations to help safeguard recruitment information.

Overall, SmartHire Agent demonstrates how web development technologies and AI-assisted processes can support recruitment management while maintaining human oversight in applicant evaluation and hiring decisions.