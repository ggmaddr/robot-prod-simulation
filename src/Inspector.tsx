import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import { autoUpdate, computePosition, flip, hide, offset, shift, size } from '@floating-ui/dom'
import { Check, ChevronDown, CircleDollarSign, Timer, Warehouse, X } from 'lucide-react'
import {
  baseCost,
  byId,
  capacity,
  cash,
  duration,
  mods,
  output,
  products,
  recipe,
  requests,
  rules,
} from './factory.ts'
import type { Config, Mod, Setting } from './factory.ts'
import { ProductArt } from './ProductArt.tsx'
import { stored } from './simulation.ts'
import type { FactoryEvent, Snapshot } from './simulation.ts'

function Quantity({
  field,
  finish,
  value,
  max,
  onChange,
  disabled,
  label,
}: {
  field: RefObject<HTMLInputElement | null>
  finish: () => void
  value: number
  max: number
  onChange: (n: number) => void
  disabled: boolean
  label: string
}) {
  const [empty, setEmpty] = useState(false)
  const dirty = useRef(false)
  function change(raw: string) {
    if (!/^-?\d*$/.test(raw) || raw === '-') return
    dirty.current = true
    setEmpty(raw === '')
    onChange(Math.max(0, Math.min(max, Number(raw))))
  }
  return (
    <div className="quantity">
      <div className="quantity-line">
        <label htmlFor="qty">{label}</label>
        <input
          id="qty"
          type="text"
          ref={field}
          role="spinbutton"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={value}
          value={empty ? '' : String(value)}
          disabled={disabled}
          onChange={(e) => change(e.target.value)}
          onBlur={() => setEmpty(false)}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              if (dirty.current) finish()
              else e.currentTarget.select()
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              change(String(value + (e.key === 'ArrowUp' ? 1 : -1)))
            }
          }}
        />
        <small>Max {max.toLocaleString()}</small>
      </div>
      <input
        type="range"
        min="0"
        max={max}
        value={value}
        disabled={disabled}
        aria-label={label + ' slider'}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  )
}
export function eventTitle(e: FactoryEvent) {
  const names = {
    start: 'Batch started',
    skip: 'Batch skipped',
    busy: 'Batch in progress',
    idle: 'Quantity set to zero',
    make: 'Production completed',
    sale: 'Batch sold',
    purchase: 'Material purchase',
    delivery: 'Order delivered',
    waste: 'Overflow discarded',
    fee: 'Modification charge',
  }
  return e.reason === 'cash' ? 'Order skipped' : names[e.kind]
}
export function EventDetail({ e }: { e: FactoryEvent }) {
  return (
    <div className={'event-detail ' + e.kind}>
      <b>{eventTitle(e)}</b>
      {e.reason === 'cash' && <span>Insufficient cash for this order.</span>}
      {e.requests?.map((r) => (
        <span key={r.source}>
          <ProductArt product={r.product} size={19} /> {products[r.product]} · {r.available} available /{' '}
          {r.need} needed
          {r.available < r.need ? ' · short ' + (r.need - r.available) : ' · ' + r.grant + ' taken'}
        </span>
      ))}
      {!e.requests && !e.reason && (
        <span>
          {e.units} {products[e.product]}
          {e.cents === null ? ' · fee unknown' : e.cents !== 0 ? ' · ' + cash(e.cents) : ''}
        </span>
      )}
    </div>
  )
}
interface Props {
  id: string
  config: Config
  edit: (s: Partial<Setting>) => void
  snap?: Snapshot
  locked: boolean
  onClose: () => void
}
export function Inspector({ id, config, edit, snap, locked, onClose }: Props) {
  const m = byId[id],
    s = config[id],
    r = recipe(m, config),
    inputs = requests(m, config)
  const qty = output(s),
    fee = mods[s.mod].fee
  const panel = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const trigger = () => document.getElementById('machine-' + id)

  function finish() {
    trigger()?.focus({ preventScroll: true })
    onClose()
  }

  useLayoutEffect(() => {
    const anchor = document.getElementById('machine-' + id)
    const editor = panel.current
    if (!anchor || !editor) return
    let mounted = true
    const stop = autoUpdate(anchor, editor, async () => {
      const pos = await computePosition(anchor, editor, {
        placement: 'top',
        strategy: 'fixed',
        middleware: [
          offset(10),
          flip({ padding: 8 }),
          shift({ padding: 8 }),
          size({
            padding: 8,
            apply({ availableHeight, elements }) {
              elements.floating.style.maxHeight = Math.max(80, availableHeight) + 'px'
            },
          }),
          hide(),
        ],
      })
      if (mounted)
        Object.assign(editor.style, {
          left: pos.x + 'px',
          top: pos.y + 'px',
          visibility: pos.middlewareData.hide?.referenceHidden ? 'hidden' : 'visible',
        })
    })
    // Positioning resolves asynchronously. Keep the field focusable in the opening tap
    // so a touch keyboard can open during the user's activation.
    if (field.current && !field.current.disabled) {
      field.current.focus({ preventScroll: true })
      field.current.select()
    } else {
      closeButton.current?.focus({ preventScroll: true })
    }
    return () => {
      mounted = false
      stop()
    }
  }, [id])

  useEffect(() => {
    function outside(e: Event) {
      const target = e.target
      if (
        target instanceof Node &&
        !panel.current?.contains(target) &&
        !document.getElementById('machine-' + id)?.contains(target)
      )
        onClose()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
    }
  }, [id, onClose])

  return createPortal(
    <div
      id="machine-editor"
      className="machine-popup"
      ref={panel}
      role="dialog"
      aria-labelledby="machine-name"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          finish()
        } else if (
          e.key === 'Enter' &&
          !field.current?.disabled &&
          e.target instanceof HTMLInputElement &&
          (e.target.type === 'radio' || e.target.type === 'range')
        ) {
          e.preventDefault()
          field.current?.focus({ preventScroll: true })
          field.current?.select()
        }
      }}
    >
      <div className="popup-heading">
        <h2 id="machine-name">{m.name}</h2>
        <button ref={closeButton} type="button" aria-label="Close machine editor" onClick={finish}>
          <X size={19} />
        </button>
      </div>
      <div className="inspection-body">
        <div className="fields">
          {m.kind !== 'supplier' && (
            <fieldset className="recipe-group" disabled={!!snap || locked}>
              <legend>Currently making</legend>
              {m.recipes.map((option) => (
                <label
                  className={'recipe-choice' + (s.product === option.product ? ' chosen' : '')}
                  key={option.product}
                >
                  <input
                    type="radio"
                    name="recipe"
                    checked={s.product === option.product}
                    onChange={() => edit({ product: option.product })}
                  />
                  <ProductArt product={option.product} size={23} />
                  <span>{products[option.product]}</span>
                  {option.sale && <small>{cash(option.sale)}</small>}
                  {s.product === option.product && <Check size={13} aria-hidden="true" />}
                </label>
              ))}
            </fieldset>
          )}
          <Quantity
            field={field}
            finish={finish}
            value={s.quantity}
            max={m.kind === 'supplier' ? rules.supplierMax : rules.batchMax}
            disabled={!!snap || locked}
            onChange={(quantity) => edit({ quantity })}
            label={m.kind === 'supplier' ? 'Order quantity' : 'Try to make'}
          />
          {m.kind === 'maker' && (
            <div className="mod-field">
              <label htmlFor="mod">Modify machine</label>
              <select
                id="mod"
                value={s.mod}
                disabled={!!snap || locked}
                onChange={(e) => edit({ mod: e.target.value as Mod })}
              >
                {Object.entries(mods).map(([key, v]) => (
                  <option key={key} value={key}>
                    {v.name}
                    {v.fee === null ? ' · fee unknown' : v.fee ? ' · ' + cash(v.fee) + '/item' : ''}
                  </option>
                ))}
              </select>
              {s.mod !== 'none' && (
                <small>
                  {qty} target output ·{' '}
                  {fee === null ? 'Unpriced fee' : cash(qty * fee) + ' fee per completed batch'}
                </small>
              )}
            </div>
          )}
          <div className="spec-row">
            {m.kind === 'supplier' ? (
              <>
                <CircleDollarSign />
                {cash(m.unitCost!, true)} per item
              </>
            ) : (
              <>
                <Timer />
                {duration(m, s)}h cycle
              </>
            )}
            {m.kind !== 'seller' && (
              <>
                <i />
                <Warehouse />
                {capacity(m, s).toLocaleString()} storage
              </>
            )}
          </div>
        </div>
        {inputs.length > 0 && (
          <details className="ingredient-block">
            <summary>
              Batch inputs <ChevronDown size={14} />
            </summary>
            {inputs.map((i) => (
              <div
                key={i.source}
                className={'ingredient' + (config[i.source].product !== i.product ? ' mismatch' : '')}
              >
                <ProductArt product={i.product} size={24} />
                <span>
                  {products[i.product]}
                  <small>
                    {config[i.source].product !== i.product
                      ? 'Source makes ' + products[config[i.source].product] + ' · '
                      : ''}
                    {cash(baseCost(i.source, i.product) * i.perItem, true) + ' per finished item'}
                  </small>
                </span>
                <b>×{i.need}</b>
              </div>
            ))}
          </details>
        )}
        <div className="batch-total">
          <span>
            {m.kind === 'seller' ? 'Batch sales' : m.kind === 'supplier' ? 'Order cost' : 'Batch output'}
          </span>
          <strong>
            {m.kind === 'seller'
              ? cash(qty * r.sale!)
              : m.kind === 'supplier'
                ? cash(s.quantity * m.unitCost!)
                : qty + ' items'}
          </strong>
        </div>
        {snap && (
          <div className="hour-inspection">
            <h4>Hour {snap.hour} inspection</h4>
            {m.kind !== 'seller' && (
              <p>
                Closing storage{' '}
                <b>
                  {stored(snap.inventory, id)} / {capacity(m, s)}
                </b>
              </p>
            )}
            {snap.events
              .filter((e) => e.machine === id)
              .map((e, k) => (
                <EventDetail e={e} key={k} />
              ))}
            {snap.hour === 0 && <p>Opening balance, before production.</p>}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
