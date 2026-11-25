import { useEffect, useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, ListFilter, Pause, Play } from 'lucide-react'
import { byId, cash, products } from './factory.ts'
import type { EventKind, FactoryEvent, Run } from './simulation.ts'
import { eventTitle } from './Inspector.tsx'
import { isProduction } from './replayTrace.ts'
import type { SavedTest } from './storage.ts'

interface PlaybackProps {
  run: Run | null
  tests: SavedTest[]
  hour: number
  setHour: (n: number) => void
  openTest: (id: string) => void
  events: FactoryEvent[]
  filter: EventKind | 'all'
  setFilter: (filter: EventKind | 'all') => void
  highlightedEvent: FactoryEvent | null
  selectedEvent: FactoryEvent | null
  pinEvent: (event: FactoryEvent) => void
  previewEvent: (event: FactoryEvent | null) => void
}

export function Playback({
  run,
  tests,
  hour,
  setHour,
  openTest,
  events,
  filter,
  setFilter,
  selectedEvent,
  highlightedEvent,
  pinEvent,
  previewEvent,
}: PlaybackProps) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setHour(hour + 1)
      if (hour + 1 === 24) setPlaying(false)
    }, 1400)
    return () => window.clearTimeout(timer)
  }, [playing, hour, setHour])
  function seek(n: number) {
    setPlaying(false)
    setHour(n)
  }
  const days = run?.snapshots ?? []
  const low = Math.min(...days.map((s) => s.cash)),
    high = Math.max(...days.map((s) => s.cash))
  return (
    <section className="playback panel" aria-label="Test playback">
      <div className="panel-bar">
        <div className="bar-title">
          <Activity />
          <h2>Test playback</h2>
        </div>
      </div>
      <div className="replay-body">
        <label className="test-picker">
          Saved test
          <select
            aria-label="Review saved test"
            value={run?.id ?? ''}
            onChange={(e) => openTest(e.target.value)}
          >
            {!run && <option value="">Choose a test</option>}
            {tests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
                {t.finalCash !== undefined && ' · ' + cash(t.finalCash)}
              </option>
            ))}
          </select>
        </label>
        {run && (
          <>
            <div className="hour-line">
              <div>
                <span>Hour</span>
                <strong>
                  {String(hour).padStart(2, '0')} <em>/ 24</em>
                </strong>
              </div>
              <div className="hour-controls">
                <button aria-label="Previous hour" disabled={!hour} onClick={() => seek(hour - 1)}>
                  <ChevronLeft />
                </button>
                <button
                  aria-label={playing ? 'Pause playback' : 'Play hours'}
                  title={playing ? 'Pause playback' : 'Play hours'}
                  onClick={() => {
                    if (!playing && hour === 24) setHour(0)
                    setPlaying(!playing)
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button aria-label="Next hour" disabled={hour === 24} onClick={() => seek(hour + 1)}>
                  <ChevronRight />
                </button>
              </div>
            </div>
            <div className="timeline" aria-label="Hourly cash chart">
              {days.map((s) => (
                <button
                  key={s.hour}
                  aria-label={'Inspect hour ' + s.hour}
                  aria-pressed={s.hour === hour}
                  title={'Hour ' + s.hour + ' · ' + cash(s.cash)}
                  onClick={() => seek(s.hour)}
                >
                  <i style={{ height: 10 + (33 * (s.cash - low)) / Math.max(1, high - low) + 'px' }} />
                </button>
              ))}
            </div>
            <div className="axis">
              <span>Hour 0</span>
              <span>6</span>
              <span>12</span>
              <span>18</span>
              <span>24</span>
            </div>
            <div className="ledger-heading">
              <h4>Hour {hour} events</h4>
              <label>
                <ListFilter size={15} />
                <select
                  aria-label="Filter events"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as PlaybackProps['filter'])}
                >
                  <option value="all">All events</option>
                  <option value="skip">Skipped batches</option>
                  <option value="make">Production</option>
                  <option value="start">Batch starts</option>
                  <option value="sale">Sales</option>
                  <option value="waste">Overflow</option>
                  <option value="fee">Fees</option>
                </select>
              </label>
            </div>
            <div className="ledger">
              {events.length === 0 ? (
                <p>
                  {hour === 0
                    ? 'Opening state. Production begins in hour 1.'
                    : 'No matching events this hour.'}
                </p>
              ) : (
                events.map((e, i) => (
                  <button
                    key={i}
                    aria-pressed={e === selectedEvent}
                    data-highlighted={e === highlightedEvent || undefined}
                    onMouseEnter={() => previewEvent(e)}
                    onMouseLeave={() => previewEvent(null)}
                    onFocus={() => previewEvent(e)}
                    onBlur={() => previewEvent(null)}
                    onClick={() => {
                      setPlaying(false)
                      pinEvent(e)
                    }}
                  >
                    <span className={'event-dot' + (isProduction(e) ? ' produced' : '')} />
                    <span>
                      <b>{byId[e.machine].name}</b>
                      <small>
                        {eventTitle(e)}
                        {e.reason === 'cash' ? ' · insufficient cash' : ''}
                        {e.requests
                          ?.filter((r) => r.need > r.available)
                          .map((r) => ' · short ' + (r.need - r.available) + ' ' + products[r.product])
                          .join('')}
                      </small>
                    </span>
                    <strong>
                      {e.cents === null
                        ? 'Unpriced'
                        : e.cents
                          ? cash(e.cents)
                          : e.units
                            ? e.units + ' units'
                            : ''}
                    </strong>
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
