import { t, type MessageKey } from '../i18n'
import { useState, type DragEvent } from 'react'
import {
  formulaValid,
  insertFormulaToken,
  moveFormulaToken,
  newFormulaToken,
  removeFormulaToken,
  type FormulaModule,
  type FormulaRef,
  type FormulaToken,
} from '../formulaExpr'
import { Select } from './Select'

const MODULES: { module: FormulaModule; label: MessageKey | string }[] = [
  { module: 'ref', label: '指标' },
  { module: '+', label: '+' },
  { module: '-', label: '-' },
  { module: '*', label: '×' },
  { module: '/', label: '÷' },
  { module: 'neg', label: '负号' },
  { module: 'lparen', label: '(' },
  { module: 'rparen', label: ')' },
]

function moduleLabel(label: MessageKey | string): string {
  return label === '指标' || label === '负号' ? t(label) : label
}

export function FormulaEditor({
  tokens,
  refs,
  nested = false,
  onChange,
}: {
  tokens: FormulaToken[]
  refs: FormulaRef[]
  nested?: boolean
  onChange: (tokens: FormulaToken[]) => void
}) {
  const [overGap, setOverGap] = useState<number | null>(null)
  const valid = formulaValid(tokens, refs)

  function apply(next: FormulaToken[]) {
    if (next !== tokens) {
      onChange(next)
    }
  }

  function add(module: FormulaModule, gap = tokens.length) {
    apply(insertFormulaToken(tokens, gap, newFormulaToken(module, refs)))
  }

  function onDrop(gap: number, event: DragEvent<HTMLElement>) {
    event.preventDefault()
    event.stopPropagation()
    const data = event.dataTransfer.getData('text/plain')
    if (data.startsWith('formula:')) {
      add(data.slice(8) as FormulaModule, gap)
    } else if (data.startsWith('ftoken:')) {
      apply(moveFormulaToken(tokens, Number(data.slice(7)), gap))
    }
    setOverGap(null)
  }

  function startTokenDrag(index: number, event: DragEvent<HTMLElement>) {
    event.dataTransfer.setData('text/plain', `ftoken:${index}`)
    event.dataTransfer.effectAllowed = 'move'
  }

  return (
    <div className={nested ? 'formula-editor nested' : 'formula-editor'}>
      {nested ? null : (
        <div className="section-head">
          <h2>{t('计算')}</h2>
          <div className="expr-palette">
            <span className="muted">{t('点击或拖入：')}</span>
            {MODULES.map((item) => (
              <button
                key={item.module}
                type="button"
                className={item.module === 'ref' ? 'expr-mod expr-mod-cond' : 'expr-mod'}
                draggable
                onClick={() => add(item.module)}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', `formula:${item.module}`)
                  event.dataTransfer.effectAllowed = 'copy'
                }}
              >
                {moduleLabel(item.label)}
              </button>
            ))}
          </div>
        </div>
      )}
      {nested ? (
        <div className="expr-palette formula-nested-palette">
          {MODULES.map((item) => (
            <button
              key={item.module}
              type="button"
              className="expr-mod"
              draggable
              onClick={() => add(item.module)}
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', `formula:${item.module}`)
                event.dataTransfer.effectAllowed = 'copy'
              }}
            >
              {moduleLabel(item.label)}
            </button>
          ))}
        </div>
      ) : null}
      <div
        className={['expr', overGap === tokens.length ? 'over-end' : '', tokens.length === 0 || valid ? '' : 'invalid']
          .filter(Boolean)
          .join(' ')}
        onDragOver={(event) => {
          event.preventDefault()
          setOverGap(tokens.length)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) {
            setOverGap(null)
          }
        }}
        onDrop={(event) => onDrop(tokens.length, event)}
      >
        <FormulaGap index={0} active={overGap === 0} onOver={setOverGap} onDrop={onDrop} />
        {tokens.flatMap((token, index) => [
          <FormulaTokenView
            key={tokenKey(token, index)}
            token={token}
            refs={refs}
            onChange={(next) => apply(tokens.map((item, row) => (row === index ? next : item)))}
            onInnerChange={(inner) =>
              token.kind === 'score' ? apply(tokens.map((item, row) => (row === index && item.kind === 'score' ? { ...item, inner } : item))) : undefined
            }
            onRemove={() => apply(removeFormulaToken(tokens, index))}
            onDragStart={(event) => startTokenDrag(index, event)}
            onDropAfter={(event) => onDrop(index + 1, event)}
            onOverAfter={() => setOverGap(index + 1)}
          />,
          <FormulaGap
            key={`gap-${index + 1}`}
            index={index + 1}
            active={overGap === index + 1}
            onOver={setOverGap}
            onDrop={onDrop}
          />,
        ])}
      </div>
      {nested || valid || tokens.length === 0 ? null : (
        <p className="expr-error" role="alert">
          {t('计算式不合法')}
        </p>
      )}
    </div>
  )
}

