import { useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, ListFilter, Play } from 'lucide-react'
import { byId, cash, products } from './factory.ts'
import type { Run } from './simulation.ts'
import { eventTitle } from './Inspector.tsx'
export function Playback({
  run,
  hour,
  setHour,
  select,
}: {
  run: Run | null
  hour: number
  setHour: (n: number) => void
  select: (s: string) => void
}) {
  const [filter, setFilter] = useState('skip')
  const snap = run?.snapshots[hour]
  const days = run?.snapshots ?? []
  const low = Math.min(...days.map((s) => s.cash)),
    high = Math.max(...days.map((s) => s.cash))
  const displayed = snap?.events.filter((e) => filter === 'all' || e.kind === filter) ?? []
  return (
    <section className="playback panel">
      <div className="panel-bar">
        <div className="bar-title">
          <Activity size={19} />
          <h2>Test playback</h2>
        </div>
        <span className="minor">{run ? run.label : '24-hour timeline'}</span>
      </div>
      {!run ? (
        <div className="playback-empty">
          <div className="empty-icon">
            <Play size={18} />
          </div>
          <div>
            <b>No test results yet</b>
            <p>Run the factory to inspect cash, stock, and skipped batches by hour.</p>
          </div>
        </div>
      ) : (
        <div className="replay-body">
          <div className="hour-line">
            <div>
              <span>Selected hour</span>
              <strong>
                {String(hour).padStart(2, '0')} <em>/ 24</em>
              </strong>
            </div>
            <div className="hour-controls">
              <button aria-label="Previous hour" disabled={!hour} onClick={() => setHour(hour - 1)}>
                <ChevronLeft />
              </button>
              <button aria-label="Next hour" disabled={hour === 24} onClick={() => setHour(hour + 1)}>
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
                onClick={() => setHour(s.hour)}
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
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="skip">Skipped batches</option>
                <option value="all">All events</option>
                <option value="sale">Sales</option>
                <option value="waste">Overflow</option>
                <option value="fee">Modification fees</option>
              </select>
            </label>
          </div>
          <div className="ledger">
            {displayed.length === 0 ? (
              <p>
                {hour === 0
                  ? 'Opening state. Production begins in hour 1.'
                  : 'No matching events this hour.'}
              </p>
            ) : (
              displayed.map((e, i) => (
                <button key={i} onClick={() => select(e.machine)}>
                  <span className={'event-dot ' + e.kind} />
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
        </div>
      )}
    </section>
  )
}
