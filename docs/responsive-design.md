# SmartHire responsive design

Use the Inter Variable typeface and existing blue-and-white tokens. Start at 320 px with one-column forms and flexible containers. Add columns only when labels, values, focus outlines, and action buttons still fit. Shared upload controls keep the file chooser within its card. Dashboard disclosure panels provide collapsible navigation or checklists on smaller screens and remain visible in the desktop sidebar.

Keep touch targets at least 44 px where practical. Keep forms in the page’s scroll flow so focused inputs and submit buttons can be brought into view when the viewport shrinks. Provide visible keyboard focus, labelled controls, and keyboard-operable disclosures. Display long records as stacked cards or constrain overflow to a labelled, keyboard-reachable table region. Preserve text wrapping rather than hiding layout overflow.

## Automated coverage

Run `node tests/responsive/browser.mjs` with the mock browser dependencies described in the [authentication guide](authentication.md#local-verification). The suite uses Chromium and synthetic Supabase data. It tests widths of 320, 360, 375, 390, 412, 768, 1024, 1280, and 1440 px, reports geometry failures, and prints the output directory for representative screenshots.

It covers the landing page and expanded demo job details, the public job board and detail pages, sign-in and registration, Employer registration and role confirmation, signup OTP, password recovery and reset, Applicant profile steps, the Employer dashboard and company setup, the Admin monitoring dashboard, and MFA enrollment and verification. It also checks keyboard navigation, mobile menu and sidebar controls, and focused form controls in a 420 px-tall viewport.

The initial audit passed 198 viewport checks across 22 screen states and produced 11 screenshots. The combined Auth, Applicant, and Employer browser regressions, all three database regression suites, ESLint, TypeScript, and the isolated production build passed.

Chromium viewport resizing approximates a shortened screen. Native mobile keyboards and browser-owned confirmation dialogs need device checks. Job details currently open within the landing-page cards. The Employer setup has three steps, and historical company documents remain available in a collapsible archive.
