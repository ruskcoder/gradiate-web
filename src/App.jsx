import React, { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useMatch } from 'react-router-dom';
import './App.css';
import './assets/css/main.css';
import { ThemeProvider } from '@/components/theme-provider';
import MainLayout from '@/components/layout/MainLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import CalendarPage from './pages/Calendar';
import Grades from './pages/grades/Grades';
import Settings from './pages/Settings';
import Attendance from './pages/academics/Attendance';
import Schedules from './pages/academics/Schedules';
import Transcripts from './pages/academics/Transcripts';
import ReportCard from './pages/academics/ReportCard';
import ProgressReport from './pages/academics/ProgressReport';
import Teachers from './pages/academics/Teachers';
import ScheduleEditor from './pages/academics/ScheduleEditor';
import FinalExamCalculator from './pages/calculators/FinalExam';
import GPARankCalculator from './pages/calculators/GPA-Rank';
import MissingWork from './pages/statistics/MissingWork';
import { PinGate } from '@/components/custom/pin-gate';
import { useStore } from '@/lib/store';
import { accountKey, useCurrentUser, homePath } from '@/lib/store';
import { migrateBellSchedules, BELL_SCHEDULES_VERSION } from '@/lib/bell-schedules';
import { toast } from "sonner"
import { Toaster } from '@/components/ui/sonner';
import { API_URL, supportsPage } from '@/lib/constants';
import { Megaphone } from 'lucide-react';
import { applyColorTheme, applyThemeVars } from '@/lib/apply-color-theme';
import { themeFromSeed, wallpaperSeedFor } from '@/lib/wallpaper-theme';

// eslint-disable-next-line react-refresh/only-export-components
export async function showWebNotificationsForUser(currentUser, loggingIn = false) {
  if (!currentUser) return

  try {
    const resp = await fetch(`${API_URL}web-notifications`)
    if (!resp.ok) return
    const body = await resp.json()
    const items = Array.isArray(body?.data) ? body.data : []
    const lastLoginDate = currentUser?.lastLogin ? new Date(currentUser.lastLogin) : null

    for (const it of items) {
      const created = it?.created_at ? new Date(it.created_at) : null
      if (!created) continue
      if ((lastLoginDate == null || created > lastLoginDate) && (loggingIn === !!it.show_on_login)) {
        try {
          toast(it.title || "New Notification", {
            duration: 7000,
            position: 'top-right',
            description: it.notification || 'Unable to load notification content.',
            icon: <div className="w-8 h-8 bg-primary flex items-center justify-center rounded-lg">
              <Megaphone className='w-5 h-5 text-primary-foreground' />
            </div>,
            closeButton: true,
          })
        } catch (_e) {
          // ignore toast errors
        }
      }
    }

    try {
      const { currentUser: activeUser, changeUserData } = useStore.getState()
      const active = activeUser()
      if (active && accountKey(active) === accountKey(currentUser)) {
        changeUserData('lastLogin', new Date().toISOString())
      }
    } catch (e) {
      console.error(e);
    }
  } catch (e) {
    console.error(e);
  }
}

