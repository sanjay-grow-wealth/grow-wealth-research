# Grow Wealth Research | Live Razorpay checkout

This update is for the GoDaddy Node.js deployment of Grow Wealth Research 2.1 with the checkout diagnostic in the health route. It uses the current pricing sheet, customer accounts and MySQL records. No SQL import, additional npm package, domain or DNS change is needed. Keep the private environment file out of Git.

## Before you accept money

1. Export the hosted database privately and record the current published commit. Preview and Publish use the same database. Use a disposable local database for destructive testing. Do not issue refunds or publish test calls against production data.
2. Use the Razorpay merchant account approved for Grow Wealth Research and its domain. Confirm that the settlement account and business name belong to the client. Enable automatic capture for this checkout or have finance capture authorised payments promptly.
3. Sanjay should review **Website content**, replace pending registration and disclosure text, and verify the displayed terms, prices, tax treatment, complaints information and refund policy. Review existing staff rights, subscriber contact information and family references. Rotate any credentials exposed in screenshots or source control. Use distinct passwords and protect the hosting, email and Razorpay dashboards.
4. Keep checkout off until the firm has a compliant client onboarding process, signed terms and required records. SEBI requires research analysts to follow KYC procedures for fee-paying clients and obtain required consent before fees or service. The software does not perform identity verification. The billing control records permission to charge after separate onboarding. It cannot substitute for any required checks. Never upload identity documents to this application.

## Configure GoDaddy and Razorpay

In GoDaddy open **My Apps → grow-wealth-research → Settings → Secrets → Publish**. Keep the five provider-managed database entries and the existing account settings. Use the value column without quotes, spaces or a repeated variable name. Do not sync live credentials to Preview. Keep Preview on test credentials or off.

| Publish setting | Value |
| --- | --- |
| APP_URL | https://growwealthresearch.com |
| PAYMENT_MODE | Start with `off`. Switch to `razorpay_live` as the last step. |
| RAZORPAY_KEY_ID | The client's live ID beginning with `rzp_live_` |
| RAZORPAY_KEY_SECRET | Matching live API secret from the same merchant account |
| RAZORPAY_WEBHOOK_SECRET | Existing Test Mode signing secret. Keep it for test retries. |
| RAZORPAY_LIVE_WEBHOOK_SECRET | A fresh secret used only by this Live Mode webhook |
| LIVE_GST_PERCENT | Enter `0` or `18` only after the firm confirms which applies. Prices are before tax. Leave off if another rate or inclusive pricing is required. |
| KYC_PROVIDER | `disabled` |

Generate the new webhook secret once in a private terminal. Store the result privately. These values belong on the server. Do not prefix them with NEXT_PUBLIC.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

1. Publish the updated build with payments off and the new Live signing secret present. Check [health](https://growwealthresearch.com/api/health) for a connected database.
2. In the correct [Razorpay Dashboard](https://dashboard.razorpay.com/) select **Live Mode → Account & Settings → Webhooks → Add New Webhook**. Leave the Test Mode entry in place. Use the same URL below in both modes. Paste the new Live signing secret into the Live webhook's Secret field and configure a monitored alert email.

   ```text
   https://growwealthresearch.com/api/razorpay/webhook
   ```

3. Enable `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed` and `refund.failed`. Save and enable it. This URL accepts signed POSTs. Opening it in Chrome makes a GET and cannot test webhook delivery.
4. After the checks above, set `PAYMENT_MODE=razorpay_live` in **Publish**, save and restart or republish that environment. Health should show `checkout` as `live` and `paidAccess` as `restricted`. This checks local configuration only. It cannot authenticate the merchant, test settlement or confirm the dashboard webhook. If checkout stays off, look for `[GWR checkout]` in Publish runtime logs. If checkout says live but the button is unavailable, check **Launch settings** for a pause, the plan price and the subscriber's access.
5. Use the published domain for actual onboarding. Test Mode continues to use `PAYMENT_MODE=razorpay_test`, a test API key pair and the original Test Mode signing secret. Keep the Live signing secret stable when rotating API credentials. During any future Live webhook-secret rotation, allow for earlier attempts signed with the previous Live secret. This release accepts one Live secret and one Test secret. Do not repurpose the Test field for a second Live secret.

## Walkthrough for Sanjay and finance

1. A subscriber chooses a plan, registers or signs in. The subscriber can see the fee but cannot pay until the desk releases billing. The owner should confirm the account, phone, family group and completion of the applicable external client checks and agreement.
2. Open **Super Admin → Subscribers → View**. Set a consistent family reference across family members and click **Update access** if it changes. Reopen the saved record, tick the onboarding confirmation and choose **Enable live billing**. Only Sanjay's owner role has this permission. It does not issue a subscription, create a KYC decision or process a payment.
3. The subscriber selects **Check enrolment status**, reviews the final one-time amount, accepts the terms and pays in Razorpay Checkout. An old preview selection or a changed price may require choosing the plan again. Reconfirm billing if the phone, family or agreement version changes. The app reserves the base amount against its configured family limit for open orders and counts non-refunded fees over a rolling period. Finance must separately check fees outside this database and the applicable regulatory limits.
4. Only a verified matching capture activates an eligible plan. The browser callback is verified against Razorpay. The webhook can reconcile a closed browser. Server checks prevent a test event granting live access, and repeated notifications for an already settled order cannot add a second term. A renewal follows the previous live term of the same plan. No automatic debit occurs.
5. Check **Payments** for the saved INR amount, order and payment references and the RCPT receipt. Match the first authorised real transaction to the Razorpay dashboard, confirm webhook delivery received a 2xx response and check for one subscription and one receipt. Check settlement separately. The PDF acknowledges payment. Arrange any required tax invoice separately.
6. A failed attempt can be retried. For a pending or authorised charge, check the saved order before repeating payment. A late capture after cancellation, suspension or a changed billing approval can produce **Review required**. The receipt is retained without granting access. Reconcile and refund as appropriate. Do not ask the customer to pay twice.
7. The subscriber can request a refund. The owner or finance user reviews the order and confirms **Refund via Razorpay**. This sends real money in Live Mode. A processed full refund cancels its matching term. Check a pending refund before trying again. The app supports full refunds. Reconcile external partial refunds, disputes, adjustments and chargebacks separately. Never treat a support request as a completed refund.
8. **Withdraw live billing** blocks new charges and dashboard research for the subscriber. It does not refund money. Published research appears in the authenticated dashboard for eligible recipients. External research alerts remain disabled. The provider interface in `lib/server/kyc.mjs` remains available for future integration. Installing and validating a provider will require additional code.

## Pausing safely

For a temporary stop, use **Launch settings → Pause checkout and internal publishing**. For an environment shutdown, set PAYMENT_MODE to `off` and restart Publish. Keep the Live webhook and its secret active to reconcile in-flight captures and refunds. Existing paid terms are retained. Keep the current database and payment records. Reconcile open transactions before any rollback to older sandbox code.

## Reference material

- [Razorpay Standard Checkout and capture checks](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)
- [Razorpay webhook setup](https://razorpay.com/docs/webhooks/setup-edit-payments/)
- [Razorpay signatures and retries](https://razorpay.com/docs/webhooks/validate-test/)
- [SEBI Master Circular for Research Analysts, sections 1.12 and 1.13](https://www.sebi.gov.in/sebi_data/attachdocs/feb-2026/1770375507051.pdf)
