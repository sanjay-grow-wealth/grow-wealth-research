'use client'
import Link from 'next/link'
import { useEffect, useState, useRef, useCallback } from 'react'

import {
  ArrowRight,
  Check,
  ShieldCheck,
  ArrowUpRight,
  LockKeyhole,
  CreditCard,
  Clock3,
  XCircle,
  CircleCheck,
  ArrowLeft,
} from 'lucide-react'
import { useApp, Field, Form, Submit, Tick, Title, useContact, Badge } from './Shared'
import { money, total, tax, periods, standardTerms } from '../lib/catalog.mjs'
export function Plans() {
  const { d, show } = useApp()
  const [filter, set] = useState('All'),
    [duration, term] = useState(3)
  const categories = ['All', ...new Set(d.plans.filter((x) => x.active).map((x) => x.category))]
  useEffect(() => {
    const k = new URLSearchParams(location.search).get('segment')
    if (k) set(k)
  }, [])
  const plans = d.plans.filter((x) => x.active && (filter === 'All' || filter === x.category))
  return (
    <div className="wrap section plans">
      <div className="center heading">
        <div className="eyebrow">Plans & pricing</div>
        <h1>
          Choose your <span className="em">research plan.</span>
        </h1>
        <p>
          Fixed fees, defined access and no profit sharing. Paid enrolment is closed. Ask the desk about
          a plan.
        </p>
      </div>
      <div className="spread filterbar">
        <div className="tabs">
          {categories.map((k) => (
            <button key={k} aria-pressed={filter === k} onClick={() => set(k)}>
              {k}
            </button>
          ))}
        </div>
        <label className="row">
          Duration
          <select value={duration} onChange={(e) => term(+e.target.value)}>
            {Object.entries(periods).map(([v, l]) => (
              <option value={v} key={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="planGrid">
        {plans.map((x) => (
          <article key={x.id} className={'card plan ' + (x.id === 'all' ? 'bundle' : '')}>
            <div className="eyebrow">{x.category}</div>
            <h2>{x.name}</h2>
            <p>{x.desc}</p>
            <div className="price">
              {x.prices[duration] ? (
                <>
                  <strong>{money(x.prices[duration])}</strong>
                  <small>
                    {' '}
                    / {duration} {duration === 1 ? 'month' : 'months'}
                    <br />+ 18% illustrative GST
                  </small>
                </>
              ) : (
                <small>
                  No {periods[duration].toLowerCase()} term. Available{' '}
                  {Object.keys(periods)
                    .filter((k) => x.prices[k])
                    .map((k) => periods[k].toLowerCase())
                    .join(' or ')}
                  .
                </small>
              )}
            </div>
            <ul>
              {[...x.features, 'Research rationale and updates'].map((f, i) => (
                <li key={i}>
                  <Check />
                  {f}
                </li>
              ))}
            </ul>
            {x.prices[duration] ? (
              <button
                className="btn wide"
                aria-label={
                  d.paymentMode === 'off' || d.config.pause ? 'Enquire about ' + x.name : undefined
                }
                onClick={() => show(<Checkout plan={x} months={duration} />)}
              >
                {d.paymentMode === 'off' || d.config.pause ? 'Enquire' : 'Pay Now · Test'} <ArrowRight />
              </button>
            ) : (
              <button
                className="btn secondary"
                onClick={() => term(+Object.keys(periods).find((k) => x.prices[k]))}
              >
                Show available term
              </button>
            )}
          </article>
        ))}
      </div>
      {!plans.length && (
        <p>
          No plans in this segment.{' '}
          <button className="textLink" onClick={() => set('All')}>
            See all
          </button>
        </p>
      )}
      <p className="fine">
        Review the <Link href="/terms">service terms</Link>, <Link href="/refund">refund policy</Link>{' '}
        and <Link href="/compliance">Investor Charter</Link> before enrolment. Services are subject to
        eligibility and applicable fee limits. No automatic billing.
      </p>
    </div>
  )
}
function PriceSummary({ plan, months, base = plan.prices[months] }) {
  return (
    <div className="summaryBox">
      <div className="spread">
        <b>{plan.name}</b>
        <small>{periods[months]}</small>
      </div>
      <div className="spread">
        <span>
          Fee · {months} {months === 1 ? 'month' : 'months'}
        </span>
        <span>{money(base)}</span>
      </div>
      <div className="spread">
        <span>Illustrative GST (18%)</span>
        <span>{money(tax(base))}</span>
      </div>
      <div className="spread">
        <strong>Total</strong>
        <strong>{money(total(base))}</strong>
      </div>
    </div>
  )
}
function planQuery(id, months) {
  return '?plan=' + encodeURIComponent(id) + '&months=' + months
}
export function Checkout({ plan, months }) {
  const { me, act, close, d } = useApp(),
    [duration, term] = useState(months),
    fields = useContact()
  const [saved, set] = useState('')
  const customer = me?.role === 'customer'
  const suffix = planQuery(plan.id, duration)
  if (saved)
    return (
      <div className="stack">
        <Title tag="Enquiry received" title="Thank you">
          Keep reference {saved}. We’ll contact you about {plan.name} during office hours.
        </Title>
        <button className="btn" onClick={close}>
          Done
        </button>
      </div>
    )
  return (
    <div className="stack checkoutPanel">
      <Title tag="Research plans" title={plan.name}>
        Paid enrolment is closed. Send us an enquiry.
      </Title>
      <div className="tabs">
        {Object.keys(periods)
          .filter((k) => plan.prices[k])
          .map((k) => (
            <button key={k} aria-pressed={+k === duration} onClick={() => term(+k)}>
              {periods[k]}
            </button>
          ))}
      </div>
      <PriceSummary plan={plan} months={duration} />
      {(!me || customer) && (
        <Form
          onSubmit={async (p) => {
            const result = await act(
              'enquiry',
              {
                ...p,
                ...(customer ? { name: me.name, phone: me.phone, email: me.email } : {}),
                source: 'Pricing',
                service: plan.name,
                note: periods[duration] + ' plan enquiry',
              },
              { keep: true },
            )
            if (result) set(result.ref)
          }}
        >
          {!me ? (
            fields
          ) : (
            <p>
              Signed in as {me.name} · {me.email}
            </p>
          )}
          <Tick name="agree" required>
            I agree to a follow-up about this plan.
          </Tick>
          <Submit>Send plan enquiry</Submit>
        </Form>
      )}
      {!d.config.pause &&
        d.paymentMode !== 'off' &&
        (!me ? (
          <>
            <Link className="btn secondary" href={'/signup' + suffix}>
              Try test checkout
            </Link>
            <Link className="textLink" href={'/login' + suffix}>
              Sign in to continue
            </Link>
          </>
        ) : customer ? (
          <button
            className="btn secondary"
            onClick={() => act('select', { plan: plan.id, months: duration }, { go: '/onboarding' })}
          >
            Try test checkout
          </button>
        ) : (
          <p>Use a separate customer account for checkout tests.</p>
        ))}
      <Link className="textLink" href={'/contact' + suffix} onClick={close}>
        Ask the desk <ArrowUpRight />
      </Link>
    </div>
  )
}
export function Auth({ signup }) {
  const { me, act, ready, d } = useApp(),
    fields = useContact()
  const [view, set] = useState(signup ? 'create' : 'login'),
    [address, addr] = useState(''),
    [choice, pick] = useState(null)
  useEffect(() => {
    const q = new URLSearchParams(location.search),
      plan = q.get('plan'),
      months = +q.get('months')
    if (d.plans.some((p) => p.active && p.id === plan && p.prices[months])) pick({ plan, months })
  }, [d.plans])
  const suffix = choice ? planQuery(choice.plan, choice.months) : ''
  const title = {
    create: 'Create your account',
    login: 'Welcome back',
    recover: 'Reset your password',
    resetPassword: 'Set a new password',
  }[view]
  async function submit(p) {
    if (view === 'recover') {
      if (await act('recover', p)) {
        addr(p.email)
        set('resetPassword')
      }
      return
    }
    if (view === 'resetPassword') {
      if (await act('resetPassword', { ...p, email: address })) set('login')
      return
    }
    await act(
      view === 'login' ? 'login' : 'register',
      { ...p, ...(choice || {}) },
      {
        go: (r) =>
          r.data.me.role !== 'customer'
            ? '/admin'
            : choice
              ? '/onboarding' + (view === 'login' ? suffix : '')
              : '/customer',
      },
    )
  }
  return (
    <section className="auth section">
      <div className="card authCard">
        <Title tag="Grow Wealth Research" title={me ? 'Your workspace' : title}>
          {me
            ? me.name
            : view === 'create'
              ? 'Create an account to contact support and follow your cases. No identity documents required.'
              : 'Use your registered email address.'}
        </Title>
        {me ? (
          <Link className="btn" href={me.role === 'customer' ? '/customer' : '/admin'}>
            Open my desk
          </Link>
        ) : (
          <>
            <Form key={view} onSubmit={submit}>
              {view === 'create' ? (
                fields
              ) : view === 'resetPassword' ? (
                <>
                  <p>Enter the code sent to {address} if the account is eligible.</p>
                  <Field
                    name="code"
                    label="Email code"
                    autoComplete="one-time-code"
                    required
                    maxLength={8}
                    inputMode="numeric"
                  />
                </>
              ) : (
                <Field
                  name="email"
                  label="Email address"
                  type="email"
                  autoComplete="username"
                  defaultValue={address}
                  required
                />
              )}
              {view !== 'recover' && (
                <Field
                  name="password"
                  type="password"
                  label={view === 'resetPassword' ? 'New password' : 'Password'}
                  minLength={12}
                  maxLength={128}
                  required
                  hint={view === 'login' ? '' : '12–128 characters. Use a unique password.'}
                  autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                />
              )}
              {view === 'login' && (
                <details>
                  <summary>Super Admin sign-in</summary>
                  <Field
                    label="Authenticator code"
                    name="otp"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    maxLength={6}
                  />
                </details>
              )}
              {view === 'create' && (
                <Tick name="agree" required>
                  I accept the{' '}
                  <Link href="/privacy" target="_blank">
                    privacy notice
                  </Link>{' '}
                  and agree to account-related communication.
                </Tick>
              )}
              <Submit>
                {
                  {
                    login: 'Sign in',
                    create: 'Create account',
                    recover: 'Send reset code',
                    resetPassword: 'Save new password',
                  }[view]
                }
              </Submit>
              {view === 'login' && (
                <button type="button" className="textLink" onClick={() => set('recover')}>
                  Forgot password?
                </button>
              )}
              {['recover', 'resetPassword'].includes(view) ? (
                <button type="button" className="textLink" onClick={() => set('login')}>
                  Back to sign in
                </button>
              ) : (
                <Link className="textLink" href={(signup ? '/login' : '/signup') + suffix}>
                  {signup ? 'Already registered? Sign in' : 'Create an account'}
                </Link>
              )}
            </Form>
          </>
        )}
      </div>
    </section>
  )
}
let loading
async function loadGateway() {
  if (window.Razorpay) return true
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://checkout.razorpay.com/v1/checkout.js'
      s.onload = () => (window.Razorpay ? resolve(true) : reject())
      s.onerror = reject
      document.head.appendChild(s)
    }).catch(() => {
      loading = null
      return false
    })
  return loading
}
export function Onboarding() {
  const { d, me, act, busy, problem, ready } = useApp()
  const [order, setOrder] = useState(''),
    [method, pick] = useState('UPI'),
    [opening, open] = useState(false)
  const intent = useRef(''),
    attempt = useRef(false)
  const [asked, setAsked] = useState(false)
  const [wanted, setWanted] = useState(null)
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (q.has('plan')) setWanted({ plan: q.get('plan'), months: +q.get('months') })
  }, [])
  useEffect(() => {
    if (ready && me?.role === 'customer' && wanted && !asked && !me.hold && !busy) {
      setAsked(true)
      act('select', wanted)
    }
  }, [ready, wanted, me?.id, busy, asked])
  const q = me?.selection,
    plan = d.plans.find((p) => p.id === q?.plan)
  const pending = d.payments?.find((p) => p.status === 'Pending')
  const o = d.payments?.find((p) => p.id === order) || pending
  async function showGateway(saved) {
    if (attempt.current) return
    attempt.current = true
    open(true)
    const finish = () => {
      attempt.current = false
      open(false)
    }
    try {
      if (!(await loadGateway())) throw Error()
      const gateway = new window.Razorpay({
        key: d.checkoutKey,
        order_id: saved.ref,
        amount: Math.round(saved.amount * 100),
        currency: 'INR',
        name: 'Grow Wealth Research',
        image: new URL('/brand/mark.png', window.location.origin).href,
        description: 'TEST ONLY · ' + saved.label,
        handler: async (response) => {
          try {
            await act('verifyOrder', { ...response, id: saved.id })
          } finally {
            finish()
          }
        },
        modal: { ondismiss: finish },
        theme: { color: '#193eaf' },
      })
      gateway.open()
    } catch {
      finish()
      problem('Unable to open Razorpay. Resume the same order from this screen.')
    }
  }
  async function pay(outcome) {
    intent.current ||= crypto.randomUUID()
    const r = await act('pay', { outcome, mode: method, key: q.key, request: intent.current })
    if (!r) return
    intent.current = ''
    setOrder(r.ref)
    const saved = r.data.payments.find((x) => x.id === r.ref)
    if (saved?.gateway === 'razorpay_test' && saved.status === 'Pending') await showGateway(saved)
  }
  const disabled = busy || opening || d.config.pause || d.paymentMode === 'off'
  return (
    <section className="auth section">
      <div className="card authCard">
        <div className="stack">
          <Title tag="Test checkout" title="Review your plan">
            No money will be collected. This test does not verify identity, sign an agreement or activate
            research.
          </Title>
          {!ready ? (
            <p>Opening your desk…</p>
          ) : !me || me.role !== 'customer' ? (
            <Link className="btn" href="/login">
              Sign in as a customer
            </Link>
          ) : me.hold ? (
            <p>Contact support to review your account.</p>
          ) : o ? (
            <div className="stack">
              <h2 role="status">
                {o.status === 'Paid' ? 'Test payment successful' : 'Test payment · ' + o.status}
              </h2>
              <p>
                {o.label} · {money(o.amount)} · {o.id}
              </p>
              {o.status === 'Pending' && o.gateway === 'razorpay_test' && (
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => act('abandon', { id: o.id })}
                >
                  Close this test order
                </button>
              )}
              {o.status === 'Pending' &&
                (o.gateway === 'mock' ? (
                  <div className="testOptions">
                    {[true, false].map((paid) => (
                      <button
                        disabled={busy}
                        className="btn secondary"
                        key={String(paid)}
                        onClick={() => act('resolve', { id: o.id, paid })}
                      >
                        {paid ? 'Simulate success' : 'Simulate failure'}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <p>Waiting for provider confirmation. Reuse this order if you closed checkout.</p>
                    <button
                      className="btn"
                      disabled={disabled || d.paymentMode !== 'razorpay_test'}
                      onClick={() => showGateway(o)}
                    >
                      Resume Razorpay test
                    </button>
                  </>
                ))}
              {['Failed', 'Cancelled'].includes(o.status) && q && (
                <button className="btn" onClick={() => setOrder('')}>
                  Try again
                </button>
              )}
              <Link className="textLink" href="/customer/payments">
                View test transactions
              </Link>
            </div>
          ) : !q || !plan || !plan.active || plan.prices[q.months] !== q.base ? (
            <>
              <p>Choose an available plan and review the current quote.</p>
              <Link className="btn" href="/pricing">
                Choose plan
              </Link>
            </>
          ) : (
            <>
              <PriceSummary plan={plan} months={q.months} />
              {q.consent?.terms !== d.config.terms ? (
                <Form
                  onSubmit={() => act('consent', { key: q.key, agree: true, terms: d.config.terms })}
                >
                  <p>
                    Review the{' '}
                    <Link href="/terms" target="_blank">
                      service terms
                    </Link>{' '}
                    and{' '}
                    <Link href="/compliance" target="_blank">
                      Investor Charter
                    </Link>
                    .
                  </p>
                  <Tick name="agree" required>
                    I understand this is a test only and no subscription will start.
                  </Tick>
                  <Submit disabled={disabled}>Continue to test payment</Submit>
                </Form>
              ) : d.paymentMode === 'mock' ? (
                <>
                  <Field
                    label="Test method"
                    value={method}
                    options={['UPI', 'Card', 'Net banking']}
                    onChange={(e) => pick(e.target.value)}
                  />
                  <button className="btn" disabled={disabled} onClick={() => pay('Paid')}>
                    Simulate success
                  </button>
                  <div className="testOptions">
                    {['Failed', 'Pending', 'Cancelled'].map((x, i) => (
                      <button
                        className="btn secondary"
                        disabled={disabled}
                        key={x}
                        onClick={() => pay(x)}
                      >
                        {['Failure', 'Pending', 'Cancel'][i]}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <button className="btn" disabled={disabled} onClick={() => pay('Pending')}>
                  {opening ? 'Opening checkout…' : 'Open Razorpay test'}
                </button>
              )}
              {disabled && !busy && !opening && <p>Checkout is paused.</p>}
            </>
          )}
          <Link href="/customer" className="textLink">
            My desk
          </Link>
        </div>
      </div>
    </section>
  )
}
