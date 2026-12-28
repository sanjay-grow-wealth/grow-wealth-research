import { useEffect, useRef } from 'react'

export default function MarketIntro({ done }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog?.showModal) {
      done()
      return
    }
    dialog.showModal()
    const t = setTimeout(done, 2900)
    return () => {
      clearTimeout(t)
      dialog.close()
    }
  }, [done])
  return (
    <dialog
      className="marketIntro"
      ref={ref}
      aria-label="Grow Wealth Research introduction"
      onCancel={(e) => {
        e.preventDefault()
        done()
      }}
    >
      <div>
        <svg aria-hidden="true" viewBox="0 0 380 132" fill="none">
          <defs>
            <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#709cff" stopOpacity=".42" />
              <stop offset="1" stopColor="#709cff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path stroke="#ffffff1f" strokeDasharray="3 6" d="M0 28H380M0 62H380M0 96H380" />
          <path
            className="wash"
            fill="url(#wash)"
            d="M7 102L44 90L71 98L120 58L148 72L185 43L215 65L250 46L276 58L316 26L336 37L370 11V132H7Z"
          />
          {[95, 85, 93, 79, 60, 73, 67, 45, 52, 64, 55, 40, 56, 39, 22, 36, 16].map((y, i) => (
            <g
              key={i}
              stroke={i % 3 === 2 ? '#ff905e' : '#7da6ff'}
              strokeLinecap="round"
              style={{ animationDelay: i * 92 + 'ms' }}
            >
              <path d={'M' + (i * 21 + 18) + ' ' + (y - 13) + 'v32'} />
              <path strokeWidth="7" d={'M' + (i * 21 + 18) + ' ' + (y - 5) + 'v15'} />
            </g>
          ))}
          <path
            className="trace"
            pathLength="1"
            stroke="#fff"
            strokeWidth="3"
            strokeLinejoin="round"
            d="M7 102L44 90L71 98L120 58L148 72L185 43L215 65L250 46L276 58L316 26L336 37L370 11"
          />
          <circle cx="370" cy="11" r="5" fill="#ff905e" />
        </svg>
        <span className="brandArt" />
      </div>
      <button type="button" onClick={done}>
        Skip intro
      </button>
    </dialog>
  )
}
