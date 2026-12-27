'use client'
import { useEffect, useState } from 'react'
import { useApp, Field, Form, Submit } from './Shared'
export function VerifyEmail() {
  const { me, d, act } = useApp()
  const [sent, set] = useState(false)
  if (me.verified) return null
  if (!d.channels?.smtp)
    return <p>Email confirmation is temporarily unavailable. You can still check your inbox here.</p>
  return (
    <div className="stack">
      <button
        className="btn secondary"
        onClick={async () => {
          if (await act('requestCode')) set(true)
        }}
      >
        {sent ? 'Resend code' : 'Verify my email'}
      </button>
      {sent && (
        <Form onSubmit={(p) => act('verifyEmail', p)}>
          <Field
            name="code"
            label="Email confirmation code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            required
          />
          <Submit>Confirm email</Submit>
        </Form>
      )}
    </div>
  )
}
export function PushSettings() {
  const { d, act, problem, busy } = useApp()
  const [state, set] = useState('checking')
  useEffect(() => {
    if (
      !d.channels?.push ||
      !window.isSecureContext ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      set('unavailable')
      return
    }
    navigator.serviceWorker
      .getRegistration('/')
      .then(async (r) => set((await r?.pushManager.getSubscription()) ? 'on' : 'off'))
      .catch(() => set('unavailable'))
  }, [d.channels?.push])
  async function change() {
    try {
      if (state === 'off' && (await Notification.requestPermission()) !== 'granted')
        return problem('Notifications are blocked. You can change permission in browser settings.')
      await navigator.serviceWorker.register('/sw.js')
      const worker = await navigator.serviceWorker.ready
      const sub = await worker.pushManager.getSubscription()
      if (state === 'on' && sub) {
        if (await act('push', { endpoint: sub.endpoint })) {
          await sub.unsubscribe()
          set('off')
        }
      } else {
        const key = d.channels.push.replace(/-/g, '+').replace(/_/g, '/')
        const subscription =
          sub ||
          (await worker.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
          }))
        if (await act('push', { subscription: subscription.toJSON() })) set('on')
        else if (!sub) await subscription.unsubscribe()
      }
    } catch {
      problem('Your browser could not register notifications. You can still use the desk inbox.')
    }
  }
  return ['on', 'off'].includes(state) ? (
    <button className="btn secondary small" disabled={busy} onClick={change}>
      {state === 'on' ? 'Turn off alerts on this device' : 'Enable alerts on this device'}
    </button>
  ) : (
    <p className="fine">
      {state === 'checking'
        ? 'Checking notifications…'
        : 'Browser push unavailable here. Use the desk inbox.'}
    </p>
  )
}
