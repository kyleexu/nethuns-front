import { t } from './i18n'
import { PRICE_LABELS } from './strategyDraft'
import type { IndicatorInput, SavedIndicator } from './types'

export type FormulaToken =
  | { kind: 'ref'; id: string; ref: string }
  | { kind: 'num'; id: string; value: string }
  | { kind: 'op'; op: '+' | '-' | '*' | '/' }
  | { kind: 'neg' }
  | { kind: 'lparen' }
  | { kind: 'rparen' }
  | { kind: 'score'; id: string; inner: FormulaToken[]; window: string }

export type FormulaModule = 'ref' | 'num' | 'score' | 'neg' | 'lparen' | 'rparen' | '+' | '-' | '*' | '/'

export type FormulaRef = { value: string; label: string; group?: string }

let nextId = 1

function nid(prefix: string): string {
  const id = `${prefix}${nextId}`
  nextId += 1
  return id
}

export function libraryFormulaRefs(library: SavedIndicator[]): FormulaRef[] {
  const refs: FormulaRef[] = []
  const ordered = [
    ...library.filter((item) => item.kind !== 'COMBO'),
    ...library.filter((item) => item.kind === 'COMBO'),
  ]
  for (const item of ordered) {
    const group = item.kind === 'COMBO' ? t('组合指标') : t('原始指标')
    refs.push({ value: item.id, label: item.name, group })
    if (item.kind !== 'COMBO' && item.type === 'MACD') {
      refs.push(
        { value: `${item.id}.signal`, label: `${item.name} ${t('信号线')}`, group },
        { value: `${item.id}.hist`, label: `${item.name} ${t('柱')}`, group },
      )
    }
    if (item.kind !== 'COMBO' && item.type === 'BOLL') {
      refs.push(
        { value: `${item.id}.upper`, label: `${item.name} ${t('上轨')}`, group },
        { value: `${item.id}.lower`, label: `${item.name} ${t('下轨')}`, group },
      )
    }
  }
  return refs
}

export function tokensFromLibraryFormula(formula: string, inputs: IndicatorInput[]): FormulaToken[] {
  const tokens = parseFormula(formula)
  if (!tokens) {
    return []
  }
  const aliasToId = new Map(inputs.map((item) => [item.alias.trim(), item.indicatorId]))
  return mapFormulaRefs(tokens, (ref) => {
    const id = indicatorIdOf(ref)
    const mapped = aliasToId.get(id)
    return mapped ? `${mapped}${formulaSuffix(ref)}` : ref
  })
}

export function bindLibraryFormula(tokens: FormulaToken[]): { formula: string; inputs: IndicatorInput[] } {
  const ids: string[] = []
  for (const ref of refsUsed(tokens)) {
    const id = indicatorIdOf(ref)
    if (id && !ids.includes(id)) {
      ids.push(id)
    }
  }
  const aliasOf = new Map(ids.map((id, index) => [id, aliasAt(index)]))
  const rewritten = mapFormulaRefs(tokens, (ref) => {
    const alias = aliasOf.get(indicatorIdOf(ref))
    return alias ? `${alias}${formulaSuffix(ref)}` : ref
  })
  return {
    formula: formulaFromTokens(rewritten),
    inputs: ids.map((id) => ({ alias: aliasOf.get(id) as string, indicatorId: id })),
  }
}

export function emptyFormulaTokens(refs: FormulaRef[]): FormulaToken[] {
  const first = refs.find((item) => !PRICE_LABELS[item.value]) ?? refs[0]
  return first ? [{ kind: 'ref', id: nid('r'), ref: first.value }] : []
}

export function tokensFromFormula(formula: string, refs: FormulaRef[]): FormulaToken[] {
  const parsed = parseFormula(formula)
  return parsed ?? emptyFormulaTokens(refs)
}

export function formulaFromTokens(tokens: FormulaToken[]): string {
  return serialize(tokens).trim()
}

export function formulaValid(tokens: FormulaToken[], refs: FormulaRef[]): boolean {
  const formula = formulaFromTokens(tokens)
  if (!formula || !parseFormula(formula)) {
    return false
  }
  const allowed = new Set(refs.map((item) => item.value))
  return refsUsed(tokens).every((ref) => ref && allowed.has(ref)) && windowsValid(tokens) && numbersValid(tokens)
}

export function insertFormulaToken(tokens: FormulaToken[], gap: number, token: FormulaToken): FormulaToken[] {
  const index = Math.max(0, Math.min(gap, tokens.length))
  return [...tokens.slice(0, index), token, ...tokens.slice(index)]
}

