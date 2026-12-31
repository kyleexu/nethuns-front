import type { ConditionDraft } from './strategyDraft'
import type { RuleSpec } from './types'

export type ExprToken =
  | { kind: 'cond'; id: string; rule: ConditionDraft }
  | { kind: 'and' }
  | { kind: 'or' }
  | { kind: 'lparen' }
  | { kind: 'rparen' }

export type ExprModule = 'lparen' | 'rparen' | 'and' | 'or'

let nextCondId = 1

export function condToken(rule: ConditionDraft): ExprToken {
  const id = `c${nextCondId}`
  nextCondId += 1
  return { kind: 'cond', id, rule }
}

export function singleExpr(rule: ConditionDraft): ExprToken[] {
  return [condToken(rule)]
}

export function tokensFromSpec(spec: RuleSpec | null | undefined, fallback: ConditionDraft): ExprToken[] {
  if (!spec) {
    return singleExpr(fallback)
  }
  const tokens = emit(spec, 0)
  return tokens.length ? tokens : singleExpr(fallback)
}

export function specFromTokens(tokens: ExprToken[]): RuleSpec {
  const parser = new Parser(tokens)
  const spec = parser.parseOr()
  if (!parser.done()) {
    throw new Error('invalid expression')
  }
  return spec
}

export function exprValid(tokens: ExprToken[]): boolean {
  try {
    specFromTokens(tokens)
    return tokens.some((token) => token.kind === 'cond')
  } catch {
    return false
  }
}

export function appendOperator(tokens: ExprToken[], op: 'and' | 'or', rule: ConditionDraft): ExprToken[] {
  const next = [...tokens, { kind: op } as ExprToken, condToken(rule)]
  return exprValid(next) ? next : tokens
}

export function insertOperatorAt(tokens: ExprToken[], index: number, op: 'and' | 'or', rule: ConditionDraft): ExprToken[] {
  const next = [...tokens.slice(0, index), { kind: op } as ExprToken, condToken(rule), ...tokens.slice(index)]
  return exprValid(next) ? next : tokens
}

export function wrapLastAtom(tokens: ExprToken[]): ExprToken[] {
  const end = tokens.length
  let start = end - 1
  if (start < 0) {
    return tokens
  }
  if (tokens[start].kind === 'rparen') {
    let depth = 0
    for (let i = start; i >= 0; i -= 1) {
      if (tokens[i].kind === 'rparen') depth += 1
      if (tokens[i].kind === 'lparen') depth -= 1
      if (depth === 0) {
        start = i
        break
      }
    }
  } else if (tokens[start].kind !== 'cond') {
    return tokens
  }
  const next = [...tokens.slice(0, start), { kind: 'lparen' } as ExprToken, ...tokens.slice(start, end), { kind: 'rparen' } as ExprToken]
  return exprValid(next) ? next : tokens
}

export function dropModule(tokens: ExprToken[], gap: number, module: ExprModule, rule: ConditionDraft): ExprToken[] {
  if (module === 'and' || module === 'or') {
    return insertOperatorAt(tokens, gap, module, rule)
  }
  if (module === 'lparen') {
    return dropOpen(tokens, gap)
  }
  return dropClose(tokens, gap)
}

export function moveParen(tokens: ExprToken[], from: number, gap: number): ExprToken[] {
  const token = tokens[from]
  if (!token || (token.kind !== 'lparen' && token.kind !== 'rparen')) {
    return tokens
  }
  const without = tokens.filter((_, index) => index !== from)
  const target = gap > from ? gap - 1 : gap
  const next = [...without.slice(0, target), token, ...without.slice(target)]
  return exprValid(next) ? next : tokens
}

export function removeCondition(tokens: ExprToken[], id: string): ExprToken[] {
  const index = tokens.findIndex((token) => token.kind === 'cond' && token.id === id)
  if (index < 0) {
    return tokens
  }
  const conditions = tokens.filter((token) => token.kind === 'cond')
  if (conditions.length <= 1) {
    return tokens
  }
  let start = index
  let end = index + 1
  if (tokens[index - 1]?.kind === 'and' || tokens[index - 1]?.kind === 'or') {
    start = index - 1
  } else if (tokens[index + 1]?.kind === 'and' || tokens[index + 1]?.kind === 'or') {
    end = index + 2
  }
  const next = cleanup([...tokens.slice(0, start), ...tokens.slice(end)])
  return exprValid(next) ? next : tokens
}

export function removeParenPair(tokens: ExprToken[], index: number): ExprToken[] {
  const token = tokens[index]
  if (!token || (token.kind !== 'lparen' && token.kind !== 'rparen')) {
    return tokens
  }
  const match = matchingParen(tokens, index)
  if (match < 0) {
    return tokens
  }
  const drop = new Set([index, match])
  const next = cleanup(tokens.filter((_, tokenIndex) => !drop.has(tokenIndex)))
  return exprValid(next) ? next : tokens
}

export function updateCondition(tokens: ExprToken[], id: string, patch: Partial<ConditionDraft>): ExprToken[] {
  return tokens.map((token) => (token.kind === 'cond' && token.id === id ? { ...token, rule: { ...token.rule, ...patch } } : token))
}

export function mapConditions(tokens: ExprToken[], fix: (rule: ConditionDraft) => ConditionDraft): ExprToken[] {
  return tokens.map((token) => (token.kind === 'cond' ? { ...token, rule: fix(token.rule) } : token))
}

