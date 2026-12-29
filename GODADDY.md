# Update growwealthresearch.com

> **Live checkout update**
> Use [RAZORPAY_LIVE.md](RAZORPAY_LIVE.md) for production payments, approvals, receipts and refunds. It supersedes the sandbox-only payment instructions in this guide.

Use the existing GoDaddy Node.js application, repository and hosted MySQL database. No DNS change, new domain, second database purchase or SQL import is needed for this update. Only the account owner should enter secrets. The instructions below use the GoDaddy dashboard labels in the supplied screenshots.

## 1. Keep a rollback point

1. Go to **My Apps → grow-wealth-research → Settings → Hosted Database → Export SQL**. Save it outside the project on an encrypted drive. Keep a copy of your current configuration and Git commit. Never commit a database export.
2. Your dashboard says Preview and Publish share a database. A preview can change real records. Use dummy customer information, avoid changing prices during checks and keep all live keys out of this build. A separate local database is preferable for rehearsals.
3. Extract this release into a separate directory. Copy the project files, including the updated package-lock.json, into the existing repository root beside package.json. Preserve your .git directory, private environment files and any local changes. Use CHANGES.md for a selective merge. Run the following locally on Node 22.18+ or Node 24.

```sh
npm ci
npm test
npm run build
git status --short
git remote -v
```

4. In VS Code Source Control, review the changed files. Commit only the source files, lockfile and documentation. Keep .env, .next, node_modules, screenshots, exports, credentials and other local data out of Git. Push to the deployed branch of sanjay-grow-wealth/grow-wealth-research using an authorised account. Confirm that Preview shows the expected commit. If the app uses manual updates, choose **Update Preview** on Overview.

## 2. Set GoDaddy secrets

Open **My Apps → grow-wealth-research → Settings → Secrets → Publish** for the website on the custom domain. Preview has separate secrets. Use the exact HTTPS origin for each environment. Avoid copying a local .env into the dashboard.

| Name | Value on Publish |
| --- | --- |
| APP_URL | https://growwealthresearch.com |
| PAYMENT_MODE | razorpay_test |
| RAZORPAY_KEY_ID | The merchant's Test Mode key ID beginning with rzp_test_ |
| RAZORPAY_KEY_SECRET | The matching Test Mode key secret from the same account |
| RAZORPAY_WEBHOOK_SECRET | A new long random string also entered in the Test Mode webhook settings |
| KYC_PROVIDER | disabled |
| PUBLIC_INDEXING | false during validation |
| ADMIN_EMAIL, ADMIN_PASSWORD_HASH, AUTH_SECRET | Preserve the existing values |
| CRON_SECRET, SMTP_* and VAPID_* | Preserve existing configuration where used |
| DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD | Leave automatically injected hosted MySQL values alone |
| DB_SSL | Keep the working setting for your deployment. Use true with a trusted TLS connection |

The original ADMIN_TOTP_SECRET is ignored by this release. Keep a secure backup until rollback is no longer required. Do not put any actual secret in a NEXT_PUBLIC_ variable. Leave DATABASE_URL unset if GoDaddy supplies DB_*.

Generate a fresh webhook secret locally in a private terminal if needed. Save the output in your password manager and the two dashboards.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

For a first installation only, run npm run setup in a new local project with no .env. It asks for Sanjay's email, creates a random password shown once and writes the private configuration. Save the password safely. Use the generated ADMIN_EMAIL, ADMIN_PASSWORD_HASH, AUTH_SECRET and CRON_SECRET in the dashboard. Set the correct hosted APP_URL and preserve the hosted DB_* fields. The first successful database initialization seeds Sanjay Gupta. A later setup run cannot reset a stored owner.

### Changing Sanjay’s existing password

After publishing, sign in as the owner and open **Team & roles → Change my password**. Enter the current password, choose a different password and enter it again. Save it in a password manager, then select **Change password and sign out**. Sign in again with the new password. All of Sanjay's previous sessions end. Other accounts stay signed in.

Customer, team and owner passwords have no fixed character count. New passwords must contain at least one non-whitespace character. Spaces are preserved. The existing request size limit still applies. Choose a long, unique passphrase for each account, especially for the owner.

