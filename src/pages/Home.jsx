import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase, getUserId, todayStr, formatDateLabel, offsetDate } from '../lib/supabase'
import TabBar from '../components/TabBar'

export default function Home({ profile, date, setDate }) {
  const navigate = useNavigate()
  const userId = getUserId()
  const [totalIn, setTotalIn]   = useState(0)
  const [totalOut, setTotalOut] = useState(0)

  useEffect(() => { fetchTotals() }, [date])

  async function fetchTotals() {
    const [foodRes, actRes, gymRes] = await Promise.all([
      supabase.from('food_logs').select('calories').eq('user_id', userId).eq('date', date),
      supabase.from('activity_logs').select('step_calories').eq('user_id', userId).eq('date', date).maybeSingle(),
      supabase.from('gym_sessions').select('calories_burned').eq('user_id', userId).eq('date', date)
    ])
    const calories = (foodRes.data ?? []).reduce((s, f) => s + f.calories, 0)
    const stepCals = actRes.data?.step_calories ?? 0
    const gymCals  = (gymRes.data ?? []).reduce((s, g) => s + g.calories_burned, 0)
    setTotalIn(calories)
    setTotalOut(profile.bmr + stepCals + gymCals)
  }

  const difference = totalOut - totalIn
  const isToday    = date === todayStr()

  const diffColor = difference > 0 ? '#16a34a' : difference < 0 ? '#ea580c' : '#9ca3af'
  const diffBg    = difference > 0 ? '#dcfce7' : difference < 0 ? '#ffedd5' : '#f3f4f6'
  const diffLabel = difference > 0 ? 'kcal deficit' : difference < 0 ? 'kcal surplus' : 'balanced'

  return (
    <div className="app-screen">
      <div style={{
        height: 'calc(100dvh - 76px)',
        display: 'flex', flexDirection: 'column',
        justifyContent: 'center',
        padding: '0 24px 24px'
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-1.5px' }}>
            <span style={{ color: '#16a34a' }}>IN</span>
            <span style={{ color: '#d1d5db' }}>&</span>
            <span style={{ color: '#ea580c' }}>OUT</span>
          </div>
        </div>

        {/* Date nav */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 44 }}>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setDate(d => offsetDate(d, -1))}>
            <ChevronLeft size={18} />
          </button>
          <span style={{ fontWeight: 700, fontSize: 16, minWidth: 88, textAlign: 'center' }}>
            {formatDateLabel(date)}
          </span>
          <button className="btn btn-ghost btn-icon btn-sm"
            onClick={() => setDate(d => offsetDate(d, 1))}
            disabled={isToday} style={{ opacity: isToday ? 0.25 : 1 }}>
            <ChevronRight size={18} />
          </button>
        </div>

        {/* IN and OUT numbers */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
          {/* IN — navigate to food log */}
          <button
            onClick={() => navigate('/in')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0 }}
          >
            <div style={{ fontSize: 56, fontWeight: 800, color: '#16a34a', lineHeight: 1, letterSpacing: '-2.5px' }}>
              {totalIn.toLocaleString()}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', marginTop: 7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Calories IN →
            </div>
          </button>

          {/* OUT — navigate to activity log */}
          <button
            onClick={() => navigate('/out')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'right', padding: 0 }}
          >
            <div style={{ fontSize: 56, fontWeight: 800, color: '#ea580c', lineHeight: 1, letterSpacing: '-2.5px' }}>
              {totalOut.toLocaleString()}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#ea580c', marginTop: 7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              ← Calories OUT
            </div>
          </button>
        </div>

        {/* Difference — navigate to dashboard */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            onClick={() => navigate('/dashboard')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            <div style={{ background: diffBg, borderRadius: 18, padding: '14px 28px', textAlign: 'center' }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: diffColor, lineHeight: 1, letterSpacing: '-1.5px' }}>
                {Math.abs(difference).toLocaleString()}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: diffColor, marginTop: 5, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {diffLabel} →
              </div>
            </div>
          </button>
        </div>
      </div>

      <TabBar active="home" />
    </div>
  )
}
