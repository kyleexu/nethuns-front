import { t } from '../i18n'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

export type SelectOption = { value: string; label: string; group?: string; hint?: string }

type Props = {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  label: string
  className?: string
  searchable?: boolean
  placeholder?: string
}

export function Select({ value, options, onChange, label, className = '', searchable, placeholder = t('请选择') }: Props) {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [style, setStyle] = useState<CSSProperties>({})

  const selected = options.find((item) => item.value === value)
  const needle = query.trim().toLowerCase()
  const visible = needle
    ? options.filter((item) => `${item.label} ${item.value} ${item.hint ?? ''}`.toLowerCase().includes(needle))
    : options

  function show() {
    setQuery('')
    setActive(Math.max(0, options.findIndex((item) => item.value === value)))
    setOpen(true)
  }

  function close(refocus = true) {
    setOpen(false)
    if (refocus) {
      triggerRef.current?.focus()
    }
  }

  function choose(item: SelectOption | undefined) {
    if (item) {
      onChange(item.value)
      close()
    }
  }

  useLayoutEffect(() => {
    if (!open) {
      return
    }
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) {
        return
      }
      const below = window.innerHeight - rect.bottom - 15
      const above = rect.top - 15
      const list = listRef.current
      const needed = Math.min(425, (list?.scrollHeight ?? 0) + (searchRef.current?.offsetHeight ?? 0) + 2)
      const up = below < needed && above > below
      const width = Math.min(Math.max(rect.width, menuRef.current?.offsetWidth ?? 0), window.innerWidth - 20)
      setStyle({
        left: Math.max(10, Math.min(rect.left, window.innerWidth - width - 10)),
        minWidth: rect.width,
        maxHeight: Math.min(425, up ? above : below),
        ...(up ? { bottom: window.innerHeight - rect.top + 5 } : { top: rect.bottom + 5 }),
      })
    }
    place()
    const onScroll = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        place()
      }
    }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  useEffect(() => {
    if (open && searchable && window.matchMedia('(pointer: fine)').matches) {
      searchRef.current?.focus({ preventScroll: true })
    }
  }, [open, searchable])

  useEffect(() => {
    if (open) {
      listRef.current?.querySelector('.focused')?.scrollIntoView({ block: 'nearest' })
    }
  }, [open, active, style.maxHeight])

  function onKeyDown(event: KeyboardEvent) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault()
        show()
      }
      return
    }
    const last = visible.length - 1
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      ...(searchable ? {} : { Home: 0, End: last }),
    }
    if (event.key in moves) {
      event.preventDefault()
      setActive(moves[event.key])
    } else if (event.key === 'Enter' || (event.key === ' ' && event.target === triggerRef.current)) {
      event.preventDefault()
      choose(visible[active])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'Tab') {
      close(searchable)
    }
  }

  const activeId = open && visible[active] ? `${id}-${active}` : undefined

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        className={`select ${open ? 'open' : ''} ${className}`.trim()}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={activeId}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
      >
        <span className="select-value">{selected?.label ?? placeholder}</span>
        <svg className="select-arrow" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
      {open
        ? createPortal(
            <div className="select-menu" ref={menuRef} style={style}>
              {searchable ? (
                <input
                  ref={searchRef}
                  className="select-search"
                  value={query}
                  placeholder={t('搜索')}
                  aria-label={t('搜索{0}', label)}
                  aria-controls={id}
                  aria-activedescendant={activeId}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setActive(0)
                  }}
                  onKeyDown={onKeyDown}
                />
              ) : null}
              <div className="select-list" id={id} role="listbox" aria-label={label} ref={listRef}>
                {visible.length === 0 ? <div className="select-empty">{t('没有匹配的结果')}</div> : null}
                {visible.map((item, index) => (
                  <div key={item.value} role="presentation">
                    {item.group && item.group !== visible[index - 1]?.group ? (
                      <div className="select-group">{item.group}</div>
                    ) : null}
                    <div
                      id={`${id}-${index}`}
                      role="option"
                      aria-selected={item.value === value}
                      className={`select-option${index === active ? ' focused' : ''}`}
                      onPointerMove={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(item)}
                    >
                      <span>{item.label}</span>
                      {item.hint ? <small>{item.hint}</small> : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
