'use client'
import { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import {
  Moon,
  Sun,
  X,
  ArrowRight,
  ArrowUpRight,
  UserRound,
  BriefcaseBusiness,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react'
import { roles, programmes, publicInfo, statusColor, whatsapp } from '../lib/catalog.mjs'

import MarketIntro from './MarketIntro'
const App = createContext(null)
export const useApp = () => useContext(App)
export function Provider({ children, initial }) {
  const [d, setData] = useState(initial),
    [intro, setIntro] = useState(false),
    [ready, setReady] = useState(false),
    [modal, setModal] = useState(),
    [dialogKey, setDialogKey] = useState(0),
    [error, setErr] = useState(''),
    [toast, setToast] = useState(''),
    [busy, setBusy] = useState(false),
    [dark, setDark] = useState(false)
  const revision = useRef(null),
    identity = useRef(null),
    lock = useRef(false),
    version = useRef(0),
    timer = useRef(),
    route = usePathname(),
    router = useRouter()
  const notify = useCallback((message) => {
    setToast(message)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3600)
  }, [])
  const show = useCallback((element) => {
    setErr('')
    if (element) setDialogKey((k) => k + 1)
    setModal(element)
  }, [])
  const close = useCallback(() => show(null), [show])
  const refresh = useCallback(async () => {
    if (lock.current || document.hidden) return
    const id = ++version.current
    try {
      const res = await fetch(
        '/api/desk' +
          (revision.current ? '?rev=' + revision.current + (identity.current ? '&logged=1' : '') : ''),
        { cache: 'no-store' },
      )
      if (!res.ok) throw Error()
      const result = await res.json()
      if (result.unchanged) return
      if (id === version.current) {
        revision.current = result.data.rev
        setData(result.data)
        setReady(true)
      }
    } catch {
      notify('Desk temporarily unavailable. We’ll reconnect automatically.')
    }
  }, [notify])
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark')
    refresh()
    const t = setInterval(refresh, 45000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  useEffect(() => {
    close()
    setErr('')
  }, [route, close])
  useEffect(() => {
    if (identity.current && identity.current !== d.me?.id) close()
    identity.current = d.me?.id
  }, [d.me?.id, close])
  const finishIntro = useCallback(() => {
    try {
      sessionStorage.setItem('gwr-intro', '1')
    } catch {}
    setIntro(false)
    if (!document.querySelector('dialog[open]:not(.marketIntro)')) show(<Notice />)
  }, [show])
  useEffect(() => {
    if (route !== '/' || d.me) {
      setIntro(false)
      return
    }
    let seen = false
    try {
      if (sessionStorage.getItem('gwr-notice')) return
      seen = sessionStorage.getItem('gwr-intro')
    } catch {}
    if (seen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) finishIntro()
    else setIntro(true)
  }, [route, d.me?.id, finishIntro])
  function theme() {
    const t = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = t
    setDark(!dark)
    try {
      localStorage.setItem('gwr-theme', t)
    } catch {}
  }
  async function act(action, input = {}, opts = {}) {
    if (lock.current) return null
    if (!ready) {
      setErr('Connecting to the desk. Please try again.')
      return null
    }
    lock.current = true
    version.current++
    setBusy(true)
    setErr('')
    try {
      const res = await fetch('/api/desk', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-gwr': '1' },
        body: JSON.stringify({ action, input, actor: d.me?.id || '' }),
      })
      const result = await res.json()
      if (!res.ok) {
        if (res.status === 409 || res.status === 401) setTimeout(refresh, 100)
        throw Error(result.error || 'Please try again.')
      }
      revision.current = result.data.rev
      setData(result.data)
      if (!opts.keep) close()
      if (!opts.quiet && !opts.go) notify(result.msg)
      if (opts.go) router.push(typeof opts.go === 'function' ? opts.go(result) : opts.go)
      return result
    } catch (e) {
      setErr(e.message)
      return null
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function problem(e) {
    setErr(e)
  }
  return (
    <App.Provider
      value={{
        d,
        me: d.me,
        show,
        close,
        act,
        ready,
        refresh,
        busy,
        dark,
        theme,
        notify,
        problem,
        error,
      }}
    >
      <a className="skip" href="#main">
        Skip to content
      </a>
      {d.offline && (
        <div role="alert" className="alert center">
          The desk is temporarily offline. Forms and prices will be available when the connection is
          restored.
        </div>
      )}
      {children}
      {intro && route === '/' && !modal && <MarketIntro done={finishIntro} />}
      {modal && (
        <Modal key={dialogKey} notice={modal.type === Notice}>
          {modal}
        </Modal>
      )}
      {error && !modal && (
        <div role="alert" className="toast danger">
          {error}
          <button className="icon" onClick={() => setErr('')} aria-label="Dismiss error">
            <X />
          </button>
        </div>
      )}
      <div aria-live="polite" className={toast && !modal && !error ? 'toast' : 'sr'}>
        {toast}
      </div>
    </App.Provider>
  )
}
export function Modal({ children, notice }) {
  const { close, error, busy } = useApp(),
    ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    const prev = document.activeElement
    const label = dialog.querySelector('h2')
    if (label) {
      label.id = 'dialog-title'
      dialog.setAttribute('aria-labelledby', label.id)
    }
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = ''
      prev?.focus?.({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (error) ref.current.querySelector('[role="alert"]')?.focus()
  }, [error])
  function done() {
    if (busy) return
    if (notice) ack()
    close()
  }
  return (
    <dialog
      ref={ref}
      aria-label={notice ? 'Important risk notice' : 'Grow Wealth Research dialog'}
      onCancel={(e) => {
        e.preventDefault()
        done()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !notice) done()
      }}
    >
      <div className="modalInner">
        <button onClick={done} className="icon close" aria-label="Close dialog">
          <X />
        </button>
        {error && (
          <div tabIndex="-1" role="alert" className="alert danger">
            {error}
          </div>
        )}
        {children}
      </div>
    </dialog>
  )
}
function ack() {
  try {
    sessionStorage.setItem('gwr-notice', '1')
  } catch {}
}
export function Logo() {
  return (
    <Link href="/" className="brand" aria-label="Grow Wealth Research home">
      <span className="brandArt" aria-hidden="true" />
      <span className="sr">Grow Wealth Research home</span>
    </Link>
  )
}
export function Theme() {
  const { dark, theme } = useApp()
  return (
    <button
      className="icon theme"
      onClick={theme}
      aria-label={'Use ' + (dark ? 'light' : 'dark') + ' mode'}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
}
export function Title({ tag, title, children, as: Heading = 'h2' }) {
  return (
    <div className="modalTitle">
      <small className="over">{tag}</small>
      <Heading>{title}</Heading>
      {children && <p>{children}</p>}
    </div>
  )
}
function Notice() {
  const { close } = useApp()
  return (
    <>
      <div className="noticeIcon">
        <ShieldCheck size={27} />
      </div>
      <Title tag="Before you explore" title="Important risk notice">
        Please read these points before exploring Grow Wealth Research. Our charts use illustrative data.
      </Title>
      <div className="noticeList">
        <p>
          <strong>Investments carry risk.</strong> You may lose capital. Registration and certification
          cannot guarantee returns.
        </p>
        <p>
          <strong>Keep your account secure.</strong> Never share a trading password, OTP or bank details.
          Only preview plans are available. No money or identity documents are collected.
        </p>
      </div>
      <button
        className="btn wide"
        onClick={() => {
          ack()
          close()
        }}
      >
        I understand <ArrowRight />
      </button>
      <div className="center">
        <Link
          href="/compliance"
          className="textLink"
          onClick={() => {
            ack()
            close()
          }}
        >
          Read investor disclosures <ArrowUpRight />
        </Link>
      </div>
    </>
  )
}
export function WhatsApp() {
  return (
    <a
      href={whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      className="wa"
      aria-label="Chat on WhatsApp at +91 88718 03818 (opens a new tab)"
      title="WhatsApp enquiry · opens WhatsApp"
    >
      <svg viewBox="0 0 32 32" fill="none" width="33" height="33" aria-hidden="true">
        <path
          d="M5 23A13 13 0 1 1 10 28L3 30Z"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        <path
          d="M11 9c-2 0-3 2-3 4 0 4 7 11 12 11 3 0 5-4 4-5l-4-2-2 2q-4-2-5-5l1.5-1.7-2-3.3Z"
          fill="currentColor"
        />
      </svg>
    </a>
  )
}
export function Field({ label, options, area, children, hint, ...p }) {
  return (
    <label className="field">
      <span>
        {label}
        {p.required ? ' *' : ''}
      </span>
      {children ||
        (options ? (
          <select {...p}>
            {options.map((z) => {
              const [k, v] = Array.isArray(z) ? z : [z, z]
              return (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            })}
          </select>
        ) : area ? (
          <textarea rows={3} {...p} />
        ) : (
          <input {...p} />
        ))}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Tick({ name, children, ...p }) {
  return (
    <label className="tick">
      <input type="checkbox" name={name} {...p} />
      <span>{children}</span>
    </label>
  )
}
export const values = (e) => Object.fromEntries(new FormData(e.currentTarget))
export function Form({ children, onSubmit, ...p }) {
  return (
    <form
      className="stack"
      method="post"
      {...p}
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(values(e), e)
      }}
    >
      {children}
    </form>
  )
}
export function Submit({ children = 'Save changes', disabled = false }) {
  const { busy, ready } = useApp()
  return (
    <button className="btn" type="submit" disabled={!ready || busy || disabled}>
      {busy ? 'Saving…' : children}
      <ArrowRight />
    </button>
  )
}
export function Badge({ children }) {
  return <span className={'badge ' + statusColor(children)}>{children}</span>
}
export function Empty({ children = 'No matching records.' }) {
  return <div className="empty">{children}</div>
}
export function Confirm({ title, text, accept = 'Confirm', onYes }) {
  return (
    <>
      <Title tag="Review change" title={title}>
        {text}
      </Title>
      <button className="btn" onClick={onYes}>
        {accept}
      </button>
    </>
  )
}
export function useContact() {
  const [info, set] = useState({ name: '', phone: '', email: '' })
  const fields = (
    <>
      {['name', 'phone', 'email'].map((k, i) => (
        <Field
          key={k}
          name={k}
          label={['Full name', 'Mobile number', 'Email address'][i]}
          type={['text', 'tel', 'email'][i]}
          value={info[k]}
          required
          autoComplete={['name', 'tel', 'email'][i]}
          placeholder={['Your full name', '10 digits', 'name@example.com'][i]}
          onChange={(e) => set({ ...info, [k]: e.target.value })}
        />
      ))}
    </>
  )
  return fields
}
export function CaseForm({ kind = 'Complaint', guest = false }) {
  const { act, me } = useApp(),
    [ref, setRef] = useState(''),
    [key, saveKey] = useState('')
  if (ref)
    return (
      <div className="alert">
        <strong>Case {ref} recorded</strong>
        <p>Keep this reference for follow-up with our support team.</p>
        {key && (
          <>
            <p>
              Save this private tracking code now. It is shown once. Use Track case on the contact page
              to read or reply.
            </p>
            <code>{key}</code>
          </>
        )}
      </div>
    )
  return (
    <Form
      onSubmit={async (p) => {
        const a = await act('complaint', p, { keep: true })
        if (a) {
          saveKey(a.caseKey)
          setRef(a.ref)
        }
      }}
    >
      {me?.role !== 'customer' && (
        <>
          <Field label="Name" name="name" required />
          <Field label="Email address" type="email" name="email" required />
        </>
      )}
      <Field name="category" label="Type" options={['Support', 'Complaint']} defaultValue={kind} />
      <Field label="Subject" name="title" required />
      <Field
        label="What happened?"
        name="text"
        area
        required
        maxLength="1500"
        hint="Do not enter identity numbers, financial details or passwords."
      />
      <Tick name="agree" required>
        I consent to the desk processing this case and contacting me about it.
      </Tick>
      <Submit>Submit case</Submit>
    </Form>
  )
}
