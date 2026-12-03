# Employer management MVP

## Onboarding and access

Use **Get Started as an Employer** to register with email. Verify the six-digit email OTP to open the Employer Dashboard. Google and existing Applicants can choose Employer access after sign-in. That confirmation changes only the signed-in user's own Applicant role to Employer. Existing Applicant records stay stored and remain protected by role policies.

Complete Company Information, Location and Contact Details, and Employer Representative. The dashboard shows progress, and saving step three opens **Manage jobs**. Company name, industry, size, type, description, address, city, province, company email, company phone, and representative details are required. Website, social link, year established, and logo are optional. Profile completion describes the fields the owner supplied and does not certify a business.

An active Employer with a verified email, an owned company, and a complete profile can create and publish jobs and manage applications. Drafts are private. Public listings are paused and Employer access to applications is blocked if the owner is suspended or the profile becomes incomplete. Applicants can still see their own submitted application status while their accounts remain active. Existing records are preserved.

Logo uploads continue to use the private `company-logos` bucket. Existing registration PDFs and permits remain private and available under **Previously uploaded company documents** to the owner. The `SUPABASE_COMPANY_VERIFICATION_STORAGE_KEY` continues to support authorized download fallback for historical files. The onboarding flow does not collect new verification documents.

## Admin Dashboard

An active Admin completes MFA to see recent Applicant and Employer accounts, companies, and jobs. Account management supports suspending and restoring Applicants and Employers. Admin accounts cannot be changed through these controls. The monitoring overview excludes applicant resumes, applications, and contact details.

## Deployment and verification

`20261203000100_employer_self_onboarding.sql` adds the self-enrollment, draft, and MFA administration functions. It retires preliminary requests and company verification submissions while preserving existing accounts, companies, historical requests, documents, and recruitment records. Apply it only after approval, before deploying the corresponding application.

Test OTP to Employer onboarding, profile completion, private archived downloads and logo access, draft privacy, publication, applying, shortlisting, MFA-protected suspension, and restoration. Check that a suspended owner cannot read applications and that their listing is absent from the public board. Verify privacy with a second Employer.
