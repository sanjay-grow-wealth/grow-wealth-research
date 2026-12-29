'use client'
import Link from 'next/link'
import { useEffect, useState, useRef } from 'react'

import {
  ArrowRight,
  Check,
  Download,
  ArrowUpRight,
  LockKeyhole,
  CircleCheck,
  ArrowLeft,
} from 'lucide-react'
import { useApp, Field, Form, Submit, Tick, Title, useContact } from './Shared'
import { money, total, tax, periods, date, LIVE, TEST, isGateway, inGateway } from '../lib/catalog.mjs'
export function Plans() {
  const { d, show } = useApp()
  const [filter, set] = useState('All'),
    [duration, term] = useState(3)
  const categories = ['All', ...new Set(d.plans.filter((x) => x.active).map((x) => x.category))]
  useEffect(() => {
    const k = new URLSearchParams(location.search).get('segment')
    if (k && categories.includes(k)) set(k)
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
          Fixed fees and no profit sharing.{' '}
          {d.paymentMode === 'razorpay_test' && !d.config.pause
            ? 'Explore checkout in the Razorpay sandbox. No money moves or live research access.'
            : d.paymentMode === LIVE && !d.config.pause
              ? 'Checkout is available after the desk confirms your enrolment.'
              : 'Contact the desk about your preferred plan.'}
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
                    <br />
                    {d.paymentMode === LIVE
                      ? d.gstPercent
                        ? '+ ' + d.gstPercent + '% GST'
                        : 'No GST added'
                      : '+ 18% illustrative GST'}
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
                {d.paymentMode === 'off' || d.config.pause ? 'Enquire' : 'Pay Now'} <ArrowRight />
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
function PriceSummary({ plan, months, base = plan.prices[months], order }) {
  const { d } = useApp()
  const live = (order?.gateway || d.paymentMode) === LIVE
  const rate = order ? (order.gstPercent ?? 18) : (d.gstPercent ?? 18)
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
        <span>{live ? (rate ? 'GST (' + rate + '%)' : 'GST added') : 'Illustrative GST (18%)'}</span>
        <span>{money(tax(base, rate))}</span>
      </div>
      <div className="spread">
        <strong>Total</strong>
        <strong>{money(order?.amount ?? total(base, rate))}</strong>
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
  const enabled = isGateway(d.paymentMode) && !d.config.pause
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
        {enabled
          ? d.paymentMode === LIVE
            ? 'One-time payment through Razorpay once the desk confirms your enrolment.'
            : 'Razorpay sandbox · No charge or live research.'
          : 'Send an enquiry to the research desk.'}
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
      {enabled &&
        (!me ? (
          <>
            <Link className="btn" href={'/signup' + suffix}>
              Create account and continue <ArrowRight />
            </Link>
            <Link className="btn secondary" href={'/login' + suffix}>
              Sign in to continue
            </Link>
          </>
        ) : customer ? (
          <button
            className="btn"
            onClick={() => act('select', { plan: plan.id, months: duration }, { go: '/onboarding' })}
          >
            Continue to checkout <ArrowRight />
          </button>
        ) : (
          <p>Use your customer account to check out.</p>
        ))}
      {(!me || customer) && (
        <details open={!enabled}>
          <summary>Enquire about this plan</summary>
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
        </details>
      )}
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
        go: (r) => (r.data.me.role !== 'customer' ? '/admin' : choice ? '/onboarding' : '/customer'),
      },
    )
  }
  return (
    <section className="auth section">
      <div className="card authCard">
        <Title as="h1" tag="Grow Wealth Research" title={me ? 'Your workspace' : title}>
          {me
            ? me.name
            : view === 'create'
              ? 'Save your plans, payment receipts and support conversations in one place.'
              : 'Use your registered email address.'}
        </Title>
        {me ? (
          <Link className="btn" href={me.role === 'customer' ? '/customer' : '/admin'}>
            Open my desk
          </Link>
        ) : (
          <>
            {choice && (
              <p className="sandboxNote">
                {d.plans.find((p) => p.id === choice.plan)?.name} · {periods[choice.months]} · Continue
                to checkout after sign-in.
              </p>
            )}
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
                  required
                  hint={view === 'login' ? '' : 'Use a long, unique password.'}
                  autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                />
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
function loadGateway() {
  if (window.Razorpay) return Promise.resolve()
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      const fail = () => {
        clearTimeout(timer)
        script.remove()
        loading = null
        reject(new Error('Checkout did not load.'))
      }
      const timer = setTimeout(fail, 15000)
      script.async = true
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.onerror = fail
      script.onload = () => {
        clearTimeout(timer)
        if (window.Razorpay) resolve()
        else fail()
      }
      document.head.appendChild(script)
    })
  return loading
}
const orderOpen = (o) => isGateway(o.gateway) && ['Creating', 'Pending', 'Authorised'].includes(o.status)
function resultCopy(o) {
  switch (o.status) {
    case 'Paid':
      return ['Payment confirmed', 'Your plan and receipt are saved in your dashboard.']
    case 'Review required':
      return [
        'Payment received for review',
        'Please do not pay again. Contact the desk with this receipt. Your plan has not been activated.',
      ]
    case 'Authorised':
      return [
        'Awaiting confirmation',
        'Razorpay authorised the payment. Please wait for capture before trying again.',
      ]
    case 'Failed':
      return [
        'Payment failed',
        'No plan was activated by this attempt. You can review the plan and retry.',
      ]
    case 'Creating':
      return ['Preparing your order', 'Your order is saved. Please wait for the checkout to be ready.']
    case 'Cancelled':
      return [
        'Checkout closed',
        'You can choose another plan. Any late confirmation will appear in Payments.',
      ]
    case 'Pending':
      return [
        'Complete your payment',
        'If you already paid, check the status before reopening checkout.',
      ]
    default:
      return [o.status, 'View your receipt and refund details in Payments.']
  }
}
export function Onboarding() {
  const { d, me, act, busy, problem, ready, refresh } = useApp()
  const [selected, select] = useState(null),
    [phase, stage] = useState(''),
    [message, say] = useState('')
  const attempt = useRef(false),
    intent = useRef(''),
    frame = useRef(null),
    current = useRef(true)
  const q = me?.selection,
    plan = d.plans.find((p) => p.id === q?.plan && p.active)
  const live = d.paymentMode === LIVE
  const checkout = isGateway(d.paymentMode) && !!d.checkoutKey && !d.config.pause && !me?.hold
  const pending = d.payments?.find((x) => inGateway(x, d.paymentMode) && orderOpen(x))
  const o = selected ? d.payments?.find((x) => x.id === selected) : pending
  const sub = o && d.subs?.find((s) => s.order === o.id)
  const currentOrder = !o || inGateway(o, d.paymentMode)
  const waiting = live && !me?.canPayLive
  const enabled = checkout && !waiting && currentOrder
  const blocked = busy || !!phase
  const visible = useRef(null)
  visible.current = { act, refresh }
  useEffect(() => {
    current.current = true
    const read = () => select(new URLSearchParams(location.search).get('order') || '')
    read()
    window.addEventListener('popstate', read)
    return () => {
      current.current = false
      window.removeEventListener('popstate', read)
      frame.current?.close?.()
    }
  }, [])
  function remember(id) {
    select(id)
    window.history.replaceState(
      window.history.state,
      '',
      '/onboarding' + (id ? '?order=' + encodeURIComponent(id) : ''),
    )
  }
  useEffect(() => {
    if (selected === '' && pending && !attempt.current && me?.role === 'customer') remember(pending.id)
  }, [selected, pending?.id, me?.role])
  useEffect(() => {
    if (!o?.invoice || selected === null) return
    document.getElementById('checkout-result')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [o?.invoice, selected])
  useEffect(() => {
    if (!o || !orderOpen(o) || phase || !enabled || me?.role !== 'customer') return
    let count = 0
    const update = () => {
      if (attempt.current || document.hidden) return
      if (o.status === 'Creating' && Date.now() - Date.parse(o.at) < 60000) visible.current.refresh()
      else visible.current.act('checkOrder', { id: o.id }, { quiet: true, keep: true })
    }
    const interval = setInterval(
      () => {
        if (++count <= (o.status === 'Creating' ? 26 : 4)) update()
        else clearInterval(interval)
      },
      o.status === 'Creating' ? 2500 : 6500,
    )
    const focus = () => {
      if (!document.hidden) update()
    }
    document.addEventListener('visibilitychange', focus)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', focus)
    }
  }, [o?.id, o?.status, phase, enabled, me?.id])
  function release() {
    attempt.current = false
    frame.current = null
    if (current.current) stage('')
  }
  async function start(saved) {
    if (attempt.current || !enabled) return
    attempt.current = true
    say('')
    stage('Preparing checkout…')
    try {
      let order = saved,
        checkoutKey
      if (!order) {
        if (
          !(await act(
            'consent',
            {
              key: q.key,
              terms: d.config.terms,
              agree: true,
              gateway: d.paymentMode,
              amount: total(q.base, d.gstPercent),
            },
            { quiet: true },
          ))
        )
          return release()
        intent.current ||= crypto.randomUUID()
        const r = await act('pay', { key: q.key, request: intent.current }, { quiet: true })
        if (!r) {
          intent.current = ''
          await refresh()
          return release()
        }
        intent.current = ''
        checkoutKey = r.data.checkoutKey
        order = r.data.payments.find((x) => x.id === r.ref)
        if (!current.current || !order) return release()
        remember(order.id)
        if (order.quote !== q.key || order.status !== 'Pending') return release()
      } else {
        const r = await act('resumeOrder', { id: order.id }, { quiet: true })
        if (!r) return release()
        checkoutKey = r.data.checkoutKey
        order = r.data.payments.find((x) => x.id === order.id)
        if (!order || order.status !== 'Pending') return release()
      }
      if (!inGateway(order, d.paymentMode) || !checkoutKey || checkoutKey !== d.checkoutKey) {
        problem('Checkout settings changed. Refresh and review your order before paying.')
        return release()
      }
      await loadGateway()
      if (!current.current) return release()
      let resolved = false
      const finish = async (kind, response) => {
        if (resolved || !current.current) return
        resolved = true
        stage('Confirming with Razorpay…')
        try {
          const r =
            kind === 'success'
              ? await act(
                  'verifyOrder',
                  {
                    id: order.id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_signature: response.razorpay_signature,
                  },
                  { quiet: true },
                )
              : await act('checkOrder', { id: order.id }, { quiet: true })
          const result = r?.data.payments.find((x) => x.id === order.id)
          if (!result) say('Confirmation is delayed. Check the saved order before you retry.')
          else if (result.status === 'Pending')
            say(
              kind === 'closed'
                ? 'Checkout closed. Your order is saved.'
                : kind === 'failed'
                  ? 'This attempt failed. Check the status or reopen your order.'
                  : 'Waiting for Razorpay to confirm the payment.',
            )
        } finally {
          release()
        }
      }
      const gateway = new window.Razorpay({
        key: checkoutKey,
        order_id: order.ref,
        amount: Math.round(order.amount * 100),
        currency: 'INR',
        name: 'Grow Wealth Research',
        description: order.label + ' · ' + periods[order.months],
        image: new URL('/brand/mark.png', location.origin).href,
        prefill: { name: me.name, email: me.email, contact: '+91' + me.phone },
        handler: (response) => finish('success', response),
        modal: { ondismiss: () => finish('closed'), escape: true, confirm_close: true },
        retry: { enabled: false },
        theme: { color: '#193eaf' },
      })
      frame.current = gateway
      gateway.on('payment.failed', () => {
        finish('failed')
        gateway.close?.()
      })
      stage('Checkout open…')
      gateway.open()
    } catch {
      release()
      problem('Could not open Razorpay. Check your connection and resume this order.')
    }
  }
  async function retry() {
    const r = await act('select', { plan: o.plan, months: o.months }, { quiet: true })
    if (r) {
      say('')
      remember('')
    }
  }
  if (!ready || selected === null)
    return (
      <p className="loading" role="status">
        Opening checkout…
      </p>
    )
  if (me?.role !== 'customer')
    return (
      <div className="wrap section stack center">
        <h1>Customer checkout</h1>
        <p>Use your customer account to review your plan.</p>
        <Link className="btn" href={me ? '/admin' : '/login'}>
          {me ? 'Open dashboard' : 'Sign in'}
        </Link>
      </div>
    )
  const valid =
    plan &&
    q.base === plan.prices[q.months] &&
    q.gateway === d.paymentMode &&
    q.gstPercent === d.gstPercent
  const [title, description] = o
    ? resultCopy(o)
    : ['Review your plan', 'Confirm your details and the full one-time amount.']
  return (
    <section className="auth section">
      <div className="card authCard stack checkoutCard">
        <div aria-live="polite" id="checkout-result" tabIndex={-1}>
          {o?.invoice && o.status === 'Paid' && (
            <CircleCheck className="confirmedMark" aria-hidden="true" />
          )}
          <Title as="h1" tag={o ? o.id : 'Secure checkout'} title={title}>
            {description}
          </Title>
          {message && (!o || orderOpen(o)) && <p>{message}</p>}
          {o && orderOpen(o) && q && (q.plan !== o.plan || q.months !== o.months) && (
            <p>An earlier order is still open. Complete it or close it before choosing another plan.</p>
          )}
        </div>
        {(o ? o.test : d.paymentMode === TEST) && (
          <p className="sandboxNote">Razorpay sandbox · No charge or live research.</p>
        )}
        {waiting && checkout && (!o || o.status === 'Pending') && (
          <div className="summaryBox" role="status">
            <strong>Enrolment confirmation needed</strong>
            <p>
              The desk must enable checkout for your account. Contact the desk with your account
              reference {me.id}. Do not send identity documents here.
            </p>
            <Link className="textLink" href="/contact">
              Contact the desk
            </Link>
            <button className="btn secondary" onClick={() => refresh()}>
              Check enrolment status
            </button>
          </div>
        )}
        {o ? (
          <>
            <PriceSummary plan={{ name: o.label }} months={o.months} base={o.base} order={o} />
            {sub && (
              <div className="summaryBox termDates">
                <strong>
                  {sub.status === 'Cancelled'
                    ? 'Cancelled'
                    : sub.test
                      ? 'Preview term'
                      : 'Subscription term'}
                </strong>
                <p>
                  {date(sub.start)} – {date(sub.end)}
                </p>
              </div>
            )}
            {o.invoice && (
              <button
                className="btn"
                onClick={() =>
                  import('./Files')
                    .then((m) => m.invoice(o, sub, d.config))
                    .catch(() => problem('Could not create your receipt. Try again in Payments.'))
                }
              >
                <Download />
                Download receipt
              </button>
            )}
            {o.status === 'Pending' && enabled && (
              <button className="btn" disabled={blocked} onClick={() => start(o)}>
                {phase || 'Resume payment'}
              </button>
            )}
            {o.ref && !o.invoice && currentOrder && (
              <button
                className="btn secondary"
                disabled={blocked}
                onClick={() => act('checkOrder', { id: o.id })}
              >
                Check payment status
              </button>
            )}
            {o.status === 'Pending' && currentOrder && (
              <button
                className="textLink"
                disabled={blocked}
                onClick={() => act('abandon', { id: o.id }, { go: '/pricing' })}
              >
                Close order and choose another plan
              </button>
            )}
            {['Failed', 'Cancelled'].includes(o.status) && enabled && (
              <button className="btn" disabled={blocked} onClick={retry}>
                Review and retry
              </button>
            )}
            <Link className="btn secondary" href="/customer">
              Go to dashboard <ArrowRight />
            </Link>
            <Link className="textLink" href="/customer/payments">
              View orders and receipts
            </Link>
          </>
        ) : waiting && checkout && valid && !selected ? (
          <PriceSummary plan={plan} months={q.months} base={q.base} />
        ) : valid && enabled && !selected ? (
          <Form key={q.key + '-' + d.config.terms} onSubmit={() => start(null)}>
            <p>
              {me.name}
              <br />
              {me.email}
            </p>
            <PriceSummary plan={plan} months={q.months} base={q.base} />
            <Tick name="agree" required>
              {live && 'I confirm this one-time charge and the terms provided by the desk. '}I accept the{' '}
              <Link href="/terms" target="_blank">
                service terms
              </Link>{' '}
              and{' '}
              <Link href="/refund" target="_blank">
                refund policy
              </Link>{' '}
              and have read the{' '}
              <Link href="/compliance" target="_blank">
                Investor Charter
              </Link>
              .
            </Tick>
            <button className="btn" disabled={blocked} type="submit">
              <LockKeyhole />
              {phase || 'Pay ' + money(total(q.base, d.gstPercent))}
            </button>
          </Form>
        ) : (
          <p>
            {selected
              ? 'Order unavailable in this account.'
              : !enabled
                ? 'Checkout is currently closed. Contact the desk for assistance.'
                : q
                  ? 'Your saved quote changed. Select the plan again to see the current total.'
                  : 'Choose an available plan to see your current price.'}
          </p>
        )}
        <Link className="textLink" href="/pricing">
          <ArrowLeft /> View plans
        </Link>
      </div>
    </section>
  )
}
