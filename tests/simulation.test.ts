import assert from 'node:assert/strict'
import test from 'node:test'
import {
  baseCost,
  edges,
  machines,
  orderCost,
  originalDraft,
  requests,
  byId,
  validConfig,
} from '../src/factory.ts'
import type { Config, Mod } from '../src/factory.ts'
import { nextHour, opening, simulate } from '../src/simulation.ts'
import type { Inventory, Snapshot } from '../src/simulation.ts'
import { replay, saveTest } from '../src/storage.ts'

function isolated() {
  const config = originalDraft()
  for (const setting of Object.values(config)) setting.quantity = 0
  return config
}
function seed(stock: Inventory): Snapshot {
  const snapshot = opening()
  Object.assign(snapshot.inventory, stock)
  return snapshot
}
function checkJob(config: Config, stock: Inventory, machine: string) {
  const state = nextHour(seed(stock), config)
  return {
    state,
    start: state.events.find((e) => e.machine === machine && e.requests),
    sale: state.events.find((e) => e.machine === machine && e.kind === 'sale'),
  }
}

test('last photographed board, draft quote and unit prices', () => {
  const c = originalDraft()
  assert.ok(validConfig(c))
  assert.equal(machines.length, 19)
  assert.equal(edges.length, 22)
  assert.equal(new Set(edges.map((e) => e.from + '-' + e.to)).size, 22)
  assert.equal(orderCost(c), 94500)
  assert.equal(c.kitchen.product, 'kettle')
  assert.equal(baseCost('cell', 'solar'), 900)
  assert.equal(baseCost('polymer', 'polymer') * 3, 450)
  assert.equal(baseCost('crate', 'crate') * 4, 3200)
  c.cell.quantity = 92
  assert.equal(validConfig(c), false)
})

test('Kitchen starts with a full cooker batch or takes nothing', () => {
  const c = isolated()
  Object.assign(c.kitchen, { quantity: 16, product: 'cooker' })
  c.cell.product = 'solar'
  const full = checkJob(c, { cell: { solar: 16 }, polymer: { polymer: 48 } }, 'kitchen')
  assert.equal(full.sale?.cents, 232000)
  assert.deepEqual(
    full.start?.requests?.map((r) => r.grant),
    [16, 48],
  )
  const short = checkJob(c, { cell: { solar: 16 }, polymer: { polymer: 47 } }, 'kitchen')
  assert.equal(short.start?.kind, 'skip')
  assert.deepEqual(
    short.start?.requests?.map((r) => r.grant),
    [0, 0],
  )
  assert.equal(short.state.inventory.cell.solar, 16)
  c.kitchen.quantity = 17
  assert.equal(requests(byId.kitchen, c)[1].need, 51)
})

test('garden kits and bins sell once or identify the one-unit shortage', () => {
  const c = isolated()
  c.garden.quantity = 40
  c.compost.quantity = 35
  assert.equal(checkJob(c, { trough: { trough: 40 }, tool: { tool: 80 } }, 'garden').sale?.cents, 340000)
  assert.equal(checkJob(c, { trough: { trough: 40 }, tool: { tool: 79 } }, 'garden').start?.kind, 'skip')
  assert.equal(checkJob(c, { crate: { crate: 140 } }, 'compost').sale?.cents, 245000)
  const missing = checkJob(c, { crate: { crate: 139 } }, 'compost').start?.requests![0]
  assert.equal(missing!.need - missing!.available, 1)
})

test('Cell product controls typed demand and completion after two hours', () => {
  const c = isolated()
  c.cell.quantity = 50
  assert.deepEqual(
    requests(byId.cell, c).map((r) => r.need),
    [100, 50],
  )
  c.cell.product = 'solar'
  assert.deepEqual(
    requests(byId.cell, c).map((r) => r.need),
    [50, 100],
  )
  c.lighting.quantity = 25
  const state = nextHour(
    seed({ cell: { solar: 50 }, plate: { plate: 50 }, catalyst: { catalyst: 100 } }),
    c,
  )
  assert.equal(state.jobs[0].due, 2)
  assert.equal(state.inventory.cell.solar, 50)
  assert.equal(state.events.find((e) => e.machine === 'lighting')?.requests?.[0].available, 0)
  const done = nextHour(state, c)
  assert.equal(done.inventory.cell.solar, 100)
  assert.equal(done.jobs.length, 0)
  c.lighting.product = 'flashlight'
  assert.equal(nextHour(done, c).events.find((e) => e.kind === 'sale')?.cents, 325000)
})

