import { createContext, useContext, useEffect, useMemo, useState, type DependencyList, type ReactNode } from 'react'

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
  mobileShowContent: boolean
  setMobileShowContent: (value: boolean) => void
}

const SideMenuContext = createContext<SideMenuState | null>(null)

export function SideMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<SideMenuModel | null>(null)
  const [mobileShowContent, setMobileShowContent] = useState(true)
  const value = useMemo(
    () => ({ menu, setMenu, mobileShowContent, setMobileShowContent }),
    [menu, mobileShowContent],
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
  useEffect(() => {
    setMenu(menu)
    return () => setMenu(null)
    // Pages pass the values that should rebuild the menu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export function useMobileContent(show: boolean) {
  const { setMobileShowContent } = useSideMenuState()
  useEffect(() => {
    setMobileShowContent(show)
    return () => setMobileShowContent(true)
  }, [setMobileShowContent, show])
}
