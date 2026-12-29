'use client'
import Link from 'next/link'
import { Printer, ArrowUpRight } from 'lucide-react'
import { useApp } from './Shared'
import { standardTerms, disclaimer, docs } from '../lib/catalog.mjs'
export function Compliance() {
  const { d } = useApp(),
    c = d.config
  return (
    <div className="wrap section legal">
      <div className="spread heading">
        <div>
          <div className="eyebrow">Investor resources</div>
          <h1>
            Investor Charter
            <br /> & disclosures
          </h1>
        </div>
        <button className="btn secondary" onClick={() => window.print()}>
          <Printer />
          Print all
        </button>
      </div>
      <p className="alert">
        {c.proprietor} · Proprietor, Grow Wealth Research. {c.registration}. Verify registration in the{' '}
        <a href="https://www.sebi.gov.in/intermediaries.html">SEBI register</a>.
      </p>
      <div className="legalGrid">
        <aside>
          <nav aria-label="Compliance documents">
            {docs.map(([id, t], i) => (
              <a key={id} href={'#' + id}>
                <small>0{i + 1}</small>
                {t}
              </a>
            ))}
          </nav>
        </aside>
        <article>
          {[
            <>
              <p>{disclaimer}</p>
              <p>
                Examples here use invented instruments and levels. They offer no direction to trade. The
                desk never accepts investments or places broker orders. Do not share passwords or
                transfer funds in response to messages.
              </p>
            </>,
            <>
              <p>Include the case number when following up. {c.escalation}</p>
              <ul>
                <li>
                  Support desk · <Link href="/contact#complaint">Open a case</Link>
                </li>
                <li>Operations lead · access and billing reviews</li>
                <li>Compliance reviewer · unresolved complaints and records</li>
                <li>Principal officer · final internal escalation</li>
                <li>External channels · SCORES and SMART ODR</li>
              </ul>
              <p>
                {c.hours} · {c.email} · {c.phone}
                <br />
                {c.address}
              </p>
            </>,
            <>
              <p>
                The desk’s operating principles are independence, care, fair distribution of research,
                prompt updates and honest communication. Staff should manage conflicts, protect client
                confidentiality, retain records and never promise a financial outcome.
              </p>
              <p>
                Research decisions must rest on documented evidence. Staff should avoid personal
                transactions and business relationships that conflict with their duties.
              </p>
            </>,
            <p>
              {c.audit} The operating firm needs to disclose the relevant year, verified audit status,
              findings and corrective action where applicable.
            </p>,
            <>
              <p>
                Inspect the legal name, registration, analyst qualifications, compensation, disciplinary
                history, financial interests, issuer relationships and potential conflicts before
                engaging a firm. {c.disclosures}
              </p>
              <p>
                Published illustrations explain the format of research. A subscriber should evaluate the
                risks independently. No brokerage, portfolio management, profit sharing or personalised
                suitability service is offered here.
              </p>
              <h3>What to look for in each research report</h3>
              <p>
                Check the analyst’s financial interests, material conflicts, relevant ownership by the
                analyst, associates or relatives and whether the analyst has held a role at the company.
                Review compensation, client relationships, public issue work and market-making activity
                where applicable.
              </p>
              <h3 id="ai-disclosure">Use of technology</h3>
              <p>
                Charts use illustrative data. No algorithm executes trades or generates recommendations
                from live market prices.
              </p>
            </>,
            <>
              <p>
                {c.grievance} Keep the acknowledgment and copies of relevant communications. Include the
                affected subscription and alert reference without sensitive account information.
              </p>
              <p>
                Escalate unresolved issues through the appropriate supervisory or dispute resolution
                process. Use these external portals for genuine complaints only.
              </p>
              <div className="actions">
                <Link href="/contact#complaint" className="textLink">
                  Lodge a complaint
                </Link>
                <a href="https://scores.sebi.gov.in/">SEBI SCORES</a>
                <a href="https://smartodr.in/">SMART ODR</a>
              </div>
            </>,
            <>
              <p>
                Monthly complaint register. Absence of published data does not indicate zero complaints.
              </p>
              {d.ledger.length ? (
                <div className="tableBox" tabIndex="0">
                  <table>
                    <thead>
                      <tr>
                        {['Period', 'Opening', 'Received', 'Closed', 'Pending', 'Impersonation'].map(
                          (x) => (
                            <th key={x}>{x}</th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {d.ledger.map((x) => (
                        <tr key={x.month}>
                          <td>{x.month}</td>
                          <td>{x.open}</td>
                          <td>{x.received}</td>
                          <td>{x.closed}</td>
                          <td>{x.open + x.received - x.closed}</td>
                          <td>{x.impersonation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>No monthly figures have been published yet.</p>
              )}
            </>,
            <>
              <h3>Purpose</h3>
              <p>
                Give investors a clear way to evaluate research services, understand risks and raise
                concerns. The desk aims to explain the evidence for each view and keep investors informed
                of changes.
              </p>
              <h3>Investor rights</h3>
              <ul>
                <li>Review fees, risks and conditions before accepting.</li>
                <li>
                  Expect clear disclosures, objective research and confidential handling of information.
                </li>
                <li>Request records and receipts and report a service issue.</li>
                <li>Use the complaint and dispute channels listed above.</li>
              </ul>
              <h3>Investor responsibilities</h3>
              <ul>
                <li>Verify registration and authorised payment channels independently.</li>
                <li>Provide accurate details through secure channels and retain copies of the terms.</li>
                <li>Never hand over account credentials or rely on guaranteed returns.</li>
                <li>Review risks and make your own trade decisions.</li>
              </ul>
              <a href="https://www.sebi.gov.in/sebi_data/attachdocs/feb-2026/1770375507051.pdf#page=68">
                Read the SEBI master circular and charter <ArrowUpRight size={15} />
              </a>
            </>,
            <>
              <p>
                Before paid access, the desk must complete client due diligence, verify identity through
                approved channels and obtain the required agreement.
              </p>
              <p>
                Actual due diligence, retention, monitoring and reporting procedures must be approved by
                the operating firm. Identity documents are not collected on this website. Please do not
                send identity documents by email or WhatsApp.
              </p>
            </>,
          ].map((x, i) => (
            <section key={i} id={docs[i][0]}>
              <div className="eyebrow">Document 0{i + 1} / 09</div>
              <h2>{docs[i][1]}</h2>
              {x}
            </section>
          ))}
        </article>
      </div>
    </div>
  )
}
const policies = {
  privacy: [
    'Privacy notice',
    'We collect the contact information you submit to manage enquiries, accounts, case correspondence and service preferences. Do not upload identity documents or payment information.',
    'Opening checkout shares your name, email, phone number and order details with Razorpay for processing. In Live Mode, completing checkout charges the amount shown. We retain the payment reference and status, never your card number or PIN.',
    'Access is limited by staff role. We use a session cookie for sign-in and browser storage for theme and risk notice preferences. MySQL holds business records, including consent and activity history. Applicable legal and dispute obligations may require retention after an account closes.',
    'Email and optional browser push use external providers when enabled. WhatsApp opens a separate service. You can disable alerts in your profile. Contact the desk to correct your data, withdraw contact permission or raise a privacy concern.',
  ],
  refund: [
    'Cancellation and refunds',
    'To request a refund for review, open Payments & receipts and select the receipt. A confirmed full refund ends the corresponding subscription. Contact the desk for other adjustments. Sandbox transactions do not move funds.',
    'If you receive an unexpected payment request, do not pay. Contact the desk using its published details and retain the reference number.',
  ],
  terms: ['Service terms', ...standardTerms],
  accessibility: [
    'Accessibility',
    'Use the skip link to reach the main content, Tab to move between controls and Escape to close dialogs. Change the colour theme in the header. Paper records can be printed from the browser.',
    'For help completing any form, contact the desk. Report barriers through the support form. Keyboard, zoom and screen reader support are design goals. Independent accessibility certification is pending.',
  ],
}
export function Policy({ kind }) {
  const [name, ...list] = policies[kind]
  return (
    <div className="wrap section article">
      <div className="eyebrow">Investor information</div>
      <h1>{name}</h1>
      {list.map((x) => (
        <p key={x}>{x}</p>
      ))}
      <Link href="/contact" className="textLink">
        Contact the desk <ArrowUpRight />
      </Link>
    </div>
  )
}
