import {
  byId,
  capacity,
  consumers,
  duration,
  machines,
  mods,
  output,
  recipe,
  requests,
  rules,
} from './factory.ts'
import type { Config } from './factory.ts'

export type Inventory = Record<string, Record<string, number>>
export type Request = ReturnType<typeof requests>[number] & { available: number; grant: number }
export type EventKind =
  | 'start'
  | 'skip'
  | 'busy'
  | 'idle'
  | 'make'
  | 'sale'
  | 'purchase'
  | 'delivery'
  | 'waste'
  | 'fee'
export interface FactoryEvent {
  machine: string
  kind: EventKind
  product: string
  units: number
  cents: number | null
  requests?: Request[]
  reason?: 'materials' | 'cash'
}
export interface Job {
  machine: string
  product: string
  units: number
  due: number
}
export interface Snapshot {
  hour: number
  cash: number
  unpricedUnits: number
  inventory: Inventory
  jobs: Job[]
  events: FactoryEvent[]
}
export interface Run {
  id: string
  label: string
  ruleVersion: string
  config: Config
  snapshots: Snapshot[]
}
export function opening(): Snapshot {
  return {
    hour: 0,
    cash: rules.startingCash,
    unpricedUnits: 0,
    jobs: [],
    events: [],
    inventory: Object.fromEntries(machines.filter((m) => m.kind !== 'seller').map((m) => [m.id, {}])),
  }
}
export function stored(stock: Inventory, id: string) {
  return Object.values(stock[id] ?? {}).reduce((a, b) => a + b, 0)
}

// Practice rules until reference-hour captures are available. Requests use opening stock.
// Withdrawals are atomic. Completions and supplier deliveries become available next hour.
export function nextHour(prev: Snapshot, config: Config): Snapshot {
  const s: Snapshot = {
    hour: prev.hour + 1,
    cash: prev.cash,
    unpricedUnits: prev.unpricedUnits,
    inventory: structuredClone(prev.inventory),
    jobs: [...prev.jobs],
    events: [],
  }
  const record = (
    machine: string,
    kind: EventKind,
    product: string,
    units: number,
    cents: number | null = 0,
  ) => {
    const event: FactoryEvent = { machine, kind, product, units, cents }
    s.events.push(event)
    if (cents !== null) s.cash += cents
    return event
  }
  const deposit = (id: string, product: string, units: number) => {
    const space = Math.max(0, capacity(byId[id], config[id]) - stored(s.inventory, id))
    const kept = Math.min(space, units)
    s.inventory[id][product] = (s.inventory[id][product] ?? 0) + kept
    if (kept < units) record(id, 'waste', product, units - kept)
  }

  for (const m of consumers) {
    const setting = config[m.id]
    const { product } = setting
    const units = output(setting)
    if (prev.jobs.some((j) => j.machine === m.id)) {
      record(m.id, 'busy', product, units)
      continue
    }
    if (!units) {
      record(m.id, 'idle', product, 0)
      continue
    }
    const inputs = requests(m, config).map((r) => ({
      ...r,
      available: s.inventory[r.source]?.[r.product] ?? 0,
      grant: 0,
    }))
    if (inputs.some((i) => i.available < i.need)) {
      const e = record(m.id, 'skip', product, 0)
      e.requests = inputs
      e.reason = 'materials'
      continue
    }
    for (const i of inputs) {
      s.inventory[i.source][i.product] -= i.need
      i.grant = i.need
    }
    record(m.id, 'start', product, units).requests = inputs
    s.jobs.push({ machine: m.id, product, units, due: s.hour + duration(m, setting) - 1 })
  }
  for (const job of s.jobs.filter((j) => j.due === s.hour)) {
    const { machine: id, product, units } = job
    const m = byId[id]
    if (m.kind === 'seller') {
      record(id, 'sale', product, units, units * recipe(m, config).sale!)
    } else {
      record(id, 'make', product, units)
      deposit(id, product, units)
      const fee = mods[config[id].mod].fee
      if (fee === null) {
        s.unpricedUnits += units
        record(id, 'fee', product, units, null)
      } else if (fee) {
        record(id, 'fee', product, units, -fee * units)
      }
    }
  }
  s.jobs = s.jobs.filter((j) => j.due > s.hour)
  for (const m of machines.filter((m) => m.kind === 'supplier')) {
    const units = config[m.id].quantity
    if (!units) {
      record(m.id, 'idle', m.id, 0)
      continue
    }
    const cost = units * m.unitCost!
    if (cost > s.cash) {
      record(m.id, 'skip', m.id, units).reason = 'cash'
      continue
    }
    record(m.id, 'purchase', m.id, units, -cost)
    record(m.id, 'delivery', m.id, units)
    deposit(m.id, m.id, units)
  }
  return s
}
export function simulate(config: Config, label: string, id: string = crypto.randomUUID()): Run {
  const frozen = structuredClone(config)
  const snapshots = [opening()]
  for (let hour = 1; hour <= rules.hours; hour++) snapshots.push(nextHour(snapshots[hour - 1], frozen))
  return { id, label, config: frozen, ruleVersion: rules.version, snapshots }
}
