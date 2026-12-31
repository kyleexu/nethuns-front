import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { BacktestPage } from './pages/BacktestPage'
import { PaperPage } from './pages/PaperPage'
import { MarketPage } from './pages/MarketPage'
import { StrategyDetailPage } from './pages/StrategyDetailPage'
import { StrategyEditPage } from './pages/StrategyEditPage'
import { StrategyListPage } from './pages/StrategyListPage'
import { ReportDetailPage } from './pages/ReportDetailPage'
import { ReportListPage } from './pages/ReportListPage'

function BacktestRedirect() {
  const [params] = useSearchParams()
  const strategy = params.get('strategy')
  return <Navigate to={strategy ? `/strategies/${encodeURIComponent(strategy)}/backtest` : '/strategies'} replace />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<MarketPage />} />
          <Route path="/reports" element={<ReportListPage />} />
          <Route path="/reports/:id" element={<ReportDetailPage />} />
          <Route path="/paper" element={<PaperPage />} />
          <Route path="/strategies" element={<StrategyListPage />} />
          <Route path="/strategies/new" element={<StrategyEditPage key="new" />} />
          <Route path="/strategies/:id" element={<StrategyDetailPage />} />
          <Route path="/strategies/:id/edit" element={<StrategyEditPage />} />
          <Route path="/strategies/:id/backtest" element={<BacktestPage />} />
          <Route path="/backtest" element={<BacktestRedirect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
