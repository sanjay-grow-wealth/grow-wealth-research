# Verification guide for 2.1.0

## Checks completed before packaging

| Check | Result |
| --- | --- |
| Dependency install from package-lock.json and production webpack build | Passed with Node 22.24 and Next.js 16.5.3 |
| npm test | 19 passed, 0 failed |
| Local integration run | 66 API actions passed on an isolated MariaDB 11.8.9 database |
| Upgrade rehearsal | Initialized a disposable database with the previous GoDaddy release, then confirmed a saved configuration value and owner password survived the upgrade |
| Chromium | 130 width checks from 320 to 1440 CSS pixels, including public pages and signed-in desks |
| Automated accessibility | 19 axe scans reported no issues under the configured checks |

The integration harness substitutes Razorpay responses on loopback and supplies the hosted checkout callbacks through Playwright. Tests covered a closed window and resume, failed payment and retry, signature and amount rejection, repeated notifications, capture, a PDF download, returning-customer login, a scheduled renewal, a refund request, finance actions, CRM, permissions and the reminder job. The database and browser were real local instances. The tests did not contact the merchant's Razorpay account, GoDaddy MySQL, an external mail provider or a push device.

The results do not certify accessibility, security, regulatory compliance, payment provider acceptance or hosting capacity. Review keyboard navigation, screen readers, 200–400% zoom, contrast, reduced motion and actual mobile payment windows before release.

## Merchant acceptance checklist

Use the ordinary deployment in [GODADDY.md](GODADDY.md). Do not start the local fixture below. Preview and Publish share the hosted database. Use a controlled account and no real payment details.

1. Check /api/health for status ok, database connected, checkout sandbox and paidAccess false. Owner sign-in at /login must open /admin with email and password. Review launch settings and programme prices, then sign out.
2. Open the homepage in a fresh tab. Confirm the risk notice is the only dialog that opens. Acknowledge it, reload in the same tab and verify the homepage stays visible with no overlay. Repeat at mobile width. Scroll to the FAQ and search it. Confirm the theme toggle, consultation form and mobile navigation.
3. Choose a term in /pricing, click Pay Now and create a new customer. Verify that the correct quote and consent appear. Compare the total to the Razorpay order amount. Cancel once, reload and resume the same order.
4. Use the payment methods and credentials provided by Razorpay for Test Mode. Try a failed payment, then retry. The same customer account must persist. Check that an authorised payment appears as pending until it is captured.
5. Complete one successful checkout. Verify capture, the payment ID and a successful webhook response in Razorpay. Verify one term, the amount, one downloadable PDF receipt and the customer's inbox. Refresh and sign in again. The same purchase should remain on the account. Compare it with the staff view in Subscribers and Payments. A matching lead that allows follow-up should show the activity.
6. Repeat once for an existing customer. Close the tab after completing the payment at Razorpay. Confirm the webhook updates the order or use Check payment status under /customer/payments. Confirm a same-plan renewal is scheduled after the current term. Check /customer/subscriptions.
7. Request a refund on the renewal, then review and submit it from the finance desk. Confirm the final status in Razorpay. Only the refunded term should be cancelled. The earlier receipt should remain available.
8. Verify that there is no KYC request and that a sandbox subscription cannot access paid research. If email and Web Push are configured, verify delivery separately on a controlled account and device.

## Repeat the local checks

Run npm ci, npm test and npm run build from the project root. For browser and integration checks use a new disposable local MySQL database, never the deployed database. The suites create accounts, change prices and write many records. Use a separate checkout of the code and a fresh database per run.

1. Run npm run setup with a disposable email. Save the temporary password. In this local .env only, fill in DB_NAME, DB_PORT, DB_USER and DB_PASSWORD for the disposable database. Leave SMTP_HOST and DATABASE_URL empty.
2. Set the following local values. Replace the placeholders. Use separate arbitrary long random values for the two fixture secrets.

```dotenv
APP_URL=http://127.0.0.1:3000
DB_HOST=127.0.0.1
GWR_TEST_LOCAL=yes
GWR_TEST_PASSWORD=<disposable owner password from setup>
PAYMENT_MODE=razorpay_test
RAZORPAY_KEY_ID=rzp_test_LocalOnly
RAZORPAY_KEY_SECRET=<local fixture secret>
RAZORPAY_WEBHOOK_SECRET=<another local fixture secret>
```

3. In the first terminal start the offline process. The ordinary development and production start commands do not import the provider fixture.

```sh
node --env-file=.env --require ./tests/provider.cjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000
```

4. From another terminal in the same directory run these commands in order. Use CHROMIUM_PATH for an existing Chromium binary or install the Playwright browser.

```sh
npx playwright install chromium
npm run test:integration
npm run check:ui
```

Stop the process when finished. Remove the disposable credentials and database. Never publish the fixture values, the local .env, a database dump or generated screenshots.
