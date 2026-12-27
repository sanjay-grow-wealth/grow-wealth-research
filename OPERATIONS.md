# Operating guide

## Sanjay Gupta's desk

The owner is protected from replacement through the team editor. Individual accounts preserve attribution. The owner can create, disable and reset staff accounts. Changing a staff account invalidates its sessions. Customer accounts cannot promote themselves. Enabling a campaign or recording an offline test credit never grants research access.

| Role | Main actions |
|---|---|
| Super Admin | Website, pricing, staff, permissions by role, reporting, operations and audit |
| Analyst | Internal recommendations, rationale, corrections and trade outcomes for their own calls |
| Compliance reviewer | Review cases, records, messages, rationale and audit history |
| Tele-caller | Assigned leads, telephone links, activity notes and follow-ups |
| Operations and support | Manage enquiries, assignments, subscriber directory, cases and retryable notifications |
| Finance | Test credits, refunds, receipts and reports |
| Management | Aggregate reports without editable case files |
| Customer | Personal profile, support, inbox and test orders |

1. Review the published address, public email, phone and business hours in Website content. The initial address begins at 175 as requested. The document's desk phone is +91 92036 03818. WhatsApp retains the separately requested +91 88718 03818. Confirm these and the transcribed public email before launch. The owner's sign-in address is configured separately.
2. Review the grievance contacts, disclosures, registration and audit fields. Do not copy a different firm's registration, track record or complaint figures. Publish verified monthly figures only. An empty register makes no claim of zero complaints.
3. Pricing, consultation and contact forms feed Leads. Search by programme, source, owner or campaign. Import CSV or XLSX with the supplied headers. Document permission before outreach. Assign up to 100 leads at a time. Follow-up dates are in Indian time. Click-to-call opens the device dialler. Record the outcome manually. Opt-out blocks outreach, including duplicate records for the number. No telephony recording or automated marketing is provided.
4. Complaints can be made while signed in or as a guest. Guests must save both the case number and the private code shown once. Contact → Track case permits reading and replying with both. Only a digest of that code is stored. Signed-in customers can reply in Help & complaints.
5. Research staff can prepare drafts, preview templates, record internal publication, document corrections, log targets and stop outcomes and export rationale PDFs. These actions are internal during pre-launch. A filing status records an operator's statement. It does not send an official filing. Do not mark a document sent without external evidence.
6. Review the activity log and message centre. The latest 2,000 audit entries are available on screen. The append-only application history remains in MySQL. A database administrator can modify SQL records. Establish controlled archival and backup procedures before using the system for regulated records.

## One price sheet

The workbook-compatible file config/pricing.csv contains all seven starting programmes. Use whole rupees before illustrative GST. Zero hides a duration. The first row must be id,monthly,quarterly,half_yearly. Keep the IDs unchanged. Preserve the comma delimiter and save in UTF-8.

The columns represent one, three and six months. The IDs cash, pro, futures, options, index, mcx and all follow the plan ordering in the catalogue. Review every amount and the tax assumptions with the client.

**After deploying, use Admin → Plans & pricing → Download prices.** Change the downloaded CSV and use Import prices to publish the rows in one transaction. It also covers plans added in the admin interface. Unknown IDs and invalid rows cancel the whole import. You can also edit individual plan cards.

The active prices live in MySQL. All pages and the checkout read those amounts. Editing the original seven rows in the bundled file and redeploying applies changed rows on server start. Identical source rows leave recent admin edits alone. Avoid simultaneous imports and deployments. For extra programmes use the admin download and import workflow. Existing receipts keep their original prices. An outdated quote must be reopened before checkout. The 18 percent illustrative tax in lib/catalog.mjs is a testing assumption.

## Email and mobile alerts

In-app notices are enabled by default. Staff use the bell and customers use My desk. To enable transactional email, verify the sender or domain with a provider. For a low-volume deployment, [Brevo Free](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) advertises 300 sends per day subject to approval, limits and future plan changes. Use its SMTP login and an SMTP key. Use a verified sender that the client controls.

```dotenv
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=your_smtp_login
SMTP_PASS=your_smtp_key
SMTP_FROM=verified_sender_on_your_domain
```

The provider account, sender approval and DNS settings are external steps. Follow [Brevo SMTP instructions](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP). Use a test inbox first. The code requires TLS. Customers can confirm email in My profile. Phone numbers are contact details and are not OTP verified. Email verification and password recovery need SMTP. A customer recovery request shows a neutral response to protect account privacy. Codes expire after ten minutes. Do not rely on email as an identity check for securities onboarding.

**Mobile notifications** use browser Web Push, with no per-SMS charges. Setup generates VAPID keys. Keep them stable across deployments. On HTTPS, sign in and select Enable alerts on this device in My profile or the staff bell. The browser requests permission. Push previews hide case details. Use a trusted personal device and turn alerts off before transferring it. Some browsers or managed devices disallow push. In-app notices remain available. This is not carrier SMS. The stored DLT mappings are future configuration only. No paid SMS or unsolicited WhatsApp messages are sent.

