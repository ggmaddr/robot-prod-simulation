import { byId, duration } from './factory.ts'
import type { FactoryEvent, Run } from './simulation.ts'

export type Signal = 'event' | 'produced'
export interface Trace {
  machines: Map<string, Signal>
  paths: Map<string, Signal>
}

export function isProduction(event: FactoryEvent) {
  return event.kind === 'make' || event.kind === 'sale'
}

// Follow the inputs actually granted to this batch, including a Cell batch started last hour.
export function traceEvents(run: Run, hour: number, events: FactoryEvent[]): Trace {
  const trace: Trace = { machines: new Map(), paths: new Map() }
  function mark(target: Map<string, Signal>, id: string, signal: Signal) {
    if (target.get(id) !== 'produced') target.set(id, signal)
  }
  for (const event of events) {
    const { machine } = event
    const signal = isProduction(event) ? 'produced' : 'event'
    let inputs = event.requests
    if (signal === 'produced') {
      const started = hour - duration(byId[machine], run.config[machine]) + 1
      inputs = run.snapshots[started]?.events.find(
        (e) => e.machine === machine && e.kind === 'start',
      )?.requests
    }
    mark(trace.machines, machine, signal)
    for (const input of inputs ?? []) {
      mark(trace.paths, input.source + '-' + machine, signal)
      mark(trace.machines, input.source, signal)
    }
  }
  return trace
}
