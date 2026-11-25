import { useEffect, useState } from 'react'
import { Timer } from 'lucide-react'
const key = 'factory-floor.timer'
function readTimer(): number | null {
  try {
    const v = Number(localStorage.getItem(key))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}
export function PracticeTimer({ onExpiry }: { onExpiry: (expired: boolean) => void }) {
  const [end, setEnd] = useState<number | null>(readTimer),
    [now, setNow] = useState(Date.now)
  const [open, setOpen] = useState(false),
    [minutes, setMinutes] = useState('24')
  const remaining = end === null ? 0 : Math.max(0, Math.ceil((end - now) / 1000))
  useEffect(() => {
    if (end === null) return
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [end])
  useEffect(() => onExpiry(end !== null && remaining === 0), [end, remaining, onExpiry])
  function update(value: number | null) {
    setNow(Date.now())
    setEnd(value)
    setOpen(false)
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, String(value))
    } catch {
      /* Session clock still operates. */
    }
  }
  return (
    <div className="timer-wrap">
      <button
        type="button"
        className="header-control"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Timer size={16} />
        <span>
          {end === null
            ? 'Practice timer'
            : remaining === 0
              ? 'Time expired'
              : Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')}
        </span>
      </button>
      {open && (
        <div className="timer-pop">
          <b>Practice timer</b>
          {end === null ? (
            <>
              <p>Choose a real-world time limit for this attempt.</p>
              <label>
                Minutes{' '}
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
              </label>
              <button
                className="primary"
                disabled={!Number.isInteger(Number(minutes)) || +minutes < 1 || +minutes > 180}
                onClick={() => update(Date.now() + Number(minutes) * 60000)}
              >
                Start countdown
              </button>
            </>
          ) : (
            <>
              <p>
                {remaining
                  ? 'The countdown runs independently of factory hours.'
                  : 'This timed attempt has ended.'}
              </p>
              <button className="secondary" onClick={() => update(null)}>
                Continue untimed
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