Events include new enquiries, case updates, assignments, follow-ups and checkout tests. The message centre distinguishes inbox delivery, provider acceptance, disabled channels, failures and suppression. A provider acceptance is not evidence of delivery to a particular phone. The staff retry control is available for eligible messages. Check uncertain provider results before retrying. Security codes are intentionally absent from the message log.

Background delivery processes small batches after writes. For unattended reminders and backlog processing, schedule a server-side HTTPS POST every five minutes to /api/notifications with the Authorization header set to Bearer followed by a space and the CRON_SECRET. Keep secrets in the scheduler's private environment. If the host does not offer a scheduler, use Launch settings → Run reminders and message queue. This manual option needs a staff member to run it. The endpoint does not accept query-string credentials.

## Payment modes

| PAYMENT_MODE | Effect |
|---|---|
| off | Enquiries remain open. No new checkout tests. Recommended for a public enquiry launch. |
| mock | No gateway credentials needed. Use an account to select success, failure, pending or cancellation. Pending orders can be resolved manually. |
| razorpay_test | Razorpay Standard Checkout with test keys, signed provider responses and signed test webhooks. Requires provider access. |
| Other values | Checkout disabled. Live keys cannot enable actual collection. |

For Razorpay testing use a staging deployment, a **test** key ID beginning with rzp_test_, its test key secret and a separate webhook secret. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET privately. Set PAYMENT_MODE=razorpay_test. Configure a test webhook at https://your-staging-domain.example/api/razorpay/webhook for payment.captured, order.paid and payment.failed. Do not use live credentials. See [Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhooks](https://razorpay.com/docs/webhooks/).

Orders use server amounts in paise. Test verification checks the saved order, HMAC, payment, currency, amount and captured status. Repeat events do not issue another receipt. Dismissing the checkout leaves the order available to resume. A locally closed test can still receive a verified late event. Refunds and manual finance records are local test bookkeeping only. A test receipt has no tax validity. Never send it as an actual invoice.

## Next phase

The verification boundary is in lib/server/kyc.mjs. It currently refuses all checks and approvals. Leaving KYC_PROVIDER=disabled keeps this explicit. A new environment value alone cannot validate an investor. The disabled provider must be replaced with an authorised integration. Keep contact, consent, payment and verification states independent.

1. Confirm registration, authorised KRA access, vendor credentials, processing agreements and responsibilities with the firm. Finalise complaint handling, current Investor Charter, mandatory disclosures, privacy, client agreement and MITC with a compliance professional. Review service eligibility, invoicing, statutory limits, consent evidence, prospective client communications and retention. This project does not capture calls or archive external WhatsApp conversations.
2. Implement provider initiation and signed, replay-safe callback handling, unique attempt IDs, status reconciliation, rejection and expiry handling. Add restricted evidence storage and access logging. Do not request raw PAN, Aadhaar or financial records through these enquiry forms.
3. Integrate verified consent and approved signatures. Separate real orders from all existing test records. Recheck KYC, hold, current terms, fee limits and validity on the server before charging or granting access. Reconfirm eligibility on every protected read, reminder and delivery.
4. Only after approval, implement the live switch and subscription issuance in a transaction, production reconciliation, refunds and tax-compliant receipts. Recheck the queue before enabling any investor alerts. Perform a payment and compliance review with the registered entity. Switching keys alone is intentionally insufficient.
5. Review data access, encryption and incident response, configure off-site backups, restore tests, legal holds and approved retention. Set provider quotas, monitoring and incident contacts. Conduct independent security and accessibility testing, including assistive technology and keyboard-only flows. Enable public indexing only after content approval. ANALYTICS_ID is reserved and no tracking is active.

For reference see the [SEBI RA master circular](https://www.sebi.gov.in/sebi_data/attachdocs/feb-2026/1770375507051.pdf) and [October 2026 update](https://www.sebi.gov.in/sebi_data/attachdocs/oct-2026/1792753022042.pdf). Check subsequent changes before launching paid services.

## Database and growth

Use a dedicated database per environment. Each collection has separate InnoDB records and indexed keys. Nested notes and timelines use JSON fields. Sessions store only digests of random tokens. Passwords are salted scrypt hashes. Account changes invalidate staff sessions. The owner signs in with an authenticator. A fixed-window database rate limit protects forms. APP_URL controls same-origin requests. Restrict hPanel access and never give app users the database password.

The current design suits modest initial traffic. It uses a short application-wide write lock for consistent changes. Provider requests during test checkout can extend that lock. Public reads are limited to the catalogue and public settings. Authorised team snapshots still load whole permitted collections and pagination is client-side. Load-test the actual hosting plan before larger imports or campaigns. As usage grows, split write locks by record, move reporting and filters to indexed SQL pages and run delivery in a dedicated worker. No traffic or availability guarantee is implied.
