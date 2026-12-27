import Link from 'next/link'
export default function NotFound() {
  return (
    <main className="wrap section">
      <h1>Page unavailable</h1>
      <p>This link may be out of date.</p>
      <Link className="btn" href="/">
        Return home
      </Link>
    </main>
  )
}
