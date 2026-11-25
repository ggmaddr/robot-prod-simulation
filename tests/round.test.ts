import assert from 'node:assert/strict'
import test from 'node:test'
import { originalDraft } from '../src/factory.ts'
import {
  GAME_DURATION_MS,
  canEdit,
  restartGame,
  toggleClock,
  finishGame,
  loadWorkspace,
  nextGame,
  remainingSeconds,
  saveTest,
} from '../src/storage.ts'
import { simulate } from '../src/simulation.ts'

test('a new game lasts exactly 23 real minutes and expires at the deadline', () => {
  const start = 1700000000000
  const game = loadWorkspace(start)
  const end = game.round.endsAt
  assert.equal(end - start, 1380000)
  assert.equal(remainingSeconds(end, start), 23 * 60)
  assert.equal(remainingSeconds(end, end - 1), 1)
  assert.equal(remainingSeconds(end, end), 0)
  assert.equal(remainingSeconds(end, end + 20000), 0)
  assert.equal(finishGame(game, end, end - 1), game)
  assert.equal(nextGame(game, end, end - 1), game)
})

test('expiry saves the last draft once; a fresh game retains previous results', () => {
  const game = loadWorkspace(1700000000000)
  game.tests.push(saveTest(simulate(game.draft, 'Test 1', 'test-one')))
  game.draft.kitchen.quantity = 17
  const end = game.round.endsAt
  const finished = finishGame(game, end, end)
  assert.equal(finished.tests.length, 2)
  assert.equal(finished.tests[0].config.kitchen.quantity, 17)
  assert.equal(finished.tests[0].finalCash, simulate(game.draft, 'expected').snapshots[24].cash)
  assert.equal(finishGame(finished, end, end + 30), finished)
  const later = nextGame(finished, end, end + 1000)
  assert.equal(later.round.number, 2)
  assert.equal(later.round.endsAt, end + 1000 + 1380000)
  assert.deepEqual(later.draft, originalDraft())
  assert.deepEqual(later.tests, finished.tests)
  assert.equal(finishGame(later, end, later.round.endsAt), later)
  assert.equal(nextGame(later, end, later.round.endsAt), later)
})

test('stopping preserves the remaining time and restarting archives a paused draft', () => {
  const start = 1700000000000
  const game = loadWorkspace(start)
  game.draft.kitchen.quantity = 8
  const stopped = toggleClock(game, start + 1234)
  assert.equal(stopped.round.pausedMs, GAME_DURATION_MS - 1234)
  assert.equal(canEdit(stopped), false)
  assert.equal(finishGame(stopped, game.round.endsAt, start + GAME_DURATION_MS * 2), stopped)
  const resumed = toggleClock(stopped, start + GAME_DURATION_MS * 2)
  assert.equal(resumed.round.endsAt, start + GAME_DURATION_MS * 3 - 1234)
  assert.equal(canEdit(resumed, resumed.round.endsAt - 1), true)
  assert.equal(finishGame(resumed, game.round.endsAt, resumed.round.endsAt), resumed)
  const fresh = restartGame(stopped, start + 1235)
  assert.equal(fresh.tests[0].config.kitchen.quantity, 8)
  assert.deepEqual(fresh.draft, originalDraft())
  assert.equal(fresh.round.endsAt, start + 1235 + GAME_DURATION_MS)
  assert.equal(fresh.round.number, 2)
})
