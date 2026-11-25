import test from 'node:test'
import assert from 'node:assert/strict'
import { originalDraft } from '../src/factory.ts'
import { simulate } from '../src/simulation.ts'
import { traceEvents } from '../src/replayTrace.ts'

test('a selected skipped batch traces only the event machine, inputs and requested paths', () => {
  const run = simulate(originalDraft(), 'test')
  const skipped = run.snapshots[1].events.find((e) => e.machine === 'kitchen' && e.kind === 'skip')!
  const trace = traceEvents(run, 1, [skipped])
  assert.deepEqual(
    [...trace.paths],
    [
      ['cell-kitchen', 'event'],
      ['polymer-kitchen', 'event'],
    ],
  )
  assert.deepEqual([...trace.machines.keys()].sort(), ['cell', 'kitchen', 'polymer'])
  const delivery = run.snapshots[1].events.find((e) => e.kind === 'delivery')!
  assert.equal(traceEvents(run, 1, [delivery]).paths.size, 0)
})

test('a two-hour completion traces the inputs granted in the earlier hour, even in an hour summary', () => {
  const run = simulate(originalDraft(), 'test')
  const snap = run.snapshots.find((s) =>
    s.events.some((e) => e.machine === 'cell' && e.kind === 'make'),
  )!
  const completed = snap.events.find((e) => e.machine === 'cell' && e.kind === 'make')!
  assert.equal(
    snap.events.some((e) => e.machine === 'cell' && e.kind === 'start'),
    false,
  )
  const trace = traceEvents(run, snap.hour, [completed])
  assert.deepEqual(
    [...trace.paths],
    [
      ['plate-cell', 'produced'],
      ['catalyst-cell', 'produced'],
    ],
  )
  assert.equal(trace.machines.get('cell'), 'produced')
  const summary = traceEvents(run, snap.hour, snap.events)
  assert.equal(summary.paths.get('plate-cell'), 'produced')
  assert.equal(traceEvents(run, 0, []).machines.size, 0)
})
