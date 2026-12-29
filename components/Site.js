'use client'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useState, useEffect, useRef } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Menu,
  X,
  ChartNoAxesCombined,
  Layers3,
  Orbit,
  Blocks,
  FileText,
  ShieldCheck,
  Phone,
  Mail,
  Check,
  NotebookPen,
  MessagesSquare,
  Activity,
  Target,
} from 'lucide-react'
import {
  Logo,
  Theme,
  WhatsApp,
  useApp,
  Field,
  Form,
  Tick,
  Title,
  Submit,
  useContact,
  CaseForm,
} from './Shared'
import { docs } from '../lib/catalog.mjs'
const Plans = dynamic(() => import('./Subscribe').then((m) => m.Plans))
const Auth = dynamic(() => import('./Subscribe').then((m) => m.Auth))
const Onboarding = dynamic(() => import('./Subscribe').then((m) => m.Onboarding))
const Compliance = dynamic(() => import('./Policies').then((m) => m.Compliance))
const Policy = dynamic(() => import('./Policies').then((m) => m.Policy))
const FAQ = dynamic(() => import('./FAQ'))
import { disclaimer, whatsapp } from '../lib/catalog.mjs'
const links = [
  ['/', 'Home'],
  ['/pricing', 'Research plans'],
  ['/about', 'About us'],
  ['/contact', 'Contact'],
]
export default function Site({ page }) {
  const { d, me, show } = useApp(),
    [menu, setMenu] = useState(false)
  const c = d.config
  useEffect(() => {
    setMenu(false)
  }, [page])
  const auth = ['login', 'signup', 'onboarding'].includes(page)
  return (
    <>
      <header
        className="mast"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setMenu(false)
            e.currentTarget.querySelector('.burger')?.focus()
          }
        }}
      >
        <div className="utility">
          <div className="wrap spread">
            <span>
              <span className="simDot" />
              Enquiries open{' '}
              <span className="utilOptional">
                ·{' '}
                {d.paymentMode === 'razorpay_test' && !c.pause
                  ? 'Preview plans available'
                  : d.paymentMode === 'razorpay_live' && !c.pause
                    ? 'Checkout for approved clients'
                    : 'Contact the research desk'}
              </span>
            </span>
            <div className="row">
              <Link className="utilOptional" href="/faqs">
                FAQs
              </Link>
              <Link href="/compliance">
                <BookOpen size={15} />
                Investor Charter <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>
        </div>
        <div className="wrap navbar">
          <Logo />
          <nav aria-label="Main navigation" id="menu" className={menu ? 'open' : ''}>
            {links.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                aria-current={
                  '/' + page === href || (page === 'services' && href === '/pricing')
                    ? 'page'
                    : undefined
                }
                onClick={() => setMenu(false)}
              >
                {label}
              </Link>
            ))}
            <div className="mobileOnly">
              <Link href="/faqs">FAQs</Link>
              <Link href="/compliance">Compliance</Link>
              <Link href={me ? (me.role === 'customer' ? '/customer' : '/admin') : '/login'}>
                {me ? 'My dashboard' : 'Sign in'}
              </Link>
              <button
                onClick={() => {
                  setMenu(false)
                  show(<Consult />)
                }}
              >
                Free consultation
              </button>
            </div>
          </nav>
          <div className="row navTools">
            <Theme />
            {me ? (
              <Link className="btn small" href={me.role === 'customer' ? '/customer' : '/admin'}>
                My desk <ArrowRight />
              </Link>
            ) : (
              <>
                <Link className="sign" href="/login">
                  Sign in
                </Link>
                <Link href="/signup" className="btn small">
                  Get started <ArrowUpRight />
                </Link>
              </>
            )}
            <button
              aria-controls="menu"
              aria-expanded={menu}
              aria-label={menu ? 'Close menu' : 'Open menu'}
              className="icon burger"
              onClick={() => {
                setMenu(!menu)
                if (!menu) requestAnimationFrame(() => document.querySelector('#menu a')?.focus())
              }}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      {c.pause && (
        <div className="alert center">
          New subscriptions and research publication are temporarily paused.
        </div>
      )}
      <main id="main">
        {page === '' ? (
          <Home />
        ) : page === 'pricing' || page === 'services' ? (
          <Plans />
        ) : page === 'compliance' ? (
          <Compliance />
        ) : page === 'about' ? (
          <About />
        ) : page === 'faqs' ? (
          <FAQ standalone />
        ) : page === 'contact' ? (
          <Contact />
        ) : page === 'onboarding' ? (
          <Onboarding />
        ) : auth ? (
          <Auth key={page} signup={page === 'signup'} />
        ) : (
          <Policy kind={page} />
        )}
      </main>
      {!auth ? (
        <Footer />
      ) : (
        <div className="authFoot">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Service terms</Link>
          <Link href="/contact">Help</Link>
        </div>
      )}
      {!auth && <WhatsApp />}
    </>
  )
}
// Keep section headings and links in server HTML. Defer the FAQ bundle until it is needed.
function Reveal({ children, defer = false }) {
  const block = useRef(null)
  const [state, set] = useState('initial')
  useEffect(() => {
    const node = block.current
    if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      set('ready')
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect()
          set('ready')
        }
      },
      { rootMargin: defer ? '300px 0px' : '0px 0px -5% 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [defer])
  return (
    <div
      ref={block}
      className={'revealBlock ' + state + (defer ? ' faqSpace' : '')}
      onFocusCapture={() => set('ready')}
    >
      {state === 'ready' || !defer ? (
        children
      ) : (
        <div className="wrap section">
          <Link href="/faqs" className="textLink">
            Read common questions <ArrowRight />
          </Link>
        </div>
      )}
    </div>
  )
}

const tools = [
  ['Equity', ChartNoAxesCombined, 'Intraday and swing setups with price zones and exit updates.'],
  ['Futures', Layers3, 'Index and stock futures with contract-specific research.'],
  ['Options', Orbit, 'Index and stock options with strike and expiry details.'],
  ['Commodities', Blocks, 'Metals and energy contracts across MCX sessions.'],
]
function Home() {
  const { d, show } = useApp()
  return (
    <>
      <section className="hero">
        <div className="wrap heroGrid">
          <div className="pitch">
            <div className="eyebrow">
              <span className="line" />
              Independent market research
            </div>
            <h1>
              {d.config.heading}
              <br />
              <span className="em">{d.config.emphasis}</span>
            </h1>
            <p>{d.config.intro}</p>
            <div className="actions">
              <Link href="/pricing" className="btn">
                Explore plans <ArrowRight />
              </Link>
              <button className="btn secondary" onClick={() => show(<Consult />)}>
                <Phone /> Free consultation
              </button>
            </div>
            <div className="hintRow">
              <ShieldCheck /> Fixed fees <i /> No profit sharing <i /> No auto-trading
            </div>
          </div>
          <Illustration />
        </div>
      </section>
      <section className="assurance">
        <div className="wrap">
          {[
            [NotebookPen, 'Written rationale', 'The reasoning behind every call'],
            [Target, 'Defined risk levels', 'Entry, stop-loss and targets'],
            [MessagesSquare, 'Timely updates', 'From the first alert to the exit'],
          ].map(([Icon, title, sub]) => (
            <div key={title}>
              <Icon />
              <div>
                <h3>{title}</h3>
                <p>{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <Reveal>
        <section className="section wrap">
          <div className="spread bottom heading">
            <div>
              <div className="eyebrow">Research services</div>
              <h2>Find your market.</h2>
            </div>
            <Link className="textLink" href="/pricing">
              Compare all plans <ArrowRight />
            </Link>
          </div>
          <div className="serviceGrid">
            {tools.map(([name, I, text], i) => (
              <Link className="card service" key={name} href={'/pricing?segment=' + name}>
                <div className="spread">
                  <span className={'tile tone' + i}>
                    <I />
                  </span>
                  <ArrowUpRight />
                </div>
                <h3>{name}</h3>
                <p>{text}</p>
                <span className="textLink">
                  Explore {name.toLowerCase()} <ArrowRight size={16} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </Reveal>
      <Reveal>
        <section className="band section">
          <div className="wrap split">
            <div>
              <div className="eyebrow">How it works</div>
              <h2>
                From a plan to
                <br />
                your dashboard.
              </h2>
              <p>Follow a plan from selection to receipt.</p>
              <Link href="/signup" className="textLink">
                Create an account <ArrowRight />
              </Link>
            </div>
            <div className="steps">
              {[
                ['Choose your plan', 'Pick a market and duration, then review the total fee.'],
                [
                  'Sign in or create an account',
                  'Use your email and password to keep your plan and payment history together.',
                ],
                [
                  'Review the total',
                  'Review the fee, accept the terms and open Razorpay when checkout is available.',
                ],
                [
                  'Open your dashboard',
                  'After confirmation, find your receipt, plan dates and support options in My desk.',
                ],
              ].map(([n, s], i) => (
                <div key={n}>
                  <span>0{i + 1}</span>
                  <div>
                    <h3>{n}</h3>
                    <p>{s}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </Reveal>
      <Reveal defer>
        <FAQ />
      </Reveal>
      <Reveal>
        <ActionPanel />
      </Reveal>
    </>
  )
}
const charts = [
  [
    'Equity',
    'NOVA',
    'Buy',
    502,
    504,
    497,
    512,
    521,
    527,
    [
      30, 37, 34, 29, 41, 49, 44, 54, 62, 60, 53, 57, 47, 40, 44, 52, 61, 56, 70, 78, 72, 81, 92, 87, 95,
      109, 100, 94, 102, 111, 118, 114, 128, 121, 135, 144,
    ],
  ],
  [
    'Futures',
    'ARC',
    'Buy',
    645,
    647,
    640,
    655,
    664,
    670,
    [
      22, 25, 40, 48, 54, 44, 50, 66, 63, 59, 48, 52, 46, 38, 44, 55, 59, 65, 82, 79, 95, 101, 103, 86,
      73, 78, 69, 84, 97, 104, 119, 113, 125, 142, 129, 145,
    ],
  ],
  [
    'Options',
    'ASTER',
    'Buy',
    114,
    116,
    109,
    124,
    133,
    139,
    [
      52, 41, 32, 38, 30, 37, 46, 54, 39, 36, 30, 37, 51, 40, 53, 57, 55, 65, 82, 89, 78, 91, 87, 95, 91,
      106, 115, 102, 90, 100, 112, 123, 119, 135, 125, 144,
    ],
  ],
]
function Illustration() {
  const [i, set] = useState(0),
    { show } = useApp()
  const [cat, sym, side, n, end, stop, t1, t2, t3, vs] = charts[i]
  return (
    <div className="art">
      <div className="chartCard">
        <div className="spread">
          <div className="row chartName">
            <div className="tickerMark">
              <Activity />
            </div>
            <div>
              <strong>
                {sym} <small>/ {cat}</small>
              </strong>
              <span>Sample research call</span>
            </div>
          </div>
          <span className="sampleTag">Illustration</span>
        </div>
        <div className="chartTabs" aria-label="Illustrative research segment">
          {charts.map(([t], j) => (
            <button key={t} onClick={() => set(j)} aria-pressed={i === j}>
              {t}
            </button>
          ))}
        </div>
        <svg
          className="plot"
          viewBox="0 0 468 202"
          role="img"
          aria-label={'Fictional ' + cat + ' candlestick illustration. Values are given below.'}
        >
          <defs>
            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--spark)" stopOpacity=".15" />
              <stop offset="1" stopColor="var(--spark)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[13, 49, 85, 121, 157, 193].map((y) => (
            <path key={y} d={'M0 ' + y + 'H460'} stroke="var(--grid)" strokeDasharray="3 4" />
          ))}
          {Array.from({ length: 10 }, (_, v) => (
            <path key={v} d={'M' + (5 + v * 44) + ' 5V195'} stroke="var(--grid)" opacity=".65" />
          ))}
          <path
            d={'M5 195 ' + vs.map((v, k) => 'L' + (5 + k * 10.4) + ' ' + (195 - v)).join(' ') + ' V195Z'}
            fill="url(#area)"
          />
          {vs.map((v, k) => {
            const x = 6 + k * 10.4,
              y = 184 - v,
              open = 184 - (vs[k - 1] || 20) + ((k % 3) - 1) * 3.5
            return (
              <g key={k} style={{ color: open >= y ? 'var(--spark)' : 'var(--fall)' }}>
                <path
                  d={
                    'M' +
                    x +
                    ' ' +
                    (Math.min(y, open) - 4 - (k % 6)) +
                    'V' +
                    (Math.max(y, open) + 4 + (k % 8))
                  }
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <rect
                  x={x - 3.15}
                  width="6.3"
                  y={Math.min(y, open)}
                  height={Math.max(3, Math.abs(open - y))}
                  rx="1.4"
                  fill="currentColor"
                />
              </g>
            )
          })}
          {[
            [21, 'Target', 'var(--target)'],
            [92, 'Entry', 'var(--accent)'],
            [160, 'Stop', 'var(--down)'],
          ].map(([y, label, color]) => (
            <g key={label}>
              <line x1="228" x2="400" y1={y} y2={y} stroke={color} strokeDasharray="4 3" />
              <rect x={394} y={y - 12} width="72" height="24" rx="5" fill={color} opacity=".12" />
              <text x="430" y={y + 4} fill={color} fontWeight="650" fontSize="13" textAnchor="middle">
                {label}
              </text>
            </g>
          ))}
        </svg>
        <div className="levels">
          {[
            ['Entry zone', '₹' + n + '–' + end],
            ['Stop-loss', '₹' + stop],
            ['Target 1', '₹' + t1],
          ].map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <button
          className="rationaleLink"
          onClick={() =>
            show(
              <>
                <Title tag={sym + ' / Illustrative example'} title="Research rationale">
                  The fictional price series made a higher low after a pullback. The entry range marks a
                  retest of the previous breakout. A move below the stop would invalidate this idea.
                </Title>
                <p>
                  Illustrative targets • ₹{t1}, ₹{t2} and ₹{t3}
                </p>
                <p className="alert">
                  Synthetic data for demonstrating the call format. No real security or trading signal.
                </p>
              </>,
            )
          }
        >
          <FileText size={18} />
          View rationale <ArrowUpRight size={18} />
        </button>
      </div>
      <div className="chartCaption">Synthetic example only · No live market data</div>
    </div>
  )
}
export function ActionPanel() {
  return (
    <section className="wrap cta">
      <div>
        <h2>Explore the research desk.</h2>
        <p>See how a recommendation looks from a subscriber’s perspective.</p>
      </div>
      <Link href="/pricing" className="btn white">
        Compare plans <ArrowRight />
      </Link>
    </section>
  )
}
export function Intro({ tag, title, children }) {
  return (
    <section className="intro">
      <div className="wrap">
        <div className="eyebrow">{tag}</div>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </section>
  )
}
function About() {
  const { d } = useApp()
  return (
    <>
      <Intro tag="About Grow Wealth" title="A closer look at our process.">
        {d.config.about}
      </Intro>
      <section className="wrap section split">
        <div>
          <h2>How an idea becomes a call.</h2>
          <p>
            Our illustrative approach brings the market context, risk and reasoning into the same record.
            Read each assumption before deciding whether an idea makes sense for you.
          </p>
          <Link className="textLink" href="/compliance">
            Investor protection <ArrowRight />
          </Link>
        </div>
        <div className="steps">
          {[
            ['Market context', 'Compare sector moves, broader trends and liquidity.'],
            [
              'Instrument selection',
              'Check price structure and, for derivatives, expiry and volatility.',
            ],
            [
              'Risk definition',
              'Record the conditions for entry and the point where the idea no longer holds.',
            ],
            [
              'Written follow-through',
              'Attach supporting research and keep dated updates through closure.',
            ],
          ].map(([t, x], i) => (
            <div key={t}>
              <span>0{i + 1}</span>
              <div>
                <h3>{t}</h3>
                <p>{x}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <ActionPanel />
    </>
  )
}
export function Consult() {
  return (
    <>
      <Title tag="Free consultation" title="Request a callback">
        Choose your area of interest and share your contact details with our team.
      </Title>
      <LeadForm />
    </>
  )
}
function LeadForm({ source = 'Consultation' }) {
  const { d, act } = useApp(),
    fields = useContact(),
    [ref, setRef] = useState(''),
    [service, setService] = useState('General enquiry')
  useEffect(() => {
    if (source === 'Website') {
      const item = d.plans.find((p) => p.id === new URLSearchParams(location.search).get('plan'))
      if (item) setService(item.name)
    }
  }, [source])
  if (ref)
    return (
      <div className="alert" role="status">
        <b>Enquiry saved · {ref}</b>
        <p>Our team will contact you during office hours. Keep this reference for follow-up.</p>
      </div>
    )
  return (
    <Form
      onSubmit={async (p) => {
        const res = await act(
          'enquiry',
          {
            ...p,
            source:
              source === 'Website' && new URLSearchParams(location.search).has('plan')
                ? 'Pricing'
                : source,
          },
          { keep: true },
        )
        if (res) setRef(res.ref)
      }}
    >
      <input
        className="sr"
        tabIndex="-1"
        aria-label="Leave blank"
        aria-hidden="true"
        autoComplete="off"
        name="company"
        type="text"
      />
      {fields}
      <Field
        label="Preferred service"
        name="service"
        value={service}
        onChange={(e) => setService(e.target.value)}
        options={['General enquiry', ...d.plans.filter((p) => p.active).map((p) => p.name)]}
      />
      <Field label="Question (optional)" area name="note" />
      <Tick name="agree" required>
        I agree to be contacted about my enquiry and have read the privacy notice.
      </Tick>
      <Submit>Request callback</Submit>
    </Form>
  )
}
function Contact() {
  const { d } = useApp(),
    c = d.config
  const [mode, set] = useState('Enquiry')
  useEffect(() => {
    if (location.hash === '#complaint' && !location.search) set('Complaint')
  }, [])
  return (
    <>
      <Intro tag="Contact us" title="Talk to the research desk.">
        Ask about a plan, get help with access or raise an investor complaint.
      </Intro>
      <section className="section wrap split">
        <div className="stack">
          <h2>Desk information</h2>
          <p>{c.hours}</p>
          <div className="row">
            <Phone /> <a href={'tel:' + c.phone.replace(/[^+0-9]/g, '')}>{c.phone}</a>
          </div>
          <div className="row">
            <Mail /> <a href={'mailto:' + c.email}>{c.email}</a>
          </div>
          <p>
            <b>{c.proprietor}</b> · Proprietor
            <br />
            {c.address}
          </p>
          <p>
            WhatsApp opens an external conversation. Never share PAN, Aadhaar, trading passwords or OTPs.
          </p>
          <a href={whatsapp} className="textLink" rel="noreferrer" target="_blank">
            Open WhatsApp <ArrowUpRight />
          </a>
          <Link href="/compliance#grievance-redressal" className="textLink">
            Complaint escalation <ArrowRight />
          </Link>
        </div>
        <div className="card stack" id="complaint">
          <div className="tabs">
            {['Enquiry', 'Support', 'Complaint', 'Track case'].map((s) => (
              <button key={s} aria-pressed={mode === s} onClick={() => set(s)}>
                {s}
              </button>
            ))}
          </div>
          {mode === 'Track case' ? (
            <GuestCase />
          ) : mode === 'Enquiry' ? (
            <LeadForm source="Website" />
          ) : (
            <CaseForm key={mode} kind={mode} />
          )}
        </div>
      </section>
    </>
  )
}
function Footer() {
  const { d, show } = useApp()
  return (
    <footer>
      <div className="wrap">
        <div className="footerGrid">
          <div>
            <Logo />
            <p>Sanjay Gupta · Proprietor</p>
            <p>{d.config.registration}</p>
            <button className="textLink" onClick={() => show(<Consult />)}>
              Free consultation <ArrowUpRight />
            </button>
          </div>
          <nav aria-label="Explore">
            <h3>Explore</h3>
            {[...links, ['/faqs', 'FAQs'], ['/login', 'Sign in']].map(([url, label]) => (
              <Link href={url} key={url}>
                {label}
              </Link>
            ))}
            <Link href="/services">Research services</Link>
          </nav>
          <nav aria-label="Investor resources">
            <h3>Investor resources</h3>
            {docs.map(([id, l]) => (
              <Link href={'/compliance#' + id} key={id}>
                {l}
              </Link>
            ))}
          </nav>
          <div>
            <h3>Get in touch</h3>
            <p>
              {d.config.phone}
              <br />
              {d.config.email}
            </p>
            <p>{d.config.hours}</p>
            <p>{d.config.address}</p>
            <Link className="textLink" href="/contact#complaint">
              Raise a complaint <ArrowUpRight />
            </Link>
          </div>
        </div>
        <div className="footRisk">
          {disclaimer} Use only the official checkout in your account. Never share passwords or payment
          codes.
        </div>
        <div className="spread footEnd">
          <span>© 2026 Grow Wealth Research</span>
          <div className="actions">
            {['terms', 'privacy', 'refund', 'accessibility'].map((x) => (
              <Link key={x} href={'/' + x}>
                {x[0].toUpperCase() + x.slice(1)}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}

function GuestCase() {
  const { act } = useApp()
  const [data, set] = useState(),
    [access, key] = useState()
  async function submit(p, e) {
    const response = await act('trackCase', p, { quiet: true })
    if (response) {
      set(response.caseView)
      key({ id: p.id, key: p.key })
    }
  }
  if (!data)
    return (
      <Form onSubmit={submit}>
        <h3>Track a guest case</h3>
        <p>If you signed in when opening your case, use Help &amp; complaints in My desk.</p>
        <Field name="id" label="Case number" placeholder="CASE-…" required />
        <Field name="key" label="Private tracking code" autoComplete="off" type="password" required />
        <Submit>View case</Submit>
      </Form>
    )
  return (
    <div className="stack">
      <h3>
        {data.title} · {data.status}
      </h3>
      {data.thread.map((m, i) => (
        <article key={i}>
          <strong>{m.by}</strong>
          <p>{m.text}</p>
        </article>
      ))}
      <Form key={data.thread.length} onSubmit={(p) => submit({ ...access, ...p })}>
        <Field label="Reply" name="note" area maxLength={1200} required />
        <Submit>Send reply</Submit>
      </Form>
      <button
        className="textLink"
        onClick={() => {
          set(null)
          key(null)
        }}
      >
        Close case view
      </button>
    </div>
  )
}
