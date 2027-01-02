import { useEffect, useState, useSyncExternalStore } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom'
import { checkSession } from './api'
import { isLoggedIn, subscribeAuth } from './auth'
import { AppShell } from './components/AppShell'
import { LoginPage } from './pages/LoginPage'
import { BacktestPage } from './pages/BacktestPage'
import { PaperDetailPage } from './pages/PaperDetailPage'
import { PaperListPage } from './pages/PaperListPage'
import { PaperNewPage } from './pages/PaperNewPage'
import { MarketPage } from './pages/MarketPage'
import { StrategyDetailPage } from './pages/StrategyDetailPage'
import { StrategyEditPage } from './pages/StrategyEditPage'
import { StrategyListPage } from './pages/StrategyListPage'
import { ReportDetailPage } from './pages/ReportDetailPage'
import { ReportListPage } from './pages/ReportListPage'
import { FeeTemplatesPage } from './pages/FeeTemplatesPage'
import { FeeTemplateEditPage } from './pages/FeeTemplateEditPage'
import { LivePage } from './pages/LivePage'
import { IndicatorDetailPage } from './pages/IndicatorDetailPage'
import { IndicatorEditPage } from './pages/IndicatorEditPage'
import { IndicatorListPage } from './pages/IndicatorListPage'
import { ConfigHubPage } from './pages/ConfigHubPage'
import { SymbolAdminPage } from './pages/SymbolAdminPage'
import { SymbolEditPage } from './pages/SymbolEditPage'

function BacktestRedirect() {
  const [params] = useSearchParams()
  const strategy = params.get('strategy')
  return <Navigate to={strategy ? `/backtests/new?strategy=${encodeURIComponent(strategy)}` : '/backtests/new'} replace />
}

function StrategyBacktestRedirect() {
  const { id } = useParams()
  return <Navigate to={id ? `/backtests/new?strategy=${encodeURIComponent(id)}` : '/backtests/new'} replace />
}

function ReportRedirect() {
  const { id } = useParams()
  return <Navigate to={id ? `/backtests/${encodeURIComponent(id)}` : '/backtests'} replace />
}

function App() {
  const loggedIn = useSyncExternalStore(subscribeAuth, isLoggedIn)
  const [ready, setReady] = useState(!loggedIn)

  useEffect(() => {
    if (!loggedIn) {
      setReady(true)
      return
    }
    let cancelled = false
    checkSession().finally(() => {
      if (!cancelled) {
        setReady(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [loggedIn])

  if (!ready) {
    return null
  }
  if (!loggedIn) {
    return <LoginPage />
  }
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<MarketPage />} />
          <Route path="/indicators" element={<IndicatorListPage />} />
          <Route path="/indicators/new" element={<IndicatorEditPage key="new" />} />
          <Route path="/indicators/:id" element={<IndicatorDetailPage />} />
          <Route path="/indicators/:id/edit" element={<IndicatorEditPage />} />
          <Route path="/backtests" element={<ReportListPage />} />
          <Route path="/config" element={<ConfigHubPage />} />
          <Route path="/fees" element={<FeeTemplatesPage />} />
          <Route path="/fees/new" element={<FeeTemplateEditPage key="new" />} />
          <Route path="/fees/:id/edit" element={<FeeTemplateEditPage />} />
          <Route path="/symbols" element={<SymbolAdminPage />} />
          <Route path="/symbols/new" element={<SymbolEditPage key="new" />} />
          <Route path="/symbols/:symbol/edit" element={<SymbolEditPage />} />
          <Route path="/backtests/new" element={<BacktestPage />} />
          <Route path="/backtests/:id" element={<ReportDetailPage />} />
          <Route path="/reports" element={<ReportRedirect />} />
          <Route path="/reports/:id" element={<ReportRedirect />} />
          <Route path="/paper" element={<PaperListPage />} />
          <Route path="/paper/new" element={<PaperNewPage />} />
          <Route path="/paper/:id" element={<PaperDetailPage />} />
          <Route path="/live" element={<LivePage />} />
          <Route path="/strategies" element={<StrategyListPage />} />
          <Route path="/strategies/new" element={<StrategyEditPage key="new" />} />
          <Route path="/strategies/:id" element={<StrategyDetailPage />} />
          <Route path="/strategies/:id/edit" element={<StrategyEditPage />} />
          <Route path="/strategies/:id/backtest" element={<StrategyBacktestRedirect />} />
          <Route path="/backtest" element={<BacktestRedirect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
