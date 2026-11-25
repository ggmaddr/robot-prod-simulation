export type Kind = 'supplier' | 'maker' | 'seller'
export type Mod = 'none' | 'output' | 'materials' | 'speed' | 'storage'
export type Input = readonly [source: string, product: string, perItem: number]
export interface Recipe {
  product: string
  inputs: readonly Input[]
  sale?: number
}
export interface Machine {
  id: string
  name: string
  kind: Kind
  batch: number
  recipes: Recipe[]
  hours: number
  unitCost?: number
}
export interface Setting {
  quantity: number
  product: string
  mod: Mod
}
export type Config = Record<string, Setting>

export const products: Record<string, string> = {
  silica: 'Silica',
  water: 'Water',
  chemical: 'Chemical',
  rod: 'Metal Rods',
  wood: 'Wood Planks',
  glass: 'Glass',
  plate: 'Plates',
  catalyst: 'Catalysts',
  polymer: 'Polymers',
  sheet: 'Sheet Metal',
  shape: 'Metal Shapes',
  tool: 'Gardening Tools',
  trough: 'Galvanized Troughs',
  crate: 'Sturdy Crates',
  lithium: 'Lithium Cells',
  solar: 'Solar Cells',
  lamp: 'Electric Lamps',
  flashlight: 'Solar Flashlights',
  kettle: 'Electric Kettles',
  cooker: 'Solar Cookers',
  kit: 'Gardening Kits',
  bin: 'Compost Bins',
}

const raw = (id: string, name: string, batch: number, unitCost: number): Machine => ({
  id,
  name,
  kind: 'supplier',
  batch,
  unitCost,
  recipes: [{ product: id, inputs: [] }],
  hours: 1,
})
const part = (id: string, name: string, batch: number, inputs: Input[]): Machine => ({
  id,
  name,
  kind: 'maker',
  batch,
  recipes: [{ product: id, inputs }],
  hours: 1,
})
const seller = (id: string, name: string, batch: number, recipes: Recipe[]): Machine => ({
  id,
  name,
  kind: 'seller',
  batch,
  recipes,
  hours: 1,
})
const input = (product: string, count: number, source = product): Input => [source, product, count]

