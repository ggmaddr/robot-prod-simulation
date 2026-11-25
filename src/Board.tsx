import { useEffect, useRef, useState } from 'react'
import { Clock3, Focus, Layers3, Minus, Plus } from 'lucide-react'
import {
  baseCost,
  byId,
  capacity,
  cash,
  duration,
  edges,
  machines,
  output,
  products,
  recipe,
  requests,
} from './factory.ts'
import { ProductArt } from './ProductArt.tsx'
import type { Config } from './factory.ts'
import { stored } from './simulation.ts'
import type { Snapshot } from './simulation.ts'

const W = 1050,
  H = 528,
  cardW = 132,
  cardH = 64
// The five columns and each consumer's vertical order follow the last photographed board.
const columns = [88, 291, 495, 698, 947]
const positions: Record<string, [number, number]> = {
  silica: [0, 85],
  water: [0, 180],
  chemical: [0, 275],
  rod: [0, 370],
  wood: [0, 465],
  glass: [1, 85],
  catalyst: [1, 180],
  polymer: [1, 275],
  sheet: [1, 370],
  crate: [1, 465],
  plate: [2, 85],
  trough: [2, 308],
  shape: [2, 408],
  cell: [3, 137],
  tool: [3, 408],
  lighting: [4, 88],
  kitchen: [4, 228],
  garden: [4, 353],
  compost: [4, 465],
}
const point = (id: string) => ({ x: columns[positions[id][0]], y: positions[id][1] })
const stageNames = ['Supply', 'Processing', 'Assembly', 'Finishing', 'Sales']