function ProtectedRoute({ children }) {
  const { pathname } = useLocation();
  const currentUserIndex = useStore((state) => state.currentUserIndex);
  const users = useStore((state) => state.users);
  const notLogged = currentUserIndex === -1 || users.length === 0;

  if (notLogged) {
    return <Navigate to="/login" replace />;
  }

  // A bookmark, or the page open while switching accounts, can point at
  // something this account's platform doesn't have.
  const user = users[currentUserIndex];
  if (!supportsPage(user?.platform, pathname)) {
    return <Navigate to={homePath(user)} replace />;
  }

  return <MainLayout>{children}</MainLayout>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

function AppContent() {
  // The login page has its own fixed light look, whatever the account's theme.
  const onLogin = !!useMatch('/login');
  const currentUserIndex = useStore((state) => state.currentUserIndex);
  const users = useStore((state) => state.users);
  const currentUser = useCurrentUser();
  const notLogged = currentUserIndex === -1 || users.length === 0;
  const [isDarkMode, setIsDarkMode] = React.useState(false)

  useEffect(() => {
    if (!currentUser) return;

    try {
      showWebNotificationsForUser(currentUser);
    } catch (_e) {
      // 
    }
  }, []);

  // Apply this year's built-in bell schedules once per account.
  useEffect(() => {
    const next = migrateBellSchedules(currentUser);
    if (!next) return;
    const { changeUserData } = useStore.getState();
    changeUserData('bellSchedules', next);
    changeUserData('bellSchedulesVersion', BELL_SCHEDULES_VERSION);
  }, [currentUser?.username, currentUser?.bellSchedulesVersion]);

  // In glass with a wallpaper, the colours come from the wallpaper; otherwise
  // from the chosen colour theme.
  const wallpaperSeed = wallpaperSeedFor(currentUser);
  useEffect(() => {
    if (onLogin) {
      applyThemeVars({});
      return;
    }
    if (wallpaperSeed) {
      applyThemeVars(themeFromSeed(wallpaperSeed));
      return;
    }
    if (!currentUser?.colorTheme) return;

    applyColorTheme(currentUser.colorTheme).catch(() => {});

  }, [currentUser?.colorTheme, isDarkMode, wallpaperSeed, onLogin]);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark')
    setIsDarkMode(isDark)

    const observer = new MutationObserver(() => {
      const isDark = document.documentElement.classList.contains('dark')
      setIsDarkMode(isDark)
    })
    
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    
    return () => observer.disconnect()
  }, [])

  return (
    <ThemeProvider defaultTheme="light" storageKey="gradiate-theme" forcedTheme={onLogin ? "light" : undefined}>
      <Routes>
        <Route path="/" element={notLogged ? <Navigate to="/login" replace /> : <Navigate to={homePath(currentUser)} replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/grades" element={<ProtectedRoute><Grades /></ProtectedRoute>} />
        <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
        <Route path="/grades/whatif" element={<ProtectedRoute><Grades /></ProtectedRoute>} />
        <Route path="/statistics/history" element={<ProtectedRoute><Grades /></ProtectedRoute>} />
        <Route path="/statistics/timeline" element={<ProtectedRoute><Grades /></ProtectedRoute>} />
        <Route path="/statistics/timetravel" element={<ProtectedRoute><Grades /></ProtectedRoute>} />
        <Route path="/statistics/impacts" element={<ProtectedRoute><Grades /></ProtectedRoute>} />
        <Route path="/statistics/missing" element={<ProtectedRoute><MissingWork /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/academics/attendance" element={<ProtectedRoute><Attendance /></ProtectedRoute>} />
        <Route path="/academics/schedules" element={<ProtectedRoute><Schedules /></ProtectedRoute>} />
        <Route path="/academics/transcripts" element={<ProtectedRoute><PinGate title="Transcripts"><Transcripts /></PinGate></ProtectedRoute>} />
        <Route path="/academics/report-card" element={<ProtectedRoute><ReportCard /></ProtectedRoute>} />
        <Route path="/academics/progress-report" element={<ProtectedRoute><ProgressReport /></ProtectedRoute>} />
        <Route path="/academics/teachers" element={<ProtectedRoute><Teachers /></ProtectedRoute>} />
        <Route path="/academics/schedule-editor" element={<ProtectedRoute><ScheduleEditor /></ProtectedRoute>} />
        <Route path="/calculators/final-exam" element={<ProtectedRoute><FinalExamCalculator /></ProtectedRoute>} />
        <Route path="/calculators/gpa-rank" element={<ProtectedRoute><PinGate title="GPA & Rank"><GPARankCalculator /></PinGate></ProtectedRoute>} />
        <Route path="*" element={<div className="p-6">Not Found</div>} />
      </Routes>
      <Toaster theme={isDarkMode ? "dark" : "light"} />
    </ThemeProvider>
  );
}
