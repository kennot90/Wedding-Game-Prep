import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CrashScreen } from './CrashScreen'
import { LangProvider } from './lang'
import { AdminPage } from './pages/admin/AdminPage'
import { NotFound } from './pages/NotFound'
import { PlayPage } from './pages/play/PlayPage'
import { ScreenPage } from './pages/screen/ScreenPage'
import { SeatPage } from './pages/seat/SeatPage'

// Guests land on /play. /screen (projector) and /admin (host) are reachable by URL only.
export function App() {
  return (
    <CrashScreen>
      <LangProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route index element={<Navigate to="/play" replace />} />
            <Route path="play" element={<PlayPage />} />
            <Route path="screen" element={<ScreenPage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="try.html" element={<Navigate to="/admin#quiz" replace />} />
            <Route path="seat" element={<SeatPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </LangProvider>
    </CrashScreen>
  )
}
