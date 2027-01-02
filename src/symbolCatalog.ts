import type { SymbolInfo } from './types'

let bySymbol = new Map<string, SymbolInfo>()

export function replaceSymbolCatalog(symbols: SymbolInfo[]) {
  bySymbol = new Map(symbols.map((item) => [item.symbol, item]))
}

export function lookupSymbol(symbol: string | null | undefined): SymbolInfo | undefined {
  if (!symbol) {
    return undefined
  }
  return bySymbol.get(symbol)
}

export function symbolDisplayName(symbol: string | null | undefined): string {
  const name = lookupSymbol(symbol)?.displayName?.trim()
  return name || ''
}