function tokenKey(token: FormulaToken, index: number): string {
  if (token.kind === 'ref' || token.kind === 'num' || token.kind === 'score') {
    return token.id
  }
  return `${token.kind}-${index}`
}

function FormulaTokenView({
  token,
  refs,
  onChange,
  onInnerChange,
  onRemove,
  onDragStart,
  onDropAfter,
  onOverAfter,
}: {
  token: FormulaToken
  refs: FormulaRef[]
  onChange: (token: FormulaToken) => void
  onInnerChange: (inner: FormulaToken[]) => void
  onRemove: () => void
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDropAfter: (event: DragEvent<HTMLElement>) => void
  onOverAfter: () => void
}) {
  if (token.kind === 'ref' || token.kind === 'num') {
    return (
      <div
        className="row expr-cond"
        onDragOver={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onOverAfter()
        }}
        onDrop={onDropAfter}
      >
        <button type="button" className="expr-handle" draggable aria-label={t('拖动')} title={t('拖动')} onDragStart={onDragStart}>
          ⋮⋮
        </button>
        {token.kind === 'ref' ? (
          <Select
            label={t('指标')}
            value={token.ref}
            searchable
            options={[
              { value: '', label: t('请选择') },
              ...(token.ref && !refs.some((item) => item.value === token.ref) ? [{ value: token.ref, label: token.ref }] : []),
              ...refs.map((item) => ({ value: item.value, label: item.label, group: item.group })),
            ]}
            onChange={(ref) => onChange({ ...token, ref })}
          />
        ) : (
          <input
            className="num"
            aria-label={t('数值')}
            inputMode="decimal"
            value={token.value}
            onChange={(event) => onChange({ ...token, value: event.target.value })}
          />
        )}
        <button type="button" className="icon-btn remove-corner" aria-label={t('删除')} onClick={onRemove}>
          ×
        </button>
      </div>
    )
  }
  if (token.kind === 'score') {
    return (
      <div
        className="formula-score"
        onDragOver={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onOverAfter()
        }}
        onDrop={onDropAfter}
      >
        <button type="button" className="expr-handle" draggable aria-label={t('拖动')} title={t('拖动')} onDragStart={onDragStart}>
          ⋮⋮
        </button>
        <span className="muted">{t('分数')}</span>
        <FormulaEditor tokens={token.inner} refs={refs} nested onChange={onInnerChange} />
        <label className="inline-field">
          <span>{t('窗口')}</span>
          <input
            className="num"
            inputMode="numeric"
            value={token.window}
            onChange={(event) => onChange({ ...token, window: event.target.value })}
          />
        </label>
        <button type="button" className="icon-btn remove-corner" aria-label={t('删除')} onClick={onRemove}>
          ×
        </button>
      </div>
    )
  }
  const label = token.kind === 'op' ? (token.op === '*' ? '×' : token.op === '/' ? '÷' : token.op) : token.kind === 'neg' ? '-' : token.kind === 'lparen' ? '(' : ')'
  return (
    <span
      className={token.kind === 'lparen' || token.kind === 'rparen' ? 'expr-paren' : 'expr-op'}
      draggable
      onDragStart={onDragStart}
      onDragOver={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onOverAfter()
      }}
      onDrop={onDropAfter}
    >
      {label}
      <button type="button" className="expr-token-x remove-corner" aria-label={t('删除')} onClick={onRemove}>
        ×
      </button>
    </span>
  )
}

function FormulaGap({
  index,
  active,
  onOver,
  onDrop,
}: {
  index: number
  active: boolean
  onOver: (index: number | null) => void
  onDrop: (index: number, event: DragEvent<HTMLElement>) => void
}) {
  return (
    <div
      className={active ? 'expr-gap active' : 'expr-gap'}
      onDragOver={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onOver(index)
      }}
      onDragLeave={() => onOver(null)}
      onDrop={(event) => onDrop(index, event)}
    />
  )
}