// Long connections use a free horizontal track between rows so they never run behind cards.
function edgePoints(from: string, to: string) {
  const a = point(from),
    b = point(to)
  const incoming = edges.filter((e) => e.to === to)
  const outgoing = edges.filter((e) => e.from === from)
  const iy = (incoming.findIndex((e) => e.from === from) - (incoming.length - 1) / 2) * 10
  const oy = (outgoing.findIndex((e) => e.to === to) - (outgoing.length - 1) / 2) * 9
  const x1 = a.x + cardW / 2,
    x2 = b.x - cardW / 2,
    y1 = a.y + oy,
    y2 = b.y + iy
  let track = (x1 + x2) / 2
  if (positions[to][0] - positions[from][0] > 1) {
    const lanes: Record<string, number> = {
      'silica-catalyst': 130,
      'chemical-trough': 321,
      'polymer-kitchen': 245,
      'catalyst-cell': 184,
      'trough-garden': 319,
      'crate-compost': 466,
    }
    const y = lanes[from + '-' + to] ?? y1
    return {
      points: [
        [x1, y1],
        [x1 + 24, y1],
        [x1 + 24, y],
        [x2 - 32, y],
        [x2 - 32, y2],
        [x2, y2],
      ],
      x1,
      x2,
      y1,
      y2,
    }
  }
  track += iy * 0.8 - oy
  return {
    points: [
      [x1, y1],
      [track, y1],
      [track, y2],
      [x2, y2],
    ],
    x1,
    x2,
    y1,
    y2,
  }
}
function route(points: number[][]) {
  let d = 'M ' + points[0].join(' ')
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
    const inLen = Math.hypot(b[0] - a[0], b[1] - a[1]),
      outLen = Math.hypot(c[0] - b[0], c[1] - b[1])
    if (!inLen || !outLen) {
      d += ' L ' + b.join(' ')
      continue
    }
    const radius = Math.min(9, inLen / 2, outLen / 2)
    const near = (p: number[], len: number) => b.map((v, k) => v + ((p[k] - v) * radius) / len).join(' ')
    d += ' L ' + near(a, inLen) + ' Q ' + b.join(' ') + ' ' + near(c, outLen)
  }
  return d + ' L ' + points.at(-1)!.join(' ')
}
interface BoardProps {
  config: Config
  selected: string | null
  onSelect: (id: string) => void
  snapshot?: Snapshot
}
export function Board({ config, selected, onSelect, snapshot }: BoardProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(W),
    [zoom, setZoom] = useState<number | null>(null),
    [fit, setFit] = useState(false)
  const [hover, setHover] = useState<string | null>(null),
    [focus, setFocus] = useState<string | null>(null)
  const active = selected ?? hover ?? focus
  const fittedScale = Math.min(1.35, width / W)
  const scale = zoom ?? (fit ? fittedScale : Math.max(0.77, fittedScale))
  useEffect(() => {
    const el = viewport.current!
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const lines = edges.map((e) => {
    const to = byId[e.to],
      req = requests(to, config).find((r) => r.source === e.from)!
    const mismatch = config[e.from].product !== req.product
    const shape = edgePoints(e.from, e.to)
    const event = snapshot?.events.find((ev) => ev.machine === e.to && ev.requests)
    const request = event?.requests?.find((r) => r.source === e.from)
    return { ...e, req, mismatch, shape, request, lit: active === e.from || active === e.to }
  })
  const shown = lines.filter((e) => e.lit)
  const labels = shown.map((e) => {
    const incoming = active === e.to
    const group = shown.filter((other) => (incoming ? other.to === active : other.from === active))
    const rank = group.indexOf(e)
    const p = point(active!)
    const x = incoming ? Math.max(3, p.x - cardW / 2 - 154) : Math.min(W - 155, p.x + cardW / 2 + 13)
    const y =
      Math.max(32, Math.min(H - group.length * 52 - 5, p.y - (group.length * 52) / 2)) + rank * 52
    const heading = snapshot && !e.request ? 'Planned' : incoming ? 'Needs' : 'Wants'
    const unit =
      (
        {
          kettle: 'kettle',
          cooker: 'cooker',
          lamp: 'lamp',
          flashlight: 'flashlight',
          bin: 'bin',
          kit: 'kit',
        } as Record<string, string>
      )[config[e.to].product] ?? 'item'
    const detail = e.request
      ? e.request.available + ' available · ' + e.request.grant + ' granted'
      : snapshot
        ? 'No request at hour ' + snapshot.hour
        : e.mismatch
          ? <>Only makes <ProductArt product={config[e.from].product} size={18} label={products[config[e.from].product]} /> · {cash(baseCost(e.from, e.req.product) * e.req.perItem, true)}</>
          : incoming
            ? e.req.perItem +
              ' per ' +
              unit +
              ' · ' +
              cash(baseCost(e.from, e.req.product) * e.req.perItem, true)
            : <>To make {output(config[e.to])} <ProductArt product={config[e.to].product} size={18} label={products[config[e.to].product]} /></>
    return { e, x, y, heading, detail }
  })
  return (
    <section className="board-panel panel" aria-label="Production board">
      <div className="panel-bar">
        <div className="bar-title">
          <Layers3 size={18} />
          <h2>Production board</h2>
        </div>
        <div className="legend">
          {['Supplier', 'Maker', 'Seller'].map((s) => (
            <span key={s}>
              <i className={s.toLowerCase()} />
              {s}
            </span>
          ))}
        </div>
      </div>
      <div
        className="board-viewport"
        ref={viewport}
        tabIndex={0}
        aria-label="Scrollable factory map"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setHover(null)
            setFocus(null)
          }
        }}
      >
        <div className="board-frame" style={{ width: W * scale, height: H * scale }}>
          <div
            className="map"
            style={{ width: W, height: H, transform: 'scale(' + scale + ')' }}
          >
            {stageNames.map((s, i) => (
              <span className="stage" key={s} style={{ left: columns[i] }}>
                {s}
              </span>
            ))}
            <svg className="pipes" width={W} height={H} aria-hidden="true">
              {[...lines]
                .sort((a, b) => Number(a.lit) - Number(b.lit))
                .map((e) => (
                  <g
                    key={e.from + e.to}
                    className={'pipe ' + (e.mismatch ? 'incompatible ' : '') + (e.lit ? 'hot' : '')}
                    data-from={e.from}
                    data-to={e.to}
                  >
                    <path d={route(e.shape.points)} />
                    <circle cx={e.shape.x1} cy={e.shape.y1} r="3.2" />
                    <circle cx={e.shape.x2} cy={e.shape.y2} r="3.2" />
                  </g>
                ))}
            </svg>
            {machines.map((m) => {
              const p = point(m.id),
                setting = config[m.id],
                stock = snapshot ? stored(snapshot.inventory, m.id) : 0
              const max = capacity(m, setting),
                hours = duration(m, setting)
              return (
                <button
                  key={m.id}
                  type="button"
                  className={'node ' + m.kind + (selected === m.id ? ' selected' : '')}
                  style={{ left: p.x - cardW / 2, top: p.y - cardH / 2, width: cardW, height: cardH }}
                  id={'machine-' + m.id}
                  data-node={m.id}
                  aria-haspopup="dialog"
                  aria-expanded={selected === m.id}
                  aria-controls={selected === m.id ? 'machine-editor' : undefined}
                  title={m.name}
                  aria-label={m.name + ', ' + products[setting.product] + ', ' + output(setting)}
                  onMouseEnter={() => setHover(m.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setFocus(m.id)}
                  onBlur={() => setFocus(null)}
                  onClick={() => onSelect(m.id)}
                >
                  <span className="node-body">
                    <ProductArt product={setting.product} size={37} />
                    <span className="node-title">{products[setting.product]}</span>
                  </span>
                  <span className="node-meta">
                    <b>×{output(setting)}</b>
                    <span>
                      {m.kind === 'supplier' ? (
                        cash(m.unitCost!)
                      ) : (
                        <>
                          <Clock3 size={10} />
                          {hours}h
                        </>
                      )}
                    </span>
                  </span>
                  {m.kind !== 'seller' && (
                    <span className="stock-meter" title={stock + ' / ' + max + ' stored'}>
                      <i style={{ width: Math.min(100, (stock / max) * 100) + '%' }} />
                    </span>
                  )}
                </button>
              )
            })}
            <div className="edge-labels" aria-live="polite">
              {labels.map(({ e, x, y, heading, detail }) => (
                <div
                  key={e.from + e.to}
                  className={'edge-label' + (e.mismatch ? ' mismatch' : '')}
                  data-route={e.from + '-' + e.to}
                  style={{ left: x, top: y }}
                >
                  <strong>{heading} {e.req.need} <ProductArt product={e.req.product} size={24} label={products[e.req.product]} /></strong>
                  <small>{detail}</small>
                </div>
              ))}
            </div>
            {active && byId[active].kind === 'seller' && (
              <span className="sale-label" style={{ left: point(active).x, top: point(active).y + 38 }}>
                {output(config[active])} × {cash(recipe(byId[active], config).sale!)} ={' '}
                {cash(output(config[active]) * recipe(byId[active], config).sale!)}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="board-footer">
        <span className="map-hint">
          <span className="flow-line" />
          Select a machine to edit its quantity.
        </span>
        <div className="zoom">
          <button
            aria-label="Zoom out"
            disabled={scale <= Math.min(0.5, fittedScale)}
            onClick={() => setZoom(Math.max(Math.min(0.5, fittedScale), scale - 0.25))}
          >
            <Minus />
          </button>
          <span>{Math.round(scale * 100)}%</span>
          <button
            aria-label="Zoom in"
            disabled={scale >= 2}
            onClick={() => setZoom(Math.min(2, scale + 0.25))}
          >
            <Plus />
          </button>
          <button
            aria-label="Fit board"
            title="Fit board"
            onClick={() => {
              setFit(true)
              setZoom(null)
              viewport.current?.scrollTo(0, 0)
            }}
          >
            <Focus />
          </button>
        </div>
      </div>
    </section>
  )
}
