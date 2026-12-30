import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ReportDetailPage } from './pages/ReportDetailPage'
import { ReportListPage } from './pages/ReportListPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ReportListPage />} />
        <Route path="/reports/:id" element={<ReportDetailPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
