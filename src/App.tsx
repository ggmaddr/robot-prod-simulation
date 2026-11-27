import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  Banknote,
  BookOpen,
  Check,
  CircleHelp,
  Clock3,
  Factory,
  GitBranch,
  History,
  Layers3,
  Package,
  Palette,
  Play,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cash, orderCost, originalDraft, rules } from './factory.ts'
import type { Setting } from './factory.ts'
import { simulate } from './simulation.ts'
import type { EventKind, FactoryEvent, Run } from './simulation.ts'
import { traceEvents } from './replayTrace.ts'
import type { Workspace } from './storage.ts'
import {
  canEdit,
  finalTestId,
  finishGame,
  loadWorkspace,
  nextGame,
  replay,
  restartGame,
  saveTest,
  saveWorkspace,
  toggleClock,
  workspaceKey,
} from './storage.ts'
import { Board } from './Board.tsx'
import { Inspector } from './Inspector.tsx'
import { Playback } from './Playback.tsx'
import { GameTimer } from './GameTimer.tsx'

type Theme = 'default' | 'red' | 'yellow'

function Metric({
  icon: Icon,
  label,
  value,
  unit,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: string
  unit?: string
  tone: string
}) {
  return (
    <div className={'metric ' + tone}>
      <div className="metric-icon">
        <Icon size={21} />
      </div>
      <div>
        <span>{label}</span>
        <strong>
          {value}
          {unit && <small>{unit}</small>}
        </strong>
      </div>
    </div>
  )
}
function Guide({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dlg = ref.current!
    dlg.showModal()
    return () => dlg.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="guide"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="guide-inner">
        <div className="guide-header">
          <BookOpen />
          <h2>Factory guide</h2>
          <button aria-label="Close guide" onClick={close}>
            <X />
          </button>
        </div>
        <h3>Finish hour 24 with the most cash</h3>
        <p>
          Each game gives you 23 real minutes to edit the factory and run as many 24-hour tests as you
          like. At zero, your current draft runs one final test and its result is saved. Start the next
          game when you are ready. Stop pauses the clock and editing. Restart saves the current result
          and starts a fresh game.
        </p>
        <h3>Try the Kitchen line</h3>
        <p>
          Select Kitchen Appliance Seller, switch to Solar Cookers, and run a test. Inspect its skipped
          batches to see the missing ingredients. Restore the test to edit it, or restore the
          photographed draft to start over.
        </p>
        <h3>Read the board</h3>
        <p>
          Select a machine to see its ingredient requests and open its editor with the quantity
          selected. Type a number and press Enter to finish. Escape closes the editor. A dashed red
          line means the upstream product differs from the recipe. Shared stock goes to the consumer
          nearest a Seller, then to the topmost tied consumer. Incomplete batches take nothing.
        </p>
        <h3>Trace a test</h3>
        <p>
          In playback, yellow marks the machines and paths in the displayed events. Mint marks the
          inputs used for a completed product or sale. Select an event to isolate its trace. Switch
          saved tests to compare the same factory hour.
        </p>
        <details>
          <summary>Practice rules and reference limits</summary>
          <p>
            Draft 1 comes from IMG_5757. Its order costs $945. The photographed Initial Test ended at
            $26,720. Its configuration and hourly records are unknown.
          </p>
          <p>
            This version starts with empty stores. Batches request opening stock. Completions and
            supplier orders arrive at hour-end and become usable the following hour. Suppliers order
            every hour, skip unaffordable orders, and each allow 0–1,000 ordered and stored. Makers and
            Sellers allow 0–50. The minimums, supplier limits, delivery schedule and within-hour timing
            are provisional.
          </p>
          <p>
            All Makers start unmodified. Double output provisionally doubles the selected batch, and
            half materials rounds each total ingredient request up to a whole item. Fees apply to all
            items made, including overflow. Double storage has an unknown price. Affected cash totals
            show the known balance and flag the missing fee.
          </p>
        </details>
        <button className="primary" onClick={close}>
          Back to factory
        </button>
      </div>
    </dialog>
  )
}