export function conditionsOf(tokens: ExprToken[]): ConditionDraft[] {
  return tokens.flatMap((token) => (token.kind === 'cond' ? [token.rule] : []))
}

function dropOpen(tokens: ExprToken[], gap: number): ExprToken[] {
  const inserted = [...tokens.slice(0, gap), { kind: 'lparen' } as ExprToken, ...tokens.slice(gap)]
  for (let close = inserted.length; close >= gap + 1; close -= 1) {
    const next = [...inserted.slice(0, close), { kind: 'rparen' } as ExprToken, ...inserted.slice(close)]
    if (exprValid(next)) {
      return next
    }
  }
  return tokens
}

function dropClose(tokens: ExprToken[], gap: number): ExprToken[] {
  const next = [...tokens.slice(0, gap), { kind: 'rparen' } as ExprToken, ...tokens.slice(gap)]
  return exprValid(next) ? next : tokens
}

function matchingParen(tokens: ExprToken[], index: number): number {
  const token = tokens[index]
  if (token?.kind === 'lparen') {
    let depth = 0
    for (let i = index; i < tokens.length; i += 1) {
      if (tokens[i].kind === 'lparen') depth += 1
      if (tokens[i].kind === 'rparen') depth -= 1
      if (depth === 0) {
        return i
      }
    }
  }
  if (token?.kind === 'rparen') {
    let depth = 0
    for (let i = index; i >= 0; i -= 1) {
      if (tokens[i].kind === 'rparen') depth += 1
      if (tokens[i].kind === 'lparen') depth -= 1
      if (depth === 0) {
        return i
      }
    }
  }
  return -1
}

function cleanup(tokens: ExprToken[]): ExprToken[] {
  let next = tokens
  let changed = true
  while (changed) {
    changed = false
    const stripped = stripEmptyParens(next)
    if (stripped.length !== next.length) {
      next = stripped
      changed = true
    }
    if (next[0]?.kind === 'and' || next[0]?.kind === 'or') {
      next = next.slice(1)
      changed = true
    }
    const last = next[next.length - 1]
    if (last?.kind === 'and' || last?.kind === 'or') {
      next = next.slice(0, -1)
      changed = true
    }
  }
  return next
}

function stripEmptyParens(tokens: ExprToken[]): ExprToken[] {
  const next: ExprToken[] = []
  for (const token of tokens) {
    const prev = next[next.length - 1]
    if (token.kind === 'rparen' && prev?.kind === 'lparen') {
      next.pop()
      continue
    }
    next.push(token)
  }
  return next
}

function emit(spec: RuleSpec, parentPrec: number): ExprToken[] {
  const op = (spec.op ?? '').toLowerCase()
  if ((op === 'all' || op === 'and' || op === 'any' || op === 'or') && spec.rules?.length) {
    const kind = op === 'any' || op === 'or' ? 'or' : 'and'
    const prec = kind === 'or' ? 1 : 2
    const tokens: ExprToken[] = []
    spec.rules.forEach((child, index) => {
      if (index > 0) {
        tokens.push({ kind })
      }
      tokens.push(...emit(child, prec))
    })
    if (prec < parentPrec) {
      return [{ kind: 'lparen' }, ...tokens, { kind: 'rparen' }]
    }
    return tokens
  }
  if (spec.type) {
    return [condToken(fromRule(spec))]
  }
  return []
}

function fromRule(spec: RuleSpec): ConditionDraft {
  const right = spec.right
  const rightIsRef = typeof right === 'string' && Number.isNaN(Number(right))
  return {
    type: spec.type ?? 'gt',
    left: spec.left == null ? 'close' : String(spec.left),
    rightKind: rightIsRef ? 'ref' : 'value',
    rightRef: rightIsRef ? String(right) : 'close',
    rightValue: right == null || rightIsRef ? '0' : String(right),
  }
}

class Parser {
  private index = 0
  private readonly tokens: ExprToken[]

  constructor(tokens: ExprToken[]) {
    this.tokens = tokens
  }

  done() {
    return this.index >= this.tokens.length
  }

  parseOr(): RuleSpec {
    const rules = [this.parseAnd()]
    while (this.peek()?.kind === 'or') {
      this.index += 1
      rules.push(this.parseAnd())
    }
    return rules.length === 1 ? rules[0] : { op: 'any', rules }
  }

  private parseAnd(): RuleSpec {
    const rules = [this.parseAtom()]
    while (this.peek()?.kind === 'and') {
      this.index += 1
      rules.push(this.parseAtom())
    }
    return rules.length === 1 ? rules[0] : { op: 'all', rules }
  }

  private parseAtom(): RuleSpec {
    const token = this.peek()
    if (!token) {
      throw new Error('expected condition')
    }
    if (token.kind === 'lparen') {
      this.index += 1
      const inner = this.parseOr()
      if (this.peek()?.kind !== 'rparen') {
        throw new Error('expected )')
      }
      this.index += 1
      return inner
    }
    if (token.kind === 'cond') {
      this.index += 1
      return leaf(token.rule)
    }
    throw new Error('expected condition')
  }

  private peek() {
    return this.tokens[this.index]
  }
}

function leaf(rule: ConditionDraft): RuleSpec {
  const spec: RuleSpec = { type: rule.type, left: rule.left }
  if (rule.type !== 'rising' && rule.type !== 'falling') {
    spec.right = rule.rightKind === 'ref' ? rule.rightRef : Number(rule.rightValue)
  }
  return spec
}
