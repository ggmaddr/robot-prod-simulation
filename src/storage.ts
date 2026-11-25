import { originalDraft, rules, validConfig } from './factory.ts'
import type { Config } from './factory.ts'
import { simulate } from './simulation.ts'
import type { Run } from './simulation.ts'

interface SavedTest {
  id: string
  label: string
  config: Config
  version: string
  finalCash?: number
  unpricedUnits?: number
}
export interface Workspace {
  draft: Config
  tests: SavedTest[]
}
const key = 'factory-floor.workspace.' + rules.version
export function loadWorkspace(): Workspace {
  const empty = { draft: originalDraft(), tests: [] }
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !validConfig(data.draft) || !Array.isArray(data.tests)) return empty
    return {
      draft: data.draft,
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
  localStorage.setItem(key, JSON.stringify(workspace))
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
