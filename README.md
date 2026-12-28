# Grow Wealth Research 2.1

**Start with [GODADDY.md](GODADDY.md)** to update the existing application. [CHANGES.md](CHANGES.md) lists every changed file and its dependencies. [OPERATIONS.md](OPERATIONS.md) covers permissions, pricing and ongoing tasks. [TESTS.md](TESTS.md) covers verification.

This project uses Next.js App Router, React, JavaScript, CSS, self-hosted fonts, Material UI and MySQL-compatible InnoDB storage. Keep the client logo and the existing domain. The supplied source contains no active credentials or customer database.

## What happens when a customer buys a plan

1. At /pricing the visitor selects a programme and a one, three or six month term. Pay Now opens the quote. Visitors can also request a callback. Enquiries enter the CRM with follow-up permission.
2. The visitor creates an account or signs in with an existing one. Registration creates a customer and an authenticated session immediately. The chosen plan follows the customer to /onboarding. A failed payment never requires a second account.
3. The customer reviews the total and accepts the service terms. The server verifies availability, price, terms version and account state, reserves an order and requests a Razorpay order in INR paise. Checkout loads on demand. Card and UPI details belong in Razorpay's own window.
4. The server verifies the returned signature, saved order reference, retrieved payment, currency, amount and capture. Signed webhooks can settle the same order independently. One confirmed capture produces a preview subscription, dates in Indian time, one branded PDF receipt reference and inbox updates. A matching consented lead gets an activity note. Customer registrations appear in Subscribers without a marketing opt-in.
5. The customer can view the dashboard, download the receipt again, request a refund, renew, raise a complaint or update the profile. The same-plan renewal starts after the last active term. Closing checkout preserves the order. Failed payments allow another attempt. An authorisation awaits capture. No subscription starts from a browser success flag.
6. Sanjay and finance staff can reconcile payment records, request full refunds via Razorpay and inspect their status. A processed refund cancels its corresponding preview term. Historical external references remain internal finance notes.

**This release is for sandbox checkout and operational review.** The Razorpay window can display its own Test Mode labels. No real funds move. No KYC documents are requested, and no live research access, real SMS, automatic renewal, tax invoice or regulatory filing is enabled. Changing to live keys cannot bypass these limits. Public copy, registered details, pricing, privacy and accessibility still require appropriate review.

## Local development

Use Node.js 22.18+ or 24 and an isolated MySQL 8.0.21+ or MariaDB 10.6+ database. On Windows, use npm.cmd if PowerShell blocks npm.ps1.

```sh
npm ci
npm run setup
```

Run setup only for a fresh local database. Store the generated password privately. Fill in the local .env database fields, set APP_URL to http://127.0.0.1:3000 and use the Test Mode settings from GODADDY.md if exercising the gateway. Do not copy the local .env to Git, a public folder or a chat.

```sh
npm run db:check
npm test
npm run dev
```

Open [the local app](http://127.0.0.1:3000). Use npm run build and npm start to run the production bundle. The ordinary start command uses Razorpay itself when configured. The offline integration harness in tests is strictly opt-in on a disposable loopback instance.

## Branding and performance

The supplied logo is in branding/client-logo.webp. The website uses day and night variants, an app icon and branded receipt artwork. The intro lasts about 2.9 seconds once per browser tab on the public homepage. Skip intro, Escape and reduced-motion preferences are supported. The risk notice follows the intro. The homepage keeps core content in HTML, defers off-screen rendering, fetches the interactive FAQ near the viewport and loads the dashboard, checkout and export code only when needed.
