# Grow Wealth Research

**Release 2.0 · Enquiries, client support and CRM**

Start with [GODADDY.md](GODADDY.md) for the existing GoDaddy domain. It covers hosting with GoDaddy and connecting to other providers. Use [HOSTINGER.md](HOSTINGER.md) only if the application runs there. [OPERATIONS.md](OPERATIONS.md) covers the team, pricing sheet, notifications, integration boundaries and go-live review. [TESTS.md](TESTS.md) records the checks and limitations.

This version uses the Next.js App Router, JavaScript, React, Material UI, CSS, self-hosted fonts and MySQL-compatible InnoDB storage. Use Node.js 22.18 or later in the 22.x line, or Node.js 24. The project has no external database subscription requirement. The package contains source and a dependency lockfile. It contains no active passwords, private keys, example users or customer records.

## What can be opened now

- Public home, services, pricing, FAQ, risk notice, contact, privacy, terms, refunds, accessibility and Investor Charter pages. Price enquiries and callbacks are recorded in the CRM. A returning guest can use a case number and private tracking code to read and reply to their own support case.
- Real sign-in, role permissions, email confirmation and recovery when SMTP is connected, a customer inbox and guest or signed-in complaint handling.
- Sanjay Gupta's administration area with staff roles, leads, tele-caller assignments, follow-ups, programme pricing, website fields, monthly complaint data, templates, internal research, rationale history, exports, audit history and reports.
- Dummy checkout, optionally connected to Razorpay Test Mode. Test receipts are labelled. Tests never collect money, activate a subscription, qualify a KYC record or contribute to revenue.

**Paid enrolment is closed.** This version does not collect identity documents, place trades, send investment alerts, submit regulatory filings or provide an approved KYC process. The software does not confer SEBI registration or WCAG certification. Sanjay and the firm's compliance professional must review the actual business details and public copy before publication.

## Local start

In a fresh folder containing package.json use a private terminal.

```sh
npm ci
npm run setup
```

Use a dedicated test address and a local MySQL 8.0.21+ or MariaDB 10.6+ database for development. Store the generated password and authenticator QR securely. Edit the generated .env with the local database settings, then run the following.

```sh
npm run db:check
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Match APP_URL exactly, including scheme and port. Use a second browser profile for the customer. On Windows use npm.cmd in place of npm if PowerShell blocks npm.ps1. A production build can be tested locally using npm run build followed by npm start. Never reuse local test credentials for the public installation.

## Client logo

The unmodified supplied artwork is in branding/client-logo.webp. The light and dark web versions use a transparent background. The dark version brightens the wordmark and the small lettering. The browser tab, Apple home-screen icon, notification and test checkout use the chart symbol. The receipt and research PDFs embed the full logo.

All display files are already included. Installing a browser is unnecessary on the host. To reproduce the web versions from the supplied design on a development machine, install Chromium with npx playwright install chromium and run node scripts/brand.mjs. If replacing the original with a different layout, review the symbol framing and lettering treatment in that script.

## File map

| Location | Responsibility |
|---|---|
| config/pricing.csv | Initial amounts in whole rupees and later deployment price changes |
| .env.example | Environment variable template. npm run setup creates the private .env |
| scripts/setup.mjs | Private owner credentials, authenticator enrolment, web push and scheduler secrets |
| app/api/desk | Authenticated actions, public intake, access checks and private snapshots |
| lib/server/database.mjs | MySQL setup, transactions, indexed rows and connection pooling |
| lib/engine.mjs | Business rules, scoped data, audit, reports and test-only orders |
| lib/server/payments.mjs | Test order creation, amount checks and Razorpay verification |
| app/api/razorpay/webhook | Raw-body verification and idempotent event reconciliation |
| lib/server/kyc.mjs | Closed provider boundary for the next phase |
| lib/server/notifications.mjs | SMTP and opt-in browser push, delivery attempts and suppression |
| public/sw.js | Generic mobile and desktop browser notifications |
| components | Public site and role-specific workspaces |
| tests | Unit, integration and Chromium checks |