// Photographed board, IMG_5757. Prices throughout the model are integer cents.
export const machines: Machine[] = [
  raw('silica', 'Silica Supplier', 300, 100),
  raw('water', 'Water Supplier', 250, 50),
  raw('chemical', 'Chemical Supplier', 500, 50),
  raw('rod', 'Metal Rod Supplier', 75, 200),
  raw('wood', 'Wood Plank Supplier', 60, 200),
  part('glass', 'Glass Maker', 10, [input('silica', 3)]),
  part('catalyst', 'Catalyst Maker', 30, [input('silica', 1), input('water', 3), input('chemical', 1)]),
  part('polymer', 'Polymer Maker', 50, [input('chemical', 3)]),
  part('sheet', 'Sheet Metal Maker', 50, [input('chemical', 1), input('rod', 4)]),
  part('crate', 'Sturdy Crate Maker', 37, [input('rod', 1), input('wood', 3)]),
  part('plate', 'Plate Maker', 25, [input('glass', 1)]),
  part('trough', 'Galvanized Trough Maker', 45, [input('chemical', 2), input('sheet', 1)]),
  part('shape', 'Metal Shape Maker', 37, [input('sheet', 2)]),
  {
    id: 'cell',
    name: 'Cell Maker',
    kind: 'maker',
    batch: 50,
    hours: 2,
    recipes: [
      { product: 'lithium', inputs: [input('plate', 2), input('catalyst', 1)] },
      { product: 'solar', inputs: [input('plate', 1), input('catalyst', 2)] },
    ],
  },
  part('tool', 'Gardening Tool Maker', 45, [input('shape', 1)]),
  seller('lighting', 'Lighting Seller', 25, [
    { product: 'lamp', inputs: [input('lithium', 2, 'cell')], sale: 15000 },
    { product: 'flashlight', inputs: [input('solar', 1, 'cell')], sale: 13000 },
  ]),
  seller('kitchen', 'Kitchen Appliance Seller', 50, [
    { product: 'kettle', inputs: [input('lithium', 2, 'cell'), input('polymer', 2)], sale: 16500 },
    { product: 'cooker', inputs: [input('solar', 1, 'cell'), input('polymer', 3)], sale: 14500 },
  ]),
  seller('garden', 'Gardening Kit Seller', 40, [
    { product: 'kit', inputs: [input('trough', 1), input('tool', 2)], sale: 8500 },
  ]),
  seller('compost', 'Compost Bin Seller', 35, [
    { product: 'bin', inputs: [input('crate', 4)], sale: 7000 },
  ]),
]
export const byId = Object.fromEntries(machines.map((m) => [m.id, m]))
export const mods: Record<Mod, { name: string; fee: number | null }> = {
  none: { name: 'Leave unmodified', fee: 0 },
  output: { name: '2× Output Max', fee: 900 },
  materials: { name: '½ Materials Needed', fee: 700 },
  speed: { name: '1 Hour Production Time', fee: 2800 },
  storage: { name: '2× Storage Max', fee: null },
}
export const rules = {
  version: 'practice-1',
  startingCash: 2500000,
  hours: 24,
  supplierMax: 1000,
  supplierCapacity: 1000,
  batchMax: 50,
  makerCapacity: 200,
}
export function originalDraft(): Config {
  return Object.fromEntries(
    machines.map((m) => [m.id, { quantity: m.batch, product: m.recipes[0].product, mod: 'none' }]),
  )
}
export function validConfig(value: unknown): value is Config {
  if (!value || typeof value !== 'object') return false
  return machines.every((m) => {
    const s = (value as Config)[m.id]
    return (
      s &&
      Number.isInteger(s.quantity) &&
      s.quantity >= 0 &&
      s.quantity <= (m.kind === 'supplier' ? rules.supplierMax : rules.batchMax) &&
      m.recipes.some((r) => r.product === s.product) &&
      Object.hasOwn(mods, s.mod) &&
      (m.kind === 'maker' || s.mod === 'none')
    )
  })
}
export function recipe(m: Machine, config: Config): Recipe {
  return m.recipes.find((r) => r.product === config[m.id].product)!
}
export function output(s: Setting) {
  return s.quantity * (s.mod === 'output' ? 2 : 1)
}
export function capacity(m: Machine, s: Setting) {
  return m.kind === 'supplier'
    ? rules.supplierCapacity
    : rules.makerCapacity * (s.mod === 'storage' ? 2 : 1)
}
export function duration(m: Machine, s: Setting) {
  return s.mod === 'speed' ? 1 : m.hours
}
export function requests(m: Machine, config: Config) {
  const s = config[m.id]
  return recipe(m, config).inputs.map(([source, product, base]) => {
    const perItem = s.mod === 'materials' ? base / 2 : base
    return { source, product, perItem, need: Math.ceil(perItem * output(s)) }
  })
}
export function orderCost(config: Config) {
  return machines.reduce((sum, m) => sum + (m.unitCost ?? 0) * config[m.id].quantity, 0)
}
export function baseCost(source: string, product: string): number {
  const m = byId[source]
  if (m.unitCost !== undefined) return m.unitCost
  const r = m.recipes.find((item) => item.product === product)!
  return r.inputs.reduce((sum, [id, p, q]) => sum + q * baseCost(id, p), 0)
}
export const edges = machines.flatMap((m) =>
  [...new Set(m.recipes.flatMap((r) => r.inputs.map((i) => i[0])))].map((from) => ({ from, to: m.id })),
)
// Within each distance from a seller, the original board's topmost competing consumer wins.
const topOrder = [
  'lighting',
  'kitchen',
  'garden',
  'compost',
  'plate',
  'cell',
  'glass',
  'catalyst',
  'polymer',
  'trough',
  'sheet',
  'shape',
  'tool',
  'crate',
]
function distance(id: string): number {
  const next = edges.filter((e) => e.from === id)
  return next.length ? 1 + Math.min(...next.map((e) => distance(e.to))) : 0
}
export const consumers = machines
  .filter((m) => m.kind !== 'supplier')
  .sort((a, b) => distance(a.id) - distance(b.id) || topOrder.indexOf(a.id) - topOrder.indexOf(b.id))
export function cash(cents: number, precise = false) {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: precise || cents % 100 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  })
}
