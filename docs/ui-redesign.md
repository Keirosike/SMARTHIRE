# SmartHire interface redesign

The interface uses the SmartHire logo, Plus Jakarta Sans with Segoe UI and Arial fallbacks, and a neutral gray workspace canvas with white cards. The existing landing photograph remains behind the hero copy and search form.

| Token | Value | Use |
| --- | --- | --- |
| `--blue` | `#0a66c2` | Primary actions and focus |
| `--blue-dark` | `#004182` | Hover, links, and emphasis |
| `--pale` | `#e8f3ff` | Selected records and identity accents |
| `--tint` | `#f3f4f6` | Workspace canvas |
| `--ink` | `#191919` | Main text |
| `--muted` | `#666666` | Supporting text |
| `--line` | `#dce0e5` | Card borders |

Use 24 px semibold page headings, 20 px section headings, and 14 px body text with a 1.5 line height. Shared controls use 16 px inputs, rounded buttons, and visible focus outlines. Use the shared workspace panels and disclosure controls for cards and collapsible navigation.

Job search uses a full-width search form, collapsible filters on small screens, and a filter sidebar on wide screens. Job selection stays in the URL with the search and pagination state. Desktop users can review the selected job beside the listing, and mobile users open the established direct detail route.

Applicant home uses the shared gray canvas, a full-width search banner, a central feed of job cards, and a profile and résumé rail on wide screens. Phones stack these sections. The professional profile uses an initials avatar, a decorative cover, an About section, and section editors. PDF previews open from the existing authenticated endpoint in a separate tab, consistent with its anti-framing policy.

Employer candidate and shortlist pages share a split review layout. On mobile, the selected candidate opens in a dedicated view within the same route, with a back link that retains the current filters. Selection is limited to the current company-scoped results page. The score breakdown and decision confirmation still use the existing evidence and actions.

The Employer and Admin workspaces use the shared gray canvas, centered desktop shortcuts, account control, and responsive card grid. Employer cards show real listing status and application counts. Admin management cards retain existing search, status, pagination, MFA, and action confirmations. The redesign adds no database fields or public private-file URLs.

White navigation cards distinguish the workspace rail from the gray page background. Applicant, Employer, and Admin share the same rail treatment with active-state highlights. Employer registration uses a matching navigation card beside the form on desktop and below it on phones. Applicant signup and sign-in use centered forms.

Job details, application tracking, profile setup, résumé analysis, company onboarding, job editing, candidate review, Admin management, account settings, and the not-found screen use the shared blue page banner. Authentication screens use a compact version within the form card. The home page keeps its photo hero.

Run `tests/responsive/browser.mjs` with `SMARTHIRE_TEST_AXE=1` to generate fictional-fixture screenshots and run automated accessibility checks. The script prints the screenshot directory when it finishes. Capture comparisons include landing, job discovery, job details, Applicant home, candidate review, and Admin management.

Representative fixtures include `selected-job-1440.png`, `jobs-390.png`, `applicant-home-1440.png`, `ranked-candidates-1440.png`, `candidate-review-390.png`, and `admin-users-1440.png`. The screenshots are local test artifacts and are excluded from the source changes.

The reference-led dashboard revision passed 44 focused viewport checks across Applicant home, Employer overview, Admin dashboard, and Admin user management. The matrix covered all 11 configured widths from 320 px to 1920 px, with axe checks enabled.
