import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid, Cell, ReferenceLine
} from 'recharts'
import { Scale, TrendingDown, TrendingUp } from 'lucide-react'
import { supabase, getUserId, todayStr, offsetDate } from '../lib/supabase'
import TabBar from '../components/TabBar'

// ── Chart data builder ──────────────────────────────────────────────────────

function buildChartData({ key, rawData, profile, tab, today }) {
  const { foods, acts, gyms } = rawData

  const inByDate = {}
  foods.forEach(f => { inByDate[f.date] = (inByDate[f.date] || 0) + f.calories })

  const getOut = (date) => {
    const sc = acts.find(a => a.date === date)?.step_calories ?? 0
    const gc = gyms.filter(g => g.date === date).reduce((s, g) => s + g.calories_burned, 0)
    return profile.bmr + sc + gc
  }

  const getValue = (date) => {
    const ci = inByDate[date] || 0
    if (key === 'avgIn') return ci
    if (key === 'avgOut') return ci > 0 ? getOut(date) : 0
    if (key === 'avgBalance') return ci > 0 ? ci - getOut(date) : 0
    if (key === 'totalDays') return ci > 0 ? 1 : 0
    return 0
  }

  const avgNonZero = (vals) => {
    const nz = vals.filter(v => v !== 0)
    return nz.length ? Math.round(nz.reduce((s, v) => s + v, 0) / nz.length) : 0
  }

  if (tab === 'daily') {
    return Array.from({ length: 30 }, (_, i) => {
      const date = offsetDate(today, -(29 - i))
      const [y, m, d] = date.split('-').map(Number)
      const label = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      return { label, value: getValue(date) }
    })
  }

  if (tab === 'weekly') {
    return Array.from({ length: 12 }, (_, wi) => {
      const days = Array.from({ length: 7 }, (_, j) => offsetDate(today, -(11 - wi) * 7 - (6 - j)))
      const [y, m, d] = days[0].split('-').map(Number)
      const label = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      if (key === 'totalDays') return { label, value: days.filter(d => (inByDate[d] || 0) > 0).length }
      return { label, value: avgNonZero(days.map(d => getValue(d))) }
    })
  }

  if (tab === 'monthly') {
    return Array.from({ length: 12 }, (_, i) => {
      const base = new Date()
      base.setDate(1)
      base.setMonth(base.getMonth() - (11 - i))
      const year = base.getFullYear()
      const month = base.getMonth() + 1
      const prefix = `${year}-${String(month).padStart(2, '0')}`
      const label = base.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      const monthDates = Array.from({ length: 31 }, (_, j) => {
        const dd = new Date(year, month - 1, j + 1)
        if (dd.getMonth() !== month - 1) return null
        return `${prefix}-${String(j + 1).padStart(2, '0')}`
      }).filter(Boolean)
      if (key === 'totalDays') return { label, value: monthDates.filter(d => (inByDate[d] || 0) > 0).length }
      return { label, value: avgNonZero(monthDates.map(d => getValue(d))) }
    })
  }

  if (tab === 'yearly') {
    const years = [...new Set(foods.map(f => f.date.substring(0, 4)))].sort()
    if (!years.length) years.push(String(new Date().getFullYear()))
    return years.map(year => {
      const yearDates = Object.keys(inByDate).filter(d => d.startsWith(year))
      if (key === 'totalDays') return { label: year, value: yearDates.length }
      return { label: year, value: avgNonZero(yearDates.map(d => getValue(d))) }
    })
  }

  return []
}

// ── Chart modal ─────────────────────────────────────────────────────────────

const TABS = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' }
]

