import { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2, Footprints, Dumbbell, Flame } from 'lucide-react'
import { supabase, getUserId, todayStr, formatDateLabel, offsetDate, stepsToCalories } from '../lib/supabase'
import TabBar from '../components/TabBar'

export default function Out({ profile, date, setDate }) {
  const userId = getUserId()

  const [activityLog, setActivityLog]   = useState(null)
  const [gymSessions, setGymSessions]   = useState([])
  const [stepsInput, setStepsInput]     = useState('')
  const [showModal, setShowModal]       = useState(false)
  const [newGym, setNewGym]             = useState({ name: '', calories_burned: '', duration_minutes: '' })

  const stepCals = activityLog?.step_calories ?? 0
  const gymCals  = gymSessions.reduce((s, g) => s + g.calories_burned, 0)
  const totalOut = profile.bmr + stepCals + gymCals
  const isToday  = date === todayStr()

  useEffect(() => { loadData() }, [date])

  useEffect(() => {
    setStepsInput(activityLog?.steps ? String(activityLog.steps) : '')
  }, [activityLog])

  async function loadData() {
    const [actRes, gymRes] = await Promise.all([
      supabase.from('activity_logs').select('*').eq('user_id', userId).eq('date', date).maybeSingle(),
      supabase.from('gym_sessions').select('*').eq('user_id', userId).eq('date', date).order('created_at')
    ])
    setActivityLog(actRes.data ?? null)
    setGymSessions(gymRes.data ?? [])
  }

  async function commitSteps(val) {
    const steps        = parseInt(val) || 0
    const stepCalories = stepsToCalories(steps, profile.weight_kg)
    const payload      = { user_id: userId, date, steps, step_calories: stepCalories }

    if (activityLog) {
      await supabase.from('activity_logs').update(payload).eq('id', activityLog.id)
      setActivityLog(a => ({ ...a, steps, step_calories: stepCalories }))
    } else {
      const { data } = await supabase.from('activity_logs').insert(payload).select().single()
      if (data) setActivityLog(data)
    }
  }

  async function saveGym() {
    if (!newGym.name || !newGym.calories_burned) return
    const entry = {
      user_id: userId,
      date,
      name: newGym.name,
      calories_burned: parseInt(newGym.calories_burned),
      duration_minutes: parseInt(newGym.duration_minutes) || 0
    }
    const { data, error } = await supabase.from('gym_sessions').insert(entry).select().single()
    if (error) { console.error('saveGym:', error); return }
    if (data) setGymSessions(g => [...g, data])
    setShowModal(false)
    setNewGym({ name: '', calories_burned: '', duration_minutes: '' })
  }

  async function deleteGym(id) {
    await supabase.from('gym_sessions').delete().eq('id', id)
    setGymSessions(g => g.filter(x => x.id !== id))
  }

  return (
    <div className="app-screen">
      {/* Header */}
      <div className="home-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 1 }}>
              Calories OUT
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#ea580c', lineHeight: 1, letterSpacing: '-1px' }}>
              {totalOut.toLocaleString()}
              <span style={{ fontSize: 13, fontWeight: 600, color: '#9ca3af', marginLeft: 5 }}>kcal</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setDate(d => offsetDate(d, -1))}>
              <ChevronLeft size={18} />
            </button>
            <span style={{ fontWeight: 700, fontSize: 13, minWidth: 64, textAlign: 'center' }}>
              {formatDateLabel(date)}
            </span>
            <button className="btn btn-ghost btn-icon btn-sm"
              onClick={() => setDate(d => offsetDate(d, 1))}
              disabled={isToday} style={{ opacity: isToday ? 0.25 : 1 }}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Activity list */}
      <div style={{ padding: '14px' }}>
        <div className="card" style={{ borderTop: '3px solid #f97316' }}>

          {/* BMR row */}
          <div className="log-item">
            <div className="log-icon" style={{ background: '#ffedd5' }}>🔥</div>
            <div style={{ flex: 1 }}>
              <div className="font-medium text-sm">Base Metabolic Rate</div>
              <div className="text-xs text-muted">Always on</div>
            </div>
            <div style={{ color: '#ea580c', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
              {profile.bmr.toLocaleString()}
            </div>
          </div>

          {/* Steps row */}
          <div className="log-item" style={{ alignItems: 'flex-start', paddingTop: 10 }}>
            <div className="log-icon" style={{ background: '#fff7ed', marginTop: 2 }}>
              <Footprints size={17} color="#f97316" />
            </div>
            <div style={{ flex: 1 }}>
              <div className="font-medium text-sm" style={{ marginBottom: 4 }}>Steps</div>
              <input
                type="number"
                placeholder="0 steps"
                className="input"
                style={{ height: 32, padding: '0 10px', fontSize: 13, borderRadius: 8 }}
                value={stepsInput}
                onChange={e => setStepsInput(e.target.value)}
                onBlur={() => commitSteps(stepsInput)}
                onKeyDown={e => e.key === 'Enter' && commitSteps(stepsInput)}
              />
            </div>
            <div style={{ color: '#ea580c', fontWeight: 700, fontSize: 14, flexShrink: 0, minWidth: 44, textAlign: 'right', paddingTop: 6 }}>
              {stepCals > 0 ? `+${stepCals}` : '—'}
            </div>
          </div>

          {/* Gym sessions */}
          {gymSessions.map(session => (
            <div key={session.id} className="log-item">
              <div className="log-icon" style={{ background: '#fff7ed' }}>
                <Dumbbell size={16} color="#f97316" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="truncate font-medium text-sm">{session.name}</div>
                {session.duration_minutes > 0 && (
                  <div className="text-xs text-muted">{session.duration_minutes} min</div>
                )}
              </div>
              <div style={{ color: '#ea580c', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                +{session.calories_burned}
              </div>
              <button className="btn btn-ghost btn-icon" style={{ padding: 4, marginLeft: 2 }}
                onClick={() => deleteGym(session.id)}>
                <Trash2 size={13} color="#9ca3af" />
              </button>
            </div>
          ))}

          <button className="btn btn-outline-orange btn-sm btn-full" style={{ marginTop: 10 }}
            onClick={() => setShowModal(true)}>
            <Plus size={14} /> Add Workout
          </button>
        </div>
      </div>

      <TabBar active="out" />

      {/* Add Gym modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal-sheet">
            <div className="modal-handle" />
            <h3 style={{ fontWeight: 800, fontSize: 18, marginBottom: 16 }}>Log Workout</h3>
            <div className="flex flex-col gap-3">
              <div className="field">
                <label className="label">Workout</label>
                <input className="input" placeholder="e.g. Morning run, Upper body" autoFocus
                  value={newGym.name} onChange={e => setNewGym(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="flex gap-3">
                <div className="field flex-1">
                  <label className="label">Duration (min)</label>
                  <input className="input" type="number" placeholder="45"
                    value={newGym.duration_minutes}
                    onChange={e => setNewGym(f => ({ ...f, duration_minutes: e.target.value }))} />
                </div>
                <div className="field flex-1">
                  <label className="label">Calories burned</label>
                  <input className="input" type="number" placeholder="300"
                    value={newGym.calories_burned}
                    onChange={e => setNewGym(f => ({ ...f, calories_burned: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-2">
                <button className="btn btn-ghost flex-1"
                  onClick={() => { setShowModal(false); setNewGym({ name: '', calories_burned: '', duration_minutes: '' }) }}>
                  Cancel
                </button>
                <button className="btn btn-orange flex-1" onClick={saveGym}
                  disabled={!newGym.name || !newGym.calories_burned}
                  style={{ opacity: newGym.name && newGym.calories_burned ? 1 : 0.4 }}>
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
