'use client'
import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, ChevronDown, Search } from 'lucide-react'
const faqs = [
  [
    'What is included in a research call?',
    'An instrument, direction, entry condition, risk level, targets, validity and the analysis behind the idea. You decide whether to act using your own broker.',
  ],
  [
    'How do I receive research updates?',
    'Account updates appear in My desk. You can also enable browser notifications on a supported device. Research appears in your dashboard when your subscription is active and your account is eligible.',
  ],
  [
    'Do you guarantee profits?',
    'No. Market movements can cause losses. Subscription fees pay for research access and are independent of your results.',
  ],
  [
    'How much capital do I need?',
    'The subscription fee does not fund trades. Capital needs and risks vary with the instrument, contract and exposure. Review the risks independently.',
  ],
  [
    'What happens when a stop-loss is reached?',
    'An analyst updates the call. An update does not place or close an order with a broker. A stop level cannot guarantee the execution price.',
  ],
  [
    'Can I renew or switch plans?',
    'Use Subscriptions to renew a plan or choose another programme. A renewal begins after the current term ends. You will never be charged automatically.',
  ],
  [
    'How can I verify registration?',
    'Check the legal name and number against the official SEBI intermediary register. Our current disclosures are on the Investor Charter page.',
  ],
  [
    'Where can I raise a complaint?',
    'Use Contact, choose Complaint and keep the case number. The Investor Charter provides escalation routes, including SCORES and SMART ODR.',
  ],
]
export default function FAQ({ standalone = false }) {
  const [q, set] = useState('')
  const rows = faqs.filter((x) => x.join(' ').toLowerCase().includes(q.toLowerCase().trim()))
  return (
    <section className="wrap section split faq" id="faqs">
      <div>
        <div className="eyebrow">FAQs</div>
        {standalone ? <h1>Common questions.</h1> : <h2>Common questions.</h2>}
        <p>Need a little more detail?</p>
        <Link href="/contact" className="textLink">
          Contact the desk <ArrowRight />
        </Link>
      </div>
      <div>
        <label className="search">
          <Search size={19} />
          <input
            type="search"
            aria-label="Search questions"
            placeholder="Search questions"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {rows.map(([t, a]) => (
          <details key={t}>
            <summary>
              {t}
              <ChevronDown />
            </summary>
            <p>{a}</p>
          </details>
        ))}
        {!rows.length && (
          <p role="status">
            No matching answers.{' '}
            <button className="textLink" onClick={() => set('')}>
              Clear search
            </button>
          </p>
        )}
      </div>
    </section>
  )
}
