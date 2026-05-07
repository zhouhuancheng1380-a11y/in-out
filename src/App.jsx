import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useState } from 'react'
import { todayStr } from './lib/supabase'
import Onboarding from './pages/Onboarding'
import Home from './pages/Home'
import In from './pages/In'
import Out from './pages/Out'
import Dashboard from './pages/Dashboard'

export default function App() {
  const [profile, setProfile] = useState(() => {
    const s = localStorage.getItem('in-out-profile')
    return s ? JSON.parse(s) : null
  })
  const [date, setDate] = useState(todayStr)

  const guard = (el) => profile ? el : <Navigate to="/onboarding" replace />

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={
          profile ? <Navigate to="/home" replace /> : <Navigate to="/onboarding" replace />
        } />
        <Route path="/onboarding" element={
          profile ? <Navigate to="/home" replace /> : <Onboarding onComplete={setProfile} />
        } />
        <Route path="/home"      element={guard(<Home      profile={profile} date={date} setDate={setDate} />)} />
        <Route path="/in"        element={guard(<In        profile={profile} date={date} setDate={setDate} />)} />
        <Route path="/out"       element={guard(<Out       profile={profile} date={date} setDate={setDate} />)} />
        <Route path="/dashboard" element={guard(<Dashboard profile={profile} />)} />
      </Routes>
    </BrowserRouter>
  )
}
