import { useEffect, useState } from 'react'
import { Play, RotateCcw, Square, Timer } from 'lucide-react'
import { remainingSeconds } from './storage.ts'
import type { GameRound } from './storage.ts'

interface GameTimerProps {
  round: GameRound
  onExpire: (deadline: number) => void
  toggle: () => void
  restart: () => void
}

export function GameTimer({ round, onExpire, toggle, restart }: GameTimerProps) {
  const { endsAt, pausedMs } = round
  const [seconds, setSeconds] = useState(() => remainingSeconds(endsAt))
  useEffect(() => {
    if (pausedMs !== undefined) return
    let timer: number
    function tick() {
      window.clearTimeout(timer)
      const now = Date.now()
      const left = remainingSeconds(endsAt, now)
      setSeconds(left)
      if (left === 0) {
        onExpire(endsAt)
        return
      }
      timer = window.setTimeout(tick, endsAt - now - (left - 1) * 1000)
    }
    tick()
    window.addEventListener('pageshow', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pageshow', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [endsAt, pausedMs, onExpire])

  const paused = pausedMs !== undefined
  const left = paused ? Math.ceil(pausedMs / 1000) : seconds
  const time =
    String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0')
  return (
    <div className={'game-clock' + (left <= 60 ? ' last-minute' : '')}>
      <Timer size={17} aria-hidden="true" />
      <strong role="timer" aria-label={paused ? 'Game time paused' : 'Game time remaining'}>
        {time}
      </strong>
      <button
        type="button"
        className="clock-key"
        onClick={toggle}
        disabled={left === 0}
        aria-label={paused ? 'Resume timer' : 'Stop timer'}
        title={paused ? 'Resume timer' : 'Stop timer'}
      >
        {paused ? <Play /> : <Square />}
        <span>{paused ? 'Resume' : 'Stop'}</span>
      </button>
      <button
        type="button"
        className="clock-key"
        onClick={restart}
        aria-label="Restart game"
        title="Save this result and restart with a fresh factory"
      >
        <RotateCcw />
        <span>Restart</span>
      </button>
    </div>
  )
}
