import { useLang } from './i18n'
import { createContext, useContext, useEffect, useMemo, useState, type DependencyList, type ReactNode } from 'react'
import type { Crumb } from './components/Breadcrumbs'

export type SideMenuItem = {
  key: string
  label: string
  code?: string
  hint?: string
  value?: string
  valueClass?: string
  group?: string
  active?: boolean
  to?: string
  onClick?: () => void
}

export type SideMenuModel = {
  title: string
  actionLabel?: string
  onAction?: () => void
  actionTo?: string
  searchable?: boolean
  items: SideMenuItem[]
  empty?: string
}

type SideMenuState = {
  menu: SideMenuModel | null
  setMenu: (menu: SideMenuModel | null) => void
  trail: Crumb[]
  setTrail: (trail: Crumb[]) => void
}


const SideMenuContext = createContext<SideMenuState | null>(null)

export function SideMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<SideMenuModel | null>(null)
  const [trail, setTrail] = useState<Crumb[]>([])
  const value = useMemo(
    () => ({ menu, setMenu, trail, setTrail }),
    [menu, trail],
  )
  return <SideMenuContext.Provider value={value}>{children}</SideMenuContext.Provider>
}

export function useSideMenuState(): SideMenuState {
  const value = useContext(SideMenuContext)
  if (!value) {
    throw new Error('SideMenuProvider is required')
  }
  return value
}

export function useSideMenu(menu: SideMenuModel | null, deps: DependencyList) {
  const { setMenu } = useSideMenuState()
  const lang = useLang()
  useEffect(() => {
    setMenu(menu)
    return () => setMenu(null)
    // Pages pass the values that should rebuild the menu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, lang])
}

export function useCrumbs(crumbs: Crumb[], deps: DependencyList) {
  const { setTrail } = useSideMenuState()
  const lang = useLang()
  useEffect(() => {
    setTrail(crumbs)
    return () => setTrail([])
    // Pages pass the values that should rebuild the trail.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, lang])
}
