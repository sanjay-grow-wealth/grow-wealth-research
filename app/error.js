'use client'
import Link from 'next/link'

export default function ErrorScreen({ retry }) {
  return (
    <main className="wrap section stack" id="main">
      <small className="over">Grow Wealth Research</small>
      <h1>We couldn’t load this screen.</h1>
      <p>If a test payment was in progress, open your desk and check the order before trying again.</p>
      <div className="actions">
        <button className="btn" onClick={() => (retry ? retry() : window.location.reload())}>
          Try again
        </button>
        <Link href="/" className="btn secondary">
          Home
        </Link>
        <Link href="/customer/payments" className="textLink">
          Check orders
        </Link>
      </div>
    </main>
  )
}
