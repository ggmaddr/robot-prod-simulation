import { originalDraft, rules, validConfig } from './factory.ts'
import type { Config } from './factory.ts'
import { simulate } from './simulation.ts'
import type { Run } from './simulation.ts'

export interface SavedTest {
  id: string
  label: string
  config: Config
  version: string
  finalCash?: number
  unpricedUnits?: number
}
export const GAME_DURATION_MS = 23 * 60 * 1000
export interface GameRound {
  number: number
  endsAt: number
  pausedMs?: number
}
function newRound(number: number, now: number): GameRound {
  return { number, endsAt: now + GAME_DURATION_MS }
}
export function remainingSeconds(endsAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}
export interface Workspace {
  round: GameRound
  draft: Config
  tests: SavedTest[]
}
export const workspaceKey = 'factory-floor.workspace.' + rules.version
export function loadWorkspace(now = Date.now()): Workspace {
  const empty = { draft: originalDraft(), tests: [], round: newRound(1, now) }
  try {
    const data = JSON.parse(localStorage.getItem(workspaceKey) ?? 'null')
    if (!data || !validConfig(data.draft) || !Array.isArray(data.tests)) return empty
    return {
      draft: data.draft,
      round:
        Number.isSafeInteger(data.round?.number) &&
        data.round.number > 0 &&
        Number.isSafeInteger(data.round.endsAt) &&
        data.round.endsAt > 0 &&
        (data.round.pausedMs === undefined ||
          (Number.isSafeInteger(data.round.pausedMs) &&
            data.round.pausedMs > 0 &&
            data.round.pausedMs <= GAME_DURATION_MS))
          ? data.round
          : empty.round,
      tests: data.tests.filter(
        (t: SavedTest) =>
          t &&
          t.version === rules.version &&
          validConfig(t.config) &&
          typeof t.id === 'string' &&
          typeof t.label === 'string',
      ),
    }
  } catch {
    return empty
  }
}
export function saveWorkspace(workspace: Workspace) {
  localStorage.setItem(workspaceKey, JSON.stringify(workspace))
}
// Compact local history. The versioned deterministic engine reproduces all 25 snapshots
// from each test's own configuration without filling localStorage with duplicate ledgers.
export function saveTest(run: Run): SavedTest {
  const final = run.snapshots[run.snapshots.length - 1]
  return {
    id: run.id,
    label: run.label,
    config: run.config,
    version: run.ruleVersion,
    finalCash: final.cash,
    unpricedUnits: final.unpricedUnits,
  }
}
export function replay(t: SavedTest) {
  return simulate(t.config, t.label, t.id)
}

export function finalTestId(round: GameRound) {
  return 'game-' + round.number + '-' + round.endsAt
}

function saveFinal(workspace: Workspace): Workspace {
  const { round } = workspace
  const id = finalTestId(round)
  if (workspace.tests.some((t) => t.id === id)) return workspace
  const result = simulate(workspace.draft, 'Game ' + round.number + ' final', id)
  return { ...workspace, tests: [saveTest(result), ...workspace.tests] }
}

export function finishGame(workspace: Workspace, deadline: number, now: number): Workspace {
  const { round } = workspace
  if (round.pausedMs !== undefined || round.endsAt !== deadline || now < deadline) return workspace
  return saveFinal(workspace)
}

export function canEdit(workspace: Workspace, now = Date.now()) {
  return workspace.round.pausedMs === undefined && now < workspace.round.endsAt
}

export function toggleClock(workspace: Workspace, now: number): Workspace {
  const { round } = workspace
  if (round.pausedMs !== undefined)
    return { ...workspace, round: { number: round.number, endsAt: now + round.pausedMs } }
  if (now >= round.endsAt) return finishGame(workspace, round.endsAt, now)
  return { ...workspace, round: { ...round, pausedMs: round.endsAt - now } }
}

export function restartGame(workspace: Workspace, now: number): Workspace {
  const finished = saveFinal(workspace)
  return { ...finished, round: newRound(finished.round.number + 1, now), draft: originalDraft() }
}

export function nextGame(workspace: Workspace, deadline: number, now: number): Workspace {
  if (workspace.round.pausedMs !== undefined || workspace.round.endsAt !== deadline || now < deadline)
    return workspace
  return restartGame(workspace, now)
}