test('storage is bounded, overflow explicit, and an unknown fee stays unpriced', () => {
  const c = isolated()
  c.glass.quantity = 10
  const initial = seed({ glass: { glass: 198 }, silica: { silica: 30 } })
  let next = nextHour(initial, c)
  assert.equal(next.inventory.glass.glass, 200)
  assert.equal(next.events.find((e) => e.kind === 'waste')?.units, 8)
  c.glass.mod = 'storage'
  next = nextHour(initial, c)
  assert.equal(next.inventory.glass.glass, 208)
  assert.equal(next.unpricedUnits, 10)
  assert.equal(next.events.find((e) => e.kind === 'fee')?.cents, null)
})

test('fees use actual completed units; skipped work is free', () => {
  for (const [mod, amount] of [
    ['output', 9000],
    ['materials', 7000],
    ['speed', 28000],
  ] as const) {
    const c = isolated()
    Object.assign(c.cell, { quantity: mod === 'output' ? 5 : 10, product: 'solar', mod })
    let s = nextHour(seed({ plate: { plate: 100 }, catalyst: { catalyst: 100 } }), c)
    if (mod !== 'speed') s = nextHour(s, c)
    assert.equal(s.events.find((e) => e.kind === 'fee')?.cents, -amount)
    assert.equal(s.inventory.cell.solar, 10)
    assert.equal(
      nextHour(opening(), c).events.some((e) => e.kind === 'fee'),
      false,
    )
  }
  const c = isolated()
  Object.assign(c.cell, { quantity: 50, product: 'solar', mod: 'materials' as Mod })
  assert.deepEqual(
    requests(byId.cell, c).map((r) => r.need),
    [25, 50],
  )
  let s = nextHour(seed({ plate: { plate: 25 }, catalyst: { catalyst: 50 } }), c)
  s = nextHour(s, c)
  assert.equal(s.events.find((e) => e.kind === 'fee')?.cents, -35000)
})

test('shared typed stock goes to the topmost eligible seller, or passes to the next', () => {
  const c = isolated()
  c.lighting.quantity = 25
  c.kitchen.quantity = 25
  const state = nextHour(seed({ cell: { lithium: 50 }, polymer: { polymer: 50 } }), c)
  assert.equal(state.events.find((e) => e.kind === 'sale')?.machine, 'lighting')
  assert.equal(state.inventory.polymer.polymer, 50)
  c.lighting.quantity = 26
  const pass = nextHour(seed({ cell: { lithium: 50 }, polymer: { polymer: 50 } }), c)
  assert.equal(pass.events.find((e) => e.kind === 'sale')?.machine, 'kitchen')
})

test('each hour balances cash and every product, replay and draft edits are independent', () => {
  const c = originalDraft()
  const run = simulate(c, 'Test 1', 'one')
  c.cell.product = 'solar'
  assert.equal(run.config.cell.product, 'lithium')
  assert.equal(run.snapshots.length, 25)
  for (let h = 1; h <= 24; h++) {
    const prev = run.snapshots[h - 1],
      s = run.snapshots[h]
    assert.equal(s.cash, prev.cash + s.events.reduce((sum, e) => sum + (e.cents ?? 0), 0))
    const expected = structuredClone(prev.inventory)
    const add = (id: string, p: string, n: number) => {
      expected[id][p] = (expected[id][p] ?? 0) + n
    }
    for (const e of s.events) {
      if (e.kind === 'start') for (const r of e.requests!) add(r.source, r.product, -r.grant)
      if (e.kind === 'make' || e.kind === 'delivery') add(e.machine, e.product, e.units)
      if (e.kind === 'waste') add(e.machine, e.product, -e.units)
    }
    assert.deepEqual(s.inventory, expected)
  }
  assert.deepEqual(replay(saveTest(run)), run)
  assert.equal(run.snapshots[7].hour, 7)
})