export default function App() {
  const [workspace, setWorkspace] = useState(loadWorkspace),
    [run, setRun] = useState<Run | null>(null)
  const [view, setView] = useState<'board' | 'history'>('board'),
    [hour, setHour] = useState(24)
  const [selected, setSelected] = useState<string | null>(null)
  const closeEditor = useCallback(() => setSelected(null), [])
  const [guide, setGuide] = useState(false),
    [notice, setNotice] = useState('')
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('factory-floor-theme')
      return saved === 'red' || saved === 'yellow' ? saved : 'default'
    } catch {
      return 'default'
    }
  })
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const themePickerRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<EventKind | 'all'>('all')
  const [pinnedEvent, setPinnedEvent] = useState<FactoryEvent | null>(null)
  const [previewEvent, setPreviewEvent] = useState<FactoryEvent | null>(null)
  const latest = useRef(workspace)
  const localOnly = useRef(false)
  useEffect(() => {
    try {
      saveWorkspace(latest.current)
    } catch {
      localOnly.current = true
      setNotice('Browser storage is unavailable. This session is still playable.')
    }
    function sync(event: StorageEvent) {
      if (event.key !== workspaceKey || !event.newValue || localOnly.current) return
      latest.current = loadWorkspace()
      setWorkspace(latest.current)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const updateWorkspace = useCallback((update: (current: Workspace) => Workspace) => {
    let current = latest.current
    try {
      if (!localOnly.current && localStorage.getItem(workspaceKey)) current = loadWorkspace()
    } catch {
      /* Keep the in-memory game playable. */
    }
    const next = update(current)
    if (next !== current) {
      try {
        saveWorkspace(next)
        localOnly.current = false
      } catch {
        localOnly.current = true
        setNotice('Browser storage is unavailable. This session is still playable.')
      }
    }
    latest.current = next
    setWorkspace(next)
  }, [])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    if (!themeMenuOpen) return
    function closeOnOutside(event: PointerEvent) {
      if (event.target instanceof Node && !themePickerRef.current?.contains(event.target)) {
        setThemeMenuOpen(false)
      }
    }
    window.addEventListener('pointerdown', closeOnOutside)
    return () => window.removeEventListener('pointerdown', closeOnOutside)
  }, [themeMenuOpen])
  const config = run?.config ?? workspace.draft,
    snap = run?.snapshots[hour]
  const { round } = workspace
  const finalTest = workspace.tests.find((t) => t.id === finalTestId(round))
  const paused = round.pausedMs !== undefined
  const expired = !!finalTest || (!paused && Date.now() >= round.endsAt)
  const locked = expired || paused
  const events = snap?.events.filter((e) => filter === 'all' || e.kind === filter) ?? []
  const focusedEvent = previewEvent ?? pinnedEvent
  const shownEvent = focusedEvent && events.includes(focusedEvent) ? focusedEvent : null
  const trace = run ? traceEvents(run, hour, shownEvent ? [shownEvent] : events) : undefined
  const expire = useCallback(
    (deadline: number) => {
      updateWorkspace((w) => finishGame(w, deadline, Date.now()))
    },
    [updateWorkspace],
  )
  function resetView() {
    setRun(null)
    setView('board')
    setHour(24)
    setSelected(null)
    setPreviewEvent(null)
    setPinnedEvent(null)
    setNotice('')
  }
  function startGame(restart: boolean) {
    const now = Date.now()
    updateWorkspace((w) =>
      w.round.number !== round.number
        ? w
        : restart
          ? restartGame(w, now)
          : nextGame(w, round.endsAt, now),
    )
    resetView()
    if (restart) setNotice('Game ' + round.number + ' saved. A fresh game has started.')
  }
  function toggleTimer() {
    updateWorkspace((w) =>
      w.round.number === round.number &&
      w.round.endsAt === round.endsAt &&
      w.round.pausedMs === round.pausedMs
        ? toggleClock(w, Date.now())
        : w,
    )
    setSelected(null)
  }
  function selectTheme(next: Theme) {
    setTheme(next)
    setThemeMenuOpen(false)
    try {
      localStorage.setItem('factory-floor-theme', next)
    } catch {
      setNotice('Theme changed, but your preference could not be saved.')
    }
  }
  function change(s: Partial<Setting>) {
    if (run || !selected) return
    updateWorkspace((w) =>
      w.round.number === round.number && canEdit(w)
        ? { ...w, draft: { ...w.draft, [selected]: { ...w.draft[selected], ...s } } }
        : w,
    )
  }
  function select(id: string) {
    const anchor = document.getElementById('machine-' + id)
    anchor?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (selected === id) {
      const field = document.querySelector<HTMLInputElement>('#qty:not(:disabled)')
      field?.focus({ preventScroll: true })
      field?.select()
    }
    setSelected(id)
  }
  function play() {
    updateWorkspace((w) => {
      if (w.round.number !== round.number || !canEdit(w)) return w
      const next = simulate(w.draft, 'Test ' + (w.tests.length + 1))
      openRun(next)
      return { ...w, tests: [saveTest(next), ...w.tests] }
    })
  }
  const selectHour = useCallback((value: number) => {
    setHour(value)
    setPinnedEvent(null)
    setPreviewEvent(null)
  }, [])
  function openRun(next: Run, targetHour = 24) {
    setRun(next)
    selectHour(targetHour)
    setSelected(null)
    setView('board')
  }
  function restore(original: boolean) {
    if (locked || !canEdit(workspace)) return
    const draft = original ? originalDraft() : structuredClone(run!.config)
    updateWorkspace((w) => (w.round.number === round.number && canEdit(w) ? { ...w, draft } : w))
    resetView()
    setNotice(original ? 'Photographed draft restored.' : 'Test restored as an editable draft.')
  }
  const unpriced = !!snap?.unpricedUnits
  return (
    <>
      <header className="topbar">
        <div className="top-inner">
          <div className="brand">
            <span>
              <Factory size={23} strokeWidth={2.5} />
            </span>
            Factory Floor
          </div>
          <nav aria-label="Workspace views">
            <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>
              <GitBranch />
              Workspace
            </button>
            <button
              className={view === 'history' ? 'active' : ''}
              onClick={() => {
                setSelected(null)
                setView('history')
              }}
            >
              <History />
              Test history{workspace.tests.length > 0 && <small>{workspace.tests.length}</small>}
            </button>
          </nav>
          <div className="header-right">
            <GameTimer
              key={round.endsAt}
              round={round}
              onExpire={expire}
              toggle={toggleTimer}
              restart={() => startGame(true)}
            />
            <button
              className="help-button"
              title="Factory guide"
              aria-label="Factory guide"
              onClick={() => setGuide(true)}
            >
              <CircleHelp size={19} />
            </button>
            <div className="theme-picker" ref={themePickerRef}>
              <button
                className="help-button theme-button"
                title="Choose color theme"
                aria-label="Choose color theme"
                aria-expanded={themeMenuOpen}
                aria-controls="theme-options"
                onClick={() => setThemeMenuOpen((open) => !open)}
              >
                <Palette size={19} />
              </button>
              <div
                className="theme-options"
                id="theme-options"
                role="group"
                aria-label="Choose a color theme"
                hidden={!themeMenuOpen}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setThemeMenuOpen(false)
                    themePickerRef.current
                      ?.querySelector<HTMLButtonElement>('.theme-button')
                      ?.focus()
                  }
                }}
              >
                <button aria-pressed={theme === 'default'} onClick={() => selectTheme('default')}>
                  <i className="theme-swatch original" />
                  Original
                </button>
                <button aria-pressed={theme === 'red'} onClick={() => selectTheme('red')}>
                  <i className="theme-swatch red" />
                  Red
                </button>
                <button aria-pressed={theme === 'yellow'} onClick={() => selectTheme('yellow')}>
                  <i className="theme-swatch yellow" />
                  Yellow
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>
      <main>
        <div className="hero">
          <div>
            <div className="title-line">
              <h1>{view === 'history' ? 'Test history' : 'Production floor'}</h1>
              {view === 'board' && (
                <span className={'status-tag ' + (run ? 'replaying' : '')}>
                  <i />
                  {run
                    ? run.label + ' replay'
                    : expired
                      ? 'Game finished'
                      : paused
                        ? 'Timer stopped'
                        : 'Editable draft'}
                </span>
              )}
            </div>
            <p>
              {view === 'history'
                ? 'Reopen a test to inspect its hours or restore its settings.'
                : run
                  ? 'Inspect production, inventory, and sales at any hour.'
                  : 'Finish hour 24 with the most cash.'}
            </p>
          </div>
          {view === 'board' && (
            <div className="hero-actions">
              {run ? (
                <>
                  <button
                    className="secondary"
                    onClick={() => {
                      setRun(null)
                      setSelected(null)
                    }}
                  >
                    Return to draft
                  </button>
                  <button className="primary" onClick={() => restore(false)} disabled={locked}>
                    <RotateCcw />
                    Restore test
                  </button>
                </>
              ) : (
                <button className="primary test" onClick={play} disabled={locked}>
                  <Play size={16} fill="currentColor" />
                  Test factory
                </button>
              )}
            </div>
          )}
        </div>
        {expired && (
          <section className="round-result" aria-label="Game result">
            <div role="status">
              <h2>Game {round.number} complete</h2>
              {finalTest && (
                <p>
                  {finalTest.unpricedUnits ? 'Provisional final cash' : 'Final cash'}{' '}
                  <strong>{cash(finalTest.finalCash!)}</strong>
                </p>
              )}
            </div>
            <div className="hero-actions">
              {finalTest && (
                <button className="secondary" onClick={() => openRun(replay(finalTest))}>
                  Review final test
                </button>
              )}
              <button className="primary" onClick={() => startGame(false)}>
                <Play />
                Start next game
              </button>
            </div>
          </section>
        )}
        {view === 'board' ? (
          <>
            <div className="metrics">
              <Metric
                icon={Wallet}
                tone="mint"
                label={run ? (unpriced ? 'Known cash' : 'Closing cash') : 'Starting cash'}
                value={cash(snap?.cash ?? rules.startingCash)}
                unit={unpriced ? 'provisional' : undefined}
              />
              <Metric
                icon={Package}
                tone="amber"
                label="Material order"
                value={cash(orderCost(config))}
              />
              <Metric
                icon={Clock3}
                tone="blue"
                label={run ? 'Selected hour' : 'Test duration'}
                value={String(run ? hour : 24)}
                unit={run ? '/ 24' : 'hours'}
              />
            </div>
            {unpriced && (
              <div className="banner">
                Known cash excludes an unpriced storage modification on {snap!.unpricedUnits} produced
                items.
              </div>
            )}
            <div className={'work-grid' + (run ? ' reviewing' : '')}>
              <Board
                config={config}
                selected={selected}
                onSelect={select}
                snapshot={snap}
                trace={trace}
              />
              {(run || workspace.tests.length > 0) && (
                <Playback
                  key={run?.id ?? 'draft'}
                  run={run}
                  tests={workspace.tests}
                  hour={hour}
                  setHour={selectHour}
                  openTest={(id) => {
                    const test = workspace.tests.find((t) => t.id === id)
                    if (test) openRun(replay(test), hour)
                  }}
                  events={events}
                  filter={filter}
                  setFilter={(value) => {
                    setFilter(value)
                    setPinnedEvent(null)
                    setPreviewEvent(null)
                  }}
                  selectedEvent={pinnedEvent}
                  highlightedEvent={shownEvent}
                  previewEvent={setPreviewEvent}
                  pinEvent={(event) => {
                    setSelected(null)
                    setPreviewEvent(null)
                    setPinnedEvent(event === pinnedEvent ? null : event)
                    if (event !== pinnedEvent && window.matchMedia('(max-width: 1049px)').matches) {
                      document.querySelector('.board-panel')?.scrollIntoView({ block: 'nearest' })
                    }
                  }}
                />
              )}
              {selected && (
                <Inspector
                  key={selected}
                  id={selected}
                  config={config}
                  edit={change}
                  snap={snap}
                  locked={locked}
                  onClose={closeEditor}
                />
              )}
            </div>
            <footer>
              <span>
                <Layers3 size={14} />
                19 machines <i />
                22 connections
              </span>
              <button onClick={() => restore(true)} disabled={locked}>
                <RotateCcw size={14} />
                Restore photographed draft
              </button>
            </footer>
          </>
        ) : (
          <section className="history panel">
            <div className="panel-bar">
              <div className="bar-title">
                <History />
                <h2>Saved factory tests</h2>
              </div>
            </div>
            {workspace.tests.length === 0 && (
              <div className="history-empty">
                <Activity />
                <h3>No saved tests yet</h3>
                <p>Run the factory from the workspace to save your first result.</p>
                <button className="secondary" onClick={() => setView('board')}>
                  Open workspace
                </button>
              </div>
            )}
            {workspace.tests.map((t) => (
              <button className="history-row" key={t.id} onClick={() => openRun(replay(t))}>
                <span className="history-icon">
                  <Activity />
                </span>
                <span>
                  <strong>{t.label}</strong>
                  <small>24 hours · {cash(orderCost(t.config))} material order</small>
                </span>
                <b>
                  {cash(t.finalCash ?? replay(t).snapshots[24].cash)}
                  <small>{t.unpricedUnits ? 'Known final cash · provisional' : 'Final cash'}</small>
                </b>
              </button>
            ))}
            <div className="reference">
              <Banknote />
              <div>
                <b>
                  Initial Test <small>Photographed reference</small>
                </b>
                <p>
                  Final cash {cash(2672000)}. The original settings and hourly records are unknown.
                </p>
              </div>
            </div>
          </section>
        )}
      </main>
      {guide && <Guide close={() => setGuide(false)} />}
      {notice && (
        <div className="toast" role="status">
          <Check size={16} />
          {notice}
        </div>
      )}
    </>
  )
}