The change is stored in the existing database. Leave the initial GoDaddy settings in place. Preview and Publish share this database, so a password change in Preview also changes the live account. The form requires the current password. It cannot recover a lost one.

## 3. Connect Razorpay

1. In the merchant dashboard select **Test Mode** and use the API key pair from that mode. Confirm automatic capture is enabled. An authorisation alone leaves the plan pending.
2. Add a Test Mode webhook with this exact HTTPS address and the separate secret from step 2. This URL must accept direct POST requests without a sign-in wall, redirect or browser challenge.

```text
https://growwealthresearch.com/api/razorpay/webhook
```

3. Select payment.authorized, payment.captured, payment.failed, order.paid, refund.created, refund.processed and refund.failed where offered. Save and enable the webhook. The app validates signatures from the original request body. Browser verification works with the two checkout keys. A webhook also handles closing the browser, network interruptions and delayed capture.
4. For Preview, an authenticated GoDaddy preview address may block external webhooks. Use a reachable sandbox deployment for delivery checks. One endpoint should serve each order source. Do not connect a live webhook to this app.

Read Razorpay's [Standard Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), [webhook setup](https://razorpay.com/docs/webhooks/setup/), [signature validation](https://razorpay.com/docs/webhooks/validate-test/) and [sandbox payment details](https://razorpay.com/docs/payments/payment-gateway/quick-integration/integration-steps/).

## 4. Publish and verify

1. Save the secrets and rebuild or restart the matching environment. Review **Overview → Preview** and select **Publish to Live** for the intended commit when ready. GoDaddy publication makes the pages public. Razorpay remains in its sandbox. Visitors will be able to create actual database records.
2. Open [health](https://growwealthresearch.com/api/health). Expect status **ok**, database **connected**, checkout **sandbox**, paidAccess **false**. This checks local configuration and database availability. A successful order proves Razorpay accepted the keys.
3. Open [login](https://growwealthresearch.com/login) and enter Sanjay's saved email and current password. Owner sign-in opens /admin. The password hash is never the password. Public account creation always creates a customer. Customer password recovery requires verified SMTP settings and cannot reset the owner.
4. In **Launch settings**, check the checkout and webhook indicators. Clear the pause checkbox if you want to exercise checkout. In **Plans & pricing**, confirm that the desired plans are active with a nonzero price for your term.
5. Use a separate browser profile for the customer. Start at [pricing](https://growwealthresearch.com/pricing). Follow the checklist in TESTS.md. Confirm the event received a 2xx response in Razorpay. Avoid using personal payment credentials.
6. To close public checkout after review, set PAYMENT_MODE to off and restart the app. Enquiries, account access and earlier receipts remain. Keep the webhook active for delayed confirmations. For an urgent pause use Launch settings. That control also pauses internal publication.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Enquire appears instead of Pay Now | Check Publish secrets, the rzp_test_ prefix, the matching secret, PAYMENT_MODE and the pause switch. Rebuild or restart the correct environment. |
| No plans or offline banner | Check /api/health and GoDaddy Runtime Logs. Check required owner variables, the automatically attached database and the plans in the admin catalogue. The app reads config/pricing.csv from the project root. |
| Sign-in form rejects the request | APP_URL must match the request origin. Use the root domain over HTTPS. Check the deployed commit and current browser cookies. The www alias also needs working DNS and TLS. |
| Wrong credentials | Use the saved owner email and most recent password. Replacing the initial hash does not rotate a stored owner. Rate limiting can require a wait after repeated failures. |
| Payment remains pending | Compare the order ID in the merchant dashboard. Confirm capture and webhook delivery. Use Check payment status in the saved order before retrying. |
| Razorpay API error | Check that both keys are from the same merchant and mode, that no quotes or spaces were pasted and that the gateway accepts the chosen amount. Review the server status code without printing secrets. |
| Webhook rejected | Confirm the exact endpoint, event mode, signing secret, content type and unchanged body. A public GET to the endpoint is not a delivery check. |

A live key change alone cannot activate live fees. Review the compliance, identity, access, tax and operational work in OPERATIONS.md first.
