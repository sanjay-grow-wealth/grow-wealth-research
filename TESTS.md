# Verification and acceptance

## Local results

The GoDaddy and client logo update was exercised locally with Node 22.24.0, Next.js 16.5.3 in production mode, a disposable MariaDB 11.8.9 server on loopback and Chromium. The previous release also ran on Node 24.24.0. The server used the MySQL driver in this package.

| Check | Result |
|---|---|
| Production build and unit tests | Successful build and 14 passing tests. Cases include role isolation, calendar boundaries, invalid prices, authenticator replay, payment amount, HMAC verification and duplicate or late webhook events. Razorpay HTTP responses were simulated. |
| HTTP workflows | 58 actions passed against the application and real local database. Checks covered concurrent requests, payment isolation, guest complaint tracking, CRM, pricing, internal reports, owner access, role restrictions, messages, reminders and audit history. |
| Navigation and layout | Checked 66 public and workspace routes and 130 width cases across the suite, from 320 to 1440 CSS pixels. No horizontal overflow detected in those cases. Reviewed screenshots including dark and light themes. Exercised PDF, CSV and XLSX downloads. |
| Accessibility | 15 axe scans on selected screens. No violations were reported for the automated rule set. Manual screen-reader testing and a complete WCAG AAA audit are still needed. |
| Branding | Verified light and dark web assets, accessible home links, the header, footer, customer and admin panels, PNG icon routes and the image embedded in each test receipt page. |
| Persistence (base release) | Restarted the local database server. Test records persisted and the connection using individual DB variables worked. |
| Mail (base release) | A separate local TLS mail sink accepted enquiry, email confirmation and password recovery messages. Invalid and reused codes were rejected. No customer inboxes were used. |
| Dependency check (base release) | npm audit --omit=dev reported zero known vulnerabilities during the check. Repeat before deployment. |

## How to repeat the automated suites

Run npm ci and npm test in the extracted project. These tests need no external service. For the HTTP and browser suites use only a disposable local database with a dedicated account. The tests create and modify records, including prices, cases and users. Never run against public or customer data.

1. Run npm run setup in a fresh test directory. Save the generated test password privately. Keep APP_URL=http://127.0.0.1:3000, PAYMENT_MODE=mock, KYC_PROVIDER=disabled. Supply local database settings. Keep SMTP blank or use an isolated test mail sink.
2. Run npm run db:check, then npm run build, then npm start. Wait for /api/health to indicate a connected database.
3. In a second terminal in that test directory, set GWR_TEST_LOCAL to yes and GWR_TEST_PASSWORD to the locally generated owner password in the private process environment. Do not commit or expose the credentials. Run npm run test:integration.
4. Install a compatible Chromium with npx playwright install chromium, or set CHROMIUM_PATH to a compatible executable. Allow a new authenticator period between owner logins. Run npm run check:ui. Optional GWR_SCREENSHOTS points to a private existing directory. This script runs in a controlled local environment. Keep it away from untrusted websites.
5. Use a new disposable database for each clean test. Remove the test credentials and private screenshots afterwards.

## Customer acceptance before public use

Test the actual hosting account, HTTPS, backups and a restore, the authorised mail sender, phone browser push permissions and opt-out, and password recovery on a staging site. Confirm desktop and mobile behaviour with keyboard, zoom, real devices and screen readers. Test anticipated campaign traffic. Check all labels, contact information, business credentials, fees, disclosure texts and complaint figures with the owner.

The local checks did not exercise the GoDaddy account, live DNS, Hostinger, a real Razorpay account, handset push delivery, public email delivery, Digio, a KRA, external regulatory filings or live subscriptions. The results do not establish regulatory, security, performance or accessibility certification.
