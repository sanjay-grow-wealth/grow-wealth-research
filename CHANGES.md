# Grow Wealth Research 2.1.0 change list

## Homepage update

The homepage now opens directly with the existing risk notice. Removed the separate chart dialog, its timer and its styles. The browser tests check the first visit and a same-tab reload. The original 2.1.0 release notes below describe the earlier package.

## Original 2.1.0 release

Use the complete ZIP or merge every path below into the existing GoDaddy repository. Preserve the existing Git history, credentials, database, pricing and any later custom edits. Compare your branch first. The baseline here is Grow_Wealth_Research_GoDaddy.zip. No files were deleted.

## Dependencies and order of deployment

1. Use Node 22.18 or later, with the updated package.json and package-lock.json together. Run npm ci. The direct otpauth and qrcode dependencies were removed. No separate Razorpay npm package is needed. The browser loads Standard Checkout when requested and the server calls the Orders, Payments and Refunds APIs with Node fetch.
2. Merge the routes, engine, UI and styles together. The app reads config/pricing.csv and uses the existing lib/prices.mjs, lib/seed.mjs, lib/server/http.mjs, lib/server/notifications.mjs and lib/server/kyc.mjs. Keep the public and branding directories. The original pricing file, client artwork and WhatsApp destination are preserved.
3. Back up MySQL, then follow GODADDY.md. The app adds the payment notification template if absent. No destructive SQL import, bootstrap reset or new owner is required for the existing deployment. Preserve the current owner credentials, session secret and GoDaddy DB variables.
4. Configure the Razorpay Test Mode key pair and a dedicated webhook secret. Leave KYC_PROVIDER disabled. Confirm payment capture and subscriber records using TESTS.md. A sandbox receipt is never a paid research entitlement.

## Paths relative to package.json

38 paths differ. 5 are new and 25 are unchanged.

| Path | Change | Purpose |
| --- | --- | --- |
| `.env.example` | Updated | Documents the sandbox settings and password-only owner setup. |
| `CHANGES.md` | Added | File and dependency list for the upgrade. |
| `GODADDY.md` | Updated | Update instructions, rollback precautions, exact keys and webhook events. |
| `HOSTINGER.md` | Updated | Keeps the optional alternate host guide consistent with this release. |
| `OPERATIONS.md` | Updated | Staff permissions, renewal, refunds, pricing and launch checks. |
| `README.md` | Updated | Customer journey, local development and current limits. |
| `TESTS.md` | Updated | Completed checks, local fixture instructions and merchant verification. |
| `app/[[...slug]]/page.js` | Updated | Loads the signed-in workspace through WorkspaceLoader. |
| `app/api/desk/route.js` | Updated | Verifies the customer session, creates orders and reconciles Razorpay operations with MySQL. |
| `app/api/health/route.js` | Updated | Reports sandbox or off and the paid-access lock without exposing keys. |
| `app/api/notifications/route.js` | Updated | Checks due reminders and handles databases containing subscriptions. |
| `app/api/razorpay/webhook/route.js` | Updated | Validates the original body, reconciles events and schedules notifications. |
| `app/error.js` | Updated | Shows recovery instructions for interrupted checkouts. |
| `app/globals.css` | Updated | Chart animation, scroll rendering, checkout styling and reduced motion. |
| `components/Billing.js` | Updated | Customer and finance views for receipts, terms, renewals, refunds and reference records. |
| `components/Crm.js` | Updated | Subscriber and lead views with preview plan status. |
| `components/FAQ.js` | Added | Separately loaded interactive FAQ search. |
| `components/Files.js` | Updated | Branded downloadable receipt with a clear sandbox disclosure. |
| `components/MarketIntro.js` | Added | Skippable 2.9 second chart with Escape support. |
| `components/Policies.js` | Updated | Terms and notices for sandbox billing, refunds and deferred onboarding. |
| `components/Shared.js` | Updated | Sequences the intro and notice, refreshes state and shares UI controls. |
| `components/Site.js` | Updated | Defers the FAQ and off-screen sections, keeps core landing content available. |
| `components/Subscribe.js` | Updated | Plan selection, account return, password login, Razorpay Checkout and recovery. |
| `components/Workspace.js` | Updated | Owner and customer navigation, account summaries and launch controls. |
| `components/WorkspaceLoader.js` | Added | Splits the desk bundle from public routes. |
| `lib/catalog.mjs` | Updated | Shared term logic, event names and navigation. |
| `lib/engine.mjs` | Updated | Server rules for accounts, eligibility, quotes, state transitions, CRM, refunds and reminders. |
| `lib/server/database.mjs` | Updated | Adds the payment notification template safely to existing storage and exposes checkout availability. |
| `lib/server/payments.mjs` | Updated | Gateway API calls, timeouts, signature checks, INR amount verification, capture and refund reconciliation. |
| `lib/server/security.mjs` | Updated | Removes the owner authenticator requirement and retains password verification. |
| `next.config.mjs` | Updated | Security headers and routing for Razorpay and the canonical website address. |
| `package-lock.json` | Updated | Reproducible npm install after dependency changes. |
| `package.json` | Updated | Release version, scripts and dependencies. |
| `scripts/setup.mjs` | Updated | Fresh local installation with owner email and generated password. |
| `tests/api.mjs` | Updated | Checks permissions, order transitions, signed events and CRM workflows. |
| `tests/browser.mjs` | Updated | Exercises browser checkout, PDF, renewal, refund, intro, widths and accessibility. |
| `tests/provider.cjs` | Added | Opt-in, local-only provider fixture. No application runtime imports it. |
| `tests/workflows.test.mjs` | Updated | Unit coverage for billing, security and workflow rules. |