function ChartModal({ stat, rawData, profile, onClose }) {
  const today = todayStr()
  const [tab, setTab] = useState('daily')

  const chartData = useMemo(
    () => buildChartData({ key: stat.key, rawData, profile, tab, today }),
    [stat.key, rawData, profile, tab]
  )

  const isBalance = stat.key === 'avgBalance'
  const periodAvg = useMemo(() => {
    const vals = chartData.map(d => d.value).filter(v => v !== 0)
    return vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0
  }, [chartData])

  function ChartTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null
    const val = payload[0]?.value ?? 0
    return (
      <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <div style={{ color: '#6b7280', marginBottom: 2 }}>{label}</div>
        <div style={{ fontWeight: 700, color: isBalance ? (val < 0 ? '#ea580c' : '#16a34a') : stat.color }}>
          {stat.key === 'totalDays' ? `${val} days` : `${val.toLocaleString()} kcal`}
        </div>
      </div>
    )
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-sheet">
        <div className="modal-handle" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ fontWeight: 800, fontSize: 18 }}>{stat.label}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Done</button>
        </div>

        {/* Tab selector */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 16, overflowX: 'auto' }}>
          {TABS.map(t => (
            <button key={t.key}
              className={`btn btn-sm ${tab === t.key ? 'btn-green' : 'btn-ghost'}`}
              style={{ flexShrink: 0 }}
              onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>

        {chartData.some(d => d.value !== 0) ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} barSize={tab === 'daily' ? 8 : 18} margin={{ left: -10, right: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#9ca3af' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={38} domain={['auto', 'auto']} />
              {isBalance && <ReferenceLine y={0} stroke="#e5e7eb" strokeWidth={1.5} />}
              <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f9fafb' }} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={
                    isBalance
                      ? (entry.value < 0 ? '#f97316' : '#22c55e')
                      : stat.color
                  } />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="empty-state" style={{ height: 220, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <p className="text-sm">No data for this period yet</p>
          </div>
        )}

        {/* Period average summary */}
        <div style={{ textAlign: 'center', marginTop: 14, padding: '10px 16px', background: '#f9fafb', borderRadius: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4 }}>
            {tab === 'daily' ? '30-day' : tab === 'weekly' ? '12-week' : tab === 'monthly' ? '12-month' : 'All-time'} average
          </div>
          <div style={{ fontSize: 24, fontWeight: 800, color: isBalance ? (periodAvg < 0 ? '#ea580c' : '#16a34a') : stat.color }}>
            {stat.key === 'totalDays' ? `${periodAvg} days` : `${periodAvg.toLocaleString()} kcal`}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export default function Dashboard({ profile }) {
  const userId = getUserId()

  const [weeklyData, setWeeklyData] = useState([])
  const [weightLogs, setWeightLogs] = useState([])
  const [streak, setStreak] = useState(0)
  const [todayWeight, setTodayWeight] = useState('')
  const [stats, setStats] = useState({ avgIn: 0, avgOut: 0, avgBalance: 0, totalDays: 0 })
  const [rawData, setRawData] = useState({ foods: [], acts: [], gyms: [] })
  const [chartModal, setChartModal] = useState(null)

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    const today = todayStr()
    const start90 = offsetDate(today, -89)
    const start30 = offsetDate(today, -29)

    const [foodRes, actRes, gymRes, weightRes] = await Promise.all([
      supabase.from('food_logs').select('date, calories').eq('user_id', userId).gte('date', start90).order('date'),
      supabase.from('activity_logs').select('date, step_calories').eq('user_id', userId).gte('date', start90),
      supabase.from('gym_sessions').select('date, calories_burned').eq('user_id', userId).gte('date', start90).order('date'),
      supabase.from('weight_logs').select('id, date, weight_kg').eq('user_id', userId).gte('date', start30).order('date')
    ])

    const foods = foodRes.data ?? []
    const acts = actRes.data ?? []
    const gyms = gymRes.data ?? []
    const weights = weightRes.data ?? []

    setRawData({ foods, acts, gyms })

    // Today's weight
    const tw = weights.find(w => w.date === today)
    if (tw) setTodayWeight(String(tw.weight_kg))
    setWeightLogs(weights)

    // Weekly bar chart (last 7 days) — use local Date for weekday label
    const days7 = Array.from({ length: 7 }, (_, i) => offsetDate(today, -(6 - i)))
    const weekly = days7.map(date => {
      const [y, m, d] = date.split('-').map(Number)
      const label = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' })
      const calsIn = foods.filter(f => f.date === date).reduce((s, f) => s + f.calories, 0)
      const stepCals = acts.find(a => a.date === date)?.step_calories ?? 0
      const gymCals = gyms.filter(g => g.date === date).reduce((s, g) => s + g.calories_burned, 0)
      return { date, day: label, in: calsIn || 0, out: profile.bmr + stepCals + gymCals }
    })
    setWeeklyData(weekly)

    // Bug fix #4: avg calculations from ALL 90 days with food logged
    const inByDate = {}
    foods.forEach(f => { inByDate[f.date] = (inByDate[f.date] || 0) + f.calories })
    const loggedDates = Object.keys(inByDate)

    if (loggedDates.length > 0) {
      const sumIn = Object.values(inByDate).reduce((s, v) => s + v, 0)
      const avgIn = Math.round(sumIn / loggedDates.length)
      const sumOut = loggedDates.reduce((s, date) => {
        const sc = acts.find(a => a.date === date)?.step_calories ?? 0
        const gc = gyms.filter(g => g.date === date).reduce((gs, g) => gs + g.calories_burned, 0)
        return s + profile.bmr + sc + gc
      }, 0)
      const avgOut = Math.round(sumOut / loggedDates.length)
      setStats({ avgIn, avgOut, avgBalance: avgIn - avgOut, totalDays: loggedDates.length })
    }

    // Streak: consecutive days from today backwards
    const foodDates = new Set(foods.map(f => f.date))
    let count = 0
    for (let i = 0; i < 90; i++) {
      if (foodDates.has(offsetDate(today, -i))) count++
      else break
    }
    setStreak(count)
  }

  // Bug fix #3: explicit insert vs update instead of upsert
  async function saveWeight() {
    const w = parseFloat(todayWeight)
    if (!w || w < 20 || w > 500) return
    const today = todayStr()
    const existing = weightLogs.find(wl => wl.date === today)

    let error
    if (existing) {
      ;({ error } = await supabase.from('weight_logs').update({ weight_kg: w }).eq('id', existing.id))
    } else {
      ;({ error } = await supabase.from('weight_logs').insert({ user_id: userId, date: today, weight_kg: w }))
    }

    if (error) { console.error('saveWeight:', error); return }

    const { data } = await supabase.from('weight_logs')
      .select('id, date, weight_kg')
      .eq('user_id', userId)
      .gte('date', offsetDate(today, -29))
      .order('date')
    setWeightLogs(data ?? [])
  }

  const weightDelta = weightLogs.length >= 2
    ? weightLogs[weightLogs.length - 1].weight_kg - weightLogs[0].weight_kg
    : null

  // Stat card config
  const statCards = [
    { key: 'avgIn', label: 'Avg daily IN', value: stats.avgIn, displayValue: stats.avgIn.toLocaleString(), color: '#22c55e', unit: 'kcal / day' },
    { key: 'avgOut', label: 'Avg daily OUT', value: stats.avgOut, displayValue: stats.avgOut.toLocaleString(), color: '#f97316', unit: 'kcal / day' },
    {
      key: 'avgBalance', label: 'Avg balance',
      value: stats.avgBalance,
      displayValue: `${stats.avgBalance > 0 ? '+' : ''}${stats.avgBalance.toLocaleString()}`,
      color: stats.avgBalance < 0 ? '#16a34a' : stats.avgBalance > 0 ? '#ea580c' : '#9ca3af',
      unit: 'kcal / day'
    },
    { key: 'totalDays', label: 'Days logged', value: stats.totalDays, displayValue: String(stats.totalDays), color: '#3b82f6', unit: 'last 90 days' }
  ]

  function BarTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null
    return (
      <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>{label}</div>
        {payload[0]?.value > 0 && <div style={{ color: '#16a34a' }}>IN: {payload[0].value.toLocaleString()} kcal</div>}
        <div style={{ color: '#ea580c' }}>OUT: {payload[1]?.value.toLocaleString()} kcal</div>
      </div>
    )
  }

  function WeightTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null
    const [y, m, d] = label.split('-').map(Number)
    return (
      <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <div style={{ color: '#6b7280' }}>{new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
        <div style={{ fontWeight: 700 }}>{payload[0]?.value} kg</div>
      </div>
    )
  }

  return (
    <div className="app-screen">
      <div className="home-header" style={{ paddingBottom: 14 }}>
        <div className="flex items-center justify-between">
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-1px' }}>
            <span style={{ color: '#16a34a' }}>IN</span>
            <span style={{ color: '#d1d5db' }}>&</span>
            <span style={{ color: '#ea580c' }}>OUT</span>
          </div>
          {streak > 0 && <div className="streak-badge">🔥 {streak}-day streak</div>}
        </div>
      </div>

      <div style={{ padding: '14px' }}>
        {/* Feature #5: tappable stat cards */}
        <div className="grid-2" style={{ marginBottom: 14 }}>
          {statCards.map(s => (
            <button key={s.key}
              className="stat-card"
              onClick={() => setChartModal(s)}
              style={{ textAlign: 'left', border: '1px solid #f3f4f6', cursor: 'pointer', background: 'white' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#9ca3af', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {s.label}
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, color: s.color, lineHeight: 1 }}>
                {s.displayValue}
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2, display: 'flex', justifyContent: 'space-between' }}>
                <span>{s.unit}</span>
                <span style={{ color: '#d1d5db' }}>↗</span>
              </div>
            </button>
          ))}
        </div>

        {/* Weight log */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="section-head">
            <div className="section-icon-wrap" style={{ background: '#eff6ff' }}>
              <Scale size={16} color="#3b82f6" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Today's weight</div>
              <div className="text-xs text-muted">Log for tracking</div>
            </div>
          </div>
          <div className="flex gap-2">
            <div style={{ position: 'relative', flex: 1 }}>
              <input className="input" type="number" step="0.1" min="20" max="500"
                placeholder={String(profile.weight_kg)}
                value={todayWeight}
                onChange={e => setTodayWeight(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && saveWeight()} />
              <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', fontSize: 14 }}>kg</span>
            </div>
            <button className="btn btn-blue" onClick={saveWeight} style={{ flexShrink: 0 }}>Save</button>
          </div>
        </div>

        {/* Weekly chart */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>Weekly overview</div>
          <div className="flex gap-3" style={{ marginBottom: 12 }}>
            {[{ color: '#22c55e', label: 'Calories IN' }, { color: '#f97316', label: 'Calories OUT' }].map(l => (
              <div key={l.label} className="flex items-center gap-2" style={{ fontSize: 12, color: '#6b7280' }}>
                <div style={{ width: 10, height: 10, borderRadius: 3, background: l.color }} />
                {l.label}
              </div>
            ))}
          </div>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={weeklyData} barSize={14} barGap={3} margin={{ left: -10, right: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={38} />
              <Tooltip content={<BarTooltip />} cursor={{ fill: '#f9fafb' }} />
              <Bar dataKey="in" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="out" fill="#f97316" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Weight trend */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 2 }}>Weight trend</div>
          <div className="text-xs text-muted" style={{ marginBottom: 12 }}>Last 30 days</div>

          {weightLogs.length > 1 ? (
            <>
              <ResponsiveContainer width="100%" height={170}>
                <LineChart data={weightLogs} margin={{ left: -10, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false}
                    tickFormatter={d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m-1, dd).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }}
                    interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={38}
                    domain={['dataMin - 0.5', 'dataMax + 0.5']} />
                  <Tooltip content={<WeightTooltip />} />
                  <Line type="monotone" dataKey="weight_kg" stroke="#3b82f6" strokeWidth={2.5}
                    dot={{ fill: '#3b82f6', r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>

              {weightDelta !== null && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 6, marginTop: 10,
                  padding: '8px 12px', borderRadius: 8,
                  background: weightDelta <= 0 ? '#dcfce7' : '#ffedd5',
                  fontSize: 13, fontWeight: 600
                }}>
                  {weightDelta <= 0
                    ? <><TrendingDown size={14} color="#16a34a" /><span style={{ color: '#16a34a' }}>{Math.abs(weightDelta).toFixed(1)} kg lost this period</span></>
                    : <><TrendingUp size={14} color="#ea580c" /><span style={{ color: '#ea580c' }}>+{weightDelta.toFixed(1)} kg gained this period</span></>
                  }
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <Scale size={28} color="#e5e7eb" style={{ margin: '0 auto 8px' }} />
              <p className="text-sm">Log your weight daily to see your trend</p>
            </div>
          )}
        </div>
      </div>

      <TabBar active="dashboard" />

      {chartModal && (
        <ChartModal
          stat={chartModal}
          rawData={rawData}
          profile={profile}
          onClose={() => setChartModal(null)}
        />
      )}
    </div>
  )
}