export function moveFormulaToken(tokens: FormulaToken[], from: number, gap: number): FormulaToken[] {
  if (from < 0 || from >= tokens.length || gap < 0 || gap > tokens.length) {
    return tokens
  }
  if (gap === from || gap === from + 1) {
    return tokens
  }
  const token = tokens[from]
  const without = tokens.filter((_, index) => index !== from)
  const target = gap > from ? gap - 1 : gap
  return [...without.slice(0, target), token, ...without.slice(target)]
}

export function removeFormulaToken(tokens: FormulaToken[], index: number): FormulaToken[] {
  return tokens.filter((_, row) => row !== index)
}

export function updateFormulaToken(tokens: FormulaToken[], id: string, patch: Partial<FormulaToken>): FormulaToken[] {
  return tokens.map((token) => {
    if ('id' in token && token.id === id) {
      return { ...token, ...patch } as FormulaToken
    }
    if (token.kind === 'score') {
      return { ...token, inner: updateFormulaToken(token.inner, id, patch) }
    }
    return token
  })
}

export function newFormulaToken(module: FormulaModule, refs: FormulaRef[]): FormulaToken {
  if (module === 'ref') {
    return { kind: 'ref', id: nid('r'), ref: refs[0]?.value ?? '' }
  }
  if (module === 'num') {
    return { kind: 'num', id: nid('n'), value: '0' }
  }
  if (module === 'score') {
    return { kind: 'score', id: nid('s'), inner: emptyFormulaTokens(refs), window: '20' }
  }
  if (module === 'neg') {
    return { kind: 'neg' }
  }
  if (module === 'lparen' || module === 'rparen') {
    return { kind: module }
  }
  return { kind: 'op', op: module }
}

export function renameFormulaRefs(tokens: FormulaToken[], from: string, to: string): FormulaToken[] {
  if (!from || from === to) {
    return tokens
  }
  return tokens.map((token) => {
    if (token.kind === 'ref' && (token.ref === from || token.ref.startsWith(`${from}.`))) {
      return { ...token, ref: `${to}${token.ref.slice(from.length)}` }
    }
    if (token.kind === 'score') {
      return { ...token, inner: renameFormulaRefs(token.inner, from, to) }
    }
    return token
  })
}

function serialize(tokens: FormulaToken[]): string {
  return tokens
    .map((token) => {
      if (token.kind === 'ref') {
        return token.ref
      }
      if (token.kind === 'num') {
        return token.value.trim()
      }
      if (token.kind === 'op') {
        return ` ${token.op} `
      }
      if (token.kind === 'neg') {
        return '-'
      }
      if (token.kind === 'lparen') {
        return '('
      }
      if (token.kind === 'rparen') {
        return ')'
      }
      return `score(${serialize(token.inner)}, ${token.window.trim()})`
    })
    .join('')
    .replace(/\s+/g, ' ')
}

function indicatorIdOf(ref: string): string {
  const dot = ref.indexOf('.')
  return dot < 0 ? ref : ref.slice(0, dot)
}

function formulaSuffix(ref: string): string {
  const dot = ref.indexOf('.')
  return dot < 0 ? '' : ref.slice(dot)
}

function aliasAt(index: number): string {
  if (index < 26) {
    return String.fromCharCode(97 + index)
  }
  return `v${index + 1}`
}

function mapFormulaRefs(tokens: FormulaToken[], map: (ref: string) => string): FormulaToken[] {
  return tokens.map((token) => {
    if (token.kind === 'ref') {
      return { ...token, ref: map(token.ref) }
    }
    if (token.kind === 'score') {
      return { ...token, inner: mapFormulaRefs(token.inner, map) }
    }
    return token
  })
}

function refsUsed(tokens: FormulaToken[]): string[] {
  return tokens.flatMap((token) => {
    if (token.kind === 'ref') {
      return [token.ref]
    }
    if (token.kind === 'score') {
      return refsUsed(token.inner)
    }
    return []
  })
}

function windowsValid(tokens: FormulaToken[]): boolean {
  return tokens.every((token) => {
    if (token.kind !== 'score') {
      return true
    }
    return /^\d+$/.test(token.window.trim()) && Number(token.window) >= 2 && windowsValid(token.inner)
  })
}

function numbersValid(tokens: FormulaToken[]): boolean {
  return tokens.every((token) => {
    if (token.kind === 'num') {
      return token.value.trim() !== '' && Number.isFinite(Number(token.value))
    }
    if (token.kind === 'score') {
      return numbersValid(token.inner)
    }
    return true
  })
}

type Ast =
  | { t: 'ref'; name: string }
  | { t: 'num'; value: string }
  | { t: 'neg'; inner: Ast }
  | { t: 'bin'; op: '+' | '-' | '*' | '/'; left: Ast; right: Ast }
  | { t: 'score'; inner: Ast; window: string }

