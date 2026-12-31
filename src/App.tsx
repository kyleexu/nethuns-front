import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { BacktestPage } from './pages/BacktestPage'
import { MarketPage } from './pages/MarketPage'
import { StrategyPage } from './pages/StrategyPage'
import { ReportDetailPage } from './pages/ReportDetailPage'
import { ReportListPage } from './pages/ReportListPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<MarketPage />} />
          <Route path="/reports" element={<ReportListPage />} />
          <Route path="/reports/:id" element={<ReportDetailPage />} />
          <Route path="/strategies" element={<StrategyPage />} />
          <Route path="/backtest" element={<BacktestPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
