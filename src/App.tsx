import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Banknote,
  BookOpen,
  Boxes,
  Check,
  CircleHelp,
  Clock3,
  Factory,
  GitBranch,
  History,
  Layers3,
  Package,
  Play,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cash, orderCost, originalDraft, rules } from './factory.ts'
import type { Setting } from './factory.ts'
import { simulate } from './simulation.ts'
import type { Run } from './simulation.ts'
import { loadWorkspace, replay, saveTest, saveWorkspace } from './storage.ts'
import { Board } from './Board.tsx'
import { Inspector } from './Inspector.tsx'
import { Playback } from './Playback.tsx'
import { PracticeTimer } from './PracticeTimer.tsx'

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
          Start with $25,000. Suppliers buy materials, Makers turn them into parts, and Sellers collect
          cash when a full batch finishes.
        </p>
        <h3>Try the Kitchen line</h3>
        <p>
          Select Kitchen Appliance Seller, switch to Solar Cookers, and run a test. Inspect its skipped
          batches to see the missing ingredients. Restore the test to edit it, or restore the
          photographed draft to start over.
        </p>
        <h3>Read the board</h3>
        <p>
          Hover or focus a machine to see its requests. Click or tap a machine to open its editor with the quantity selected. Type a number and press Enter to finish. Escape closes the editor. A dashed red line means
          the upstream product differs from the recipe. Shared stock goes to the consumer nearest a
          Seller, then to the topmost tied consumer. Incomplete batches take nothing.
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
            All Makers start unmodified. Double output provisionally doubles the selected batch, and half
            materials rounds each total ingredient request up to a whole item. Fees apply to all items
            made, including overflow. Double storage has an unknown price. Affected cash totals show the
            known balance and flag the missing fee.
          </p>
          <p>
            The practice clock is optional. Its starting duration is your choice because the original
            assessment duration is unknown.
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
  const [guide, setGuide] = useState(false),
    [expired, setExpired] = useState(false),
    [notice, setNotice] = useState('')
  useEffect(() => {
    try {
      saveWorkspace(workspace)
    } catch {
      setNotice('Browser storage is unavailable. This session is still playable.')
    }
  }, [workspace])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(id)
  }, [notice])
  const config = run?.config ?? workspace.draft,
    snap = run?.snapshots[hour]
  function change(s: Partial<Setting>) {
    if (run || expired || !selected) return
    setWorkspace((w) => ({ ...w, draft: { ...w.draft, [selected]: { ...w.draft[selected], ...s } } }))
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
    if (expired) return
    const next = simulate(workspace.draft, 'Test ' + (workspace.tests.length + 1))
    setWorkspace((w) => ({ ...w, tests: [saveTest(next), ...w.tests] }))
    openRun(next)
    setNotice(next.label + ' saved. Select an hour to inspect it.')
  }
  function openRun(next: Run) {
    setRun(next)
    setHour(24)
    setSelected(null)
    setView('board')
  }
  function restore(original: boolean) {
    const draft = original ? originalDraft() : structuredClone(run!.config)
    setWorkspace((w) => ({ ...w, draft }))
    setRun(null)
    setView('board')
    setSelected(null)
    setNotice(
      original ? 'Photographed draft restored.' : 'Test configuration restored as an editable draft.',
    )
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
            <button className={view === 'history' ? 'active' : ''} onClick={() => { setSelected(null); setView('history') }}>
              <History />
              Test history{workspace.tests.length > 0 && <small>{workspace.tests.length}</small>}
            </button>
          </nav>
          <div className="header-right">
            <PracticeTimer onExpiry={setExpired} />
            <button
              className="help-button"
              title="Factory guide"
              aria-label="Factory guide"
              onClick={() => setGuide(true)}
            >
              <CircleHelp size={19} />
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="hero">
          <div>
            <div className="title-line">
              <h1>{view === 'history' ? 'Test history' : 'Factory workspace'}</h1>
              {view === 'board' && (
                <span className={'status-tag ' + (run ? 'replaying' : '')}>
                  <i />
                  {run ? run.label + ' replay' : 'Editable draft'}
                </span>
              )}
            </div>
            <p>
              {view === 'history'
                ? 'Reopen a test to inspect its hours or restore its settings.'
                : run
                  ? 'Inspect production, inventory, and sales at any hour.'
                  : 'Configure your production line to earn as much cash as possible in 24 hours.'}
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
                  <button className="primary" onClick={() => restore(false)}>
                    <RotateCcw />
                    Restore test
                  </button>
                </>
              ) : (
                <button className="primary test" onClick={play} disabled={expired}>
                  <Play size={16} fill="currentColor" />
                  Test factory
                </button>
              )}
            </div>
          )}
        </div>
        {expired && (
          <div className="banner">
            Practice time has ended. Open the practice timer to continue untimed.
          </div>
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
              <Metric icon={Boxes} tone="lilac" label="Factory network" value="19" unit="machines" />
            </div>
            {unpriced && (
              <div className="banner">
                Known cash excludes an unpriced storage modification on {snap!.unpricedUnits} produced
                items.
              </div>
            )}
            <div className="work-grid">
              <Board config={config} selected={selected} onSelect={select} snapshot={snap} />
              <Playback run={run} hour={hour} setHour={setHour} select={select} />
              {selected && <Inspector key={selected} id={selected} config={config} edit={change} snap={snap} locked={expired}
                onClose={() => setSelected(null)} />}
            </div>
            <footer>
              <span>
                <Layers3 size={14} />
                19 machines <i />
                22 connections
              </span>
              <button onClick={() => restore(true)}>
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
                <p>Final cash {cash(2672000)}. The original settings and hourly records are unknown.</p>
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