export function parseFormula(text: string): FormulaToken[] | null {
  try {
    const parser = new Parser(text)
    const ast = parser.parse()
    return emit(ast, 0)
  } catch {
    return null
  }
}

function emit(ast: Ast, parentPrec: number): FormulaToken[] {
  if (ast.t === 'ref') {
    return [{ kind: 'ref', id: nid('r'), ref: ast.name }]
  }
  if (ast.t === 'num') {
    return [{ kind: 'num', id: nid('n'), value: ast.value }]
  }
  if (ast.t === 'neg') {
    return [{ kind: 'neg' }, ...wrap(ast.inner, 3)]
  }
  if (ast.t === 'score') {
    return [{ kind: 'score', id: nid('s'), inner: emit(ast.inner, 0), window: ast.window }]
  }
  const prec = ast.op === '+' || ast.op === '-' ? 1 : 2
  const body: FormulaToken[] = [...wrap(ast.left, prec), { kind: 'op', op: ast.op }, ...wrap(ast.right, prec + 0.1)]
  if (prec < parentPrec) {
    return [{ kind: 'lparen' }, ...body, { kind: 'rparen' }]
  }
  return body
}

function wrap(ast: Ast, parentPrec: number): FormulaToken[] {
  return emit(ast, parentPrec)
}

class Parser {
  private pos = 0
  private readonly text: string

  constructor(text: string) {
    this.text = text
  }

  parse(): Ast {
    const node = this.expression()
    this.skip()
    if (this.pos !== this.text.length) {
      throw new Error('invalid')
    }
    return node
  }

  private expression(): Ast {
    let left = this.term()
    while (true) {
      this.skip()
      if (this.match('+')) {
        left = { t: 'bin', op: '+', left, right: this.term() }
      } else if (this.match('-')) {
        left = { t: 'bin', op: '-', left, right: this.term() }
      } else {
        return left
      }
    }
  }

  private term(): Ast {
    let left = this.factor()
    while (true) {
      this.skip()
      if (this.match('*')) {
        left = { t: 'bin', op: '*', left, right: this.factor() }
      } else if (this.match('/')) {
        left = { t: 'bin', op: '/', left, right: this.factor() }
      } else {
        return left
      }
    }
  }

  private factor(): Ast {
    this.skip()
    if (this.match('-')) {
      return { t: 'neg', inner: this.factor() }
    }
    if (this.match('(')) {
      const inner = this.expression()
      this.skip()
      if (!this.match(')')) {
        throw new Error('invalid')
      }
      return inner
    }
    if (this.pos < this.text.length && (/\d/.test(this.text[this.pos]) || this.text[this.pos] === '.')) {
      return this.number()
    }
    const name = this.identifier()
    this.skip()
    if (name === 'score' && this.match('(')) {
      const inner = this.expression()
      this.skip()
      if (!this.match(',')) {
        throw new Error('invalid')
      }
      this.skip()
      const window = this.window()
      this.skip()
      if (!this.match(')')) {
        throw new Error('invalid')
      }
      return { t: 'score', inner, window }
    }
    return { t: 'ref', name }
  }

  private number(): Ast {
    const start = this.pos
    while (this.pos < this.text.length && (/[\d.]/.test(this.text[this.pos]))) {
      this.pos += 1
    }
    const value = this.text.slice(start, this.pos)
    if (!Number.isFinite(Number(value))) {
      throw new Error('invalid')
    }
    return { t: 'num', value }
  }

  private window(): string {
    const start = this.pos
    while (this.pos < this.text.length && /\d/.test(this.text[this.pos])) {
      this.pos += 1
    }
    if (start === this.pos) {
      throw new Error('invalid')
    }
    const window = this.text.slice(start, this.pos)
    if (Number(window) < 2) {
      throw new Error('invalid')
    }
    return window
  }

  private identifier(): string {
    this.skip()
    const start = this.pos
    if (this.pos >= this.text.length || !/[A-Za-z]/.test(this.text[this.pos])) {
      throw new Error('invalid')
    }
    this.pos += 1
    while (this.pos < this.text.length && /[A-Za-z0-9_.]/.test(this.text[this.pos])) {
      this.pos += 1
    }
    return this.text.slice(start, this.pos)
  }

  private skip() {
    while (this.pos < this.text.length && /\s/.test(this.text[this.pos])) {
      this.pos += 1
    }
  }

  private match(expected: string): boolean {
    if (this.text.startsWith(expected, this.pos)) {
      this.pos += expected.length
      return true
    }
    return false
  }
}
