import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, ChevronLeft, Flame } from 'lucide-react'
import { supabase, getUserId } from '../lib/supabase'

function calcBMR(weightKg, bodyFatPct) {
  const lbm = weightKg * (1 - bodyFatPct / 100)
  return Math.round(370 + 21.6 * lbm)
}

export default function Onboarding({ onComplete }) {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    weight_kg: '', height_cm: '', age: '', sex: '', body_fat_percent: '', goal: ''
  })

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const bmr = form.weight_kg && form.body_fat_percent
    ? calcBMR(parseFloat(form.weight_kg), parseFloat(form.body_fat_percent))
    : null

  const stepValid = [
    form.weight_kg && form.height_cm,
    form.age && form.sex && form.body_fat_percent,
    form.goal
  ][step]

  const handleFinish = async () => {
    console.log('[Onboarding] handleFinish started')
    setSaving(true)
    const profile = {
      user_id: getUserId(),
      weight_kg: parseFloat(form.weight_kg),
      height_cm: parseFloat(form.height_cm),
      age: parseInt(form.age),
      sex: form.sex,
      body_fat_percent: parseFloat(form.body_fat_percent),
      goal: form.goal,
      bmr: calcBMR(parseFloat(form.weight_kg), parseFloat(form.body_fat_percent))
    }

    console.log('[Onboarding] Profile created:', profile)

    // Save to localStorage first (instant, offline-safe)
    try {
      localStorage.setItem('in-out-profile', JSON.stringify(profile))
      console.log('[Onboarding] Saved to localStorage')
    } catch (e) {
      console.error('[Onboarding] localStorage error:', e)
      alert('Failed to save profile: ' + e.message)
      setSaving(false)
      return
    }

    console.log('[Onboarding] Calling onComplete')
    // Update profile state immediately
    onComplete(profile)

    console.log('[Onboarding] Navigating to /home')
    // Navigate to home
    navigate('/home')

    // Then sync to Supabase in background (don't block UI)
    console.log('[Onboarding] Starting async Supabase sync')
    supabase
      .from('user_profiles')
      .upsert(profile, { onConflict: 'user_id' })
      .then(() => console.log('[Onboarding] Profile synced to Supabase'))
      .catch(e => console.error('[Onboarding] Supabase sync error:', e))
  }

  return (
    <div className="onboarding-wrap">
      <div className="app-logo">
        <span style={{ color: '#16a34a' }}>IN</span>
        <span style={{ color: '#d1d5db' }}>&</span>
        <span style={{ color: '#ea580c' }}>OUT</span>
      </div>

      <div className="step-dots">
        {[0, 1, 2].map(i => (
          <div key={i} className={`step-dot ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`} />
        ))}
      </div>

      <div className="onboarding-card">
        {step === 0 && <StepBodyStats form={form} set={set} />}
        {step === 1 && <StepComposition form={form} set={set} />}
        {step === 2 && <StepGoal form={form} set={set} bmr={bmr} />}

        <div className="flex gap-2 mt-auto" style={{ paddingTop: 8 }}>
          {step > 0 && (
            <button className="btn btn-ghost" onClick={() => setStep(s => s - 1)}>
              <ChevronLeft size={17} /> Back
            </button>
          )}
          {step < 2 ? (
            <button
              className="btn btn-green btn-full"
              onClick={() => setStep(s => s + 1)}
              disabled={!stepValid}
              style={{ opacity: stepValid ? 1 : 0.4 }}
            >
              Continue <ChevronRight size={17} />
            </button>
          ) : (
            <button
              className="btn btn-green btn-full"
              onClick={handleFinish}
              disabled={!stepValid || saving}
              style={{ opacity: stepValid && !saving ? 1 : 0.4 }}
            >
              {saving ? 'Saving…' : "Let's go!"} {!saving && <Flame size={17} />}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function StepBodyStats({ form, set }) {
  return (
    <div className="flex flex-col gap-3 fade-up">
      <div>
        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Your body stats</h2>
        <p className="text-muted text-sm mt-2">Used to calculate your resting metabolic rate</p>
      </div>

      <div className="field">
        <label className="label">Weight</label>
        <div style={{ position: 'relative' }}>
          <input className="input" type="number" placeholder="75" min="30" max="300" step="0.1"
            value={form.weight_kg} onChange={e => set('weight_kg', e.target.value)} />
          <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', fontSize: 14 }}>kg</span>
        </div>
      </div>

      <div className="field">
        <label className="label">Height</label>
        <div style={{ position: 'relative' }}>
          <input className="input" type="number" placeholder="175" min="100" max="250"
            value={form.height_cm} onChange={e => set('height_cm', e.target.value)} />
          <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', fontSize: 14 }}>cm</span>
        </div>
      </div>

      <div style={{ background: 'linear-gradient(135deg, #dcfce7, #ffedd5)', borderRadius: 12, padding: '12px 14px', fontSize: 13, color: '#374151' }}>
        <strong>Katch-McArdle formula</strong> — uses lean body mass for a more accurate BMR than standard height/weight formulas.
      </div>
    </div>
  )
}

function StepComposition({ form, set }) {
  return (
    <div className="flex flex-col gap-3 fade-up">
      <div>
        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Body composition</h2>
        <p className="text-muted text-sm mt-2">Needed for the Katch-McArdle calculation</p>
      </div>

      <div className="field">
        <label className="label">Age</label>
        <input className="input" type="number" placeholder="28" min="15" max="100"
          value={form.age} onChange={e => set('age', e.target.value)} />
      </div>

      <div className="field">
        <label className="label">Sex</label>
        <div className="flex gap-2">
          {['male', 'female'].map(s => (
            <button key={s} className={`sex-opt ${form.sex === s ? 'selected' : ''}`} onClick={() => set('sex', s)}>
              <span style={{ fontSize: 22 }}>{s === 'male' ? '♂' : '♀'}</span>
              <span style={{ textTransform: 'capitalize' }}>{s}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="label">Body Fat %</label>
        <div style={{ position: 'relative' }}>
          <input className="input" type="number" placeholder={form.sex === 'female' ? '25' : '18'}
            min="3" max="60" step="0.5"
            value={form.body_fat_percent} onChange={e => set('body_fat_percent', e.target.value)} />
          <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', fontSize: 14 }}>%</span>
        </div>
        <p className="text-xs text-muted mt-2">
          {form.sex === 'female'
            ? 'Typical: Athletic 14–20%, Fit 21–24%, Average 25–31%'
            : 'Typical: Athletic 6–13%, Fit 14–17%, Average 18–24%'}
        </p>
      </div>
    </div>
  )
}

function StepGoal({ form, set, bmr }) {
  const goals = [
    { key: 'lose', emoji: '🔥', label: 'Lose weight', desc: 'Create a calorie deficit' },
    { key: 'maintain', emoji: '⚖️', label: 'Maintain', desc: 'Stay at current weight' },
    { key: 'gain', emoji: '💪', label: 'Gain muscle', desc: 'Build with a calorie surplus' }
  ]

  return (
    <div className="flex flex-col gap-3 fade-up">
      <div>
        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Your goal</h2>
        <p className="text-muted text-sm mt-2">What are you working towards?</p>
      </div>

      {bmr && (
        <div className="bmr-box">
          <div style={{ fontSize: 12, fontWeight: 700, color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Your daily BMR
          </div>
          <div style={{ fontSize: 44, fontWeight: 800, color: '#16a34a', lineHeight: 1 }}>
            {bmr.toLocaleString()}
          </div>
          <div className="text-sm text-muted mt-2">calories burned at rest per day</div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {goals.map(g => (
          <div key={g.key} className={`goal-option ${form.goal === g.key ? 'selected' : ''}`}
            onClick={() => set('goal', g.key)}>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: form.goal === g.key ? '#dcfce7' : '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
              {g.emoji}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{g.label}</div>
              <div className="text-sm text-muted">{g.desc}</div>
            </div>
            {form.goal === g.key && (
              <div style={{ marginLeft: 'auto', color: '#16a34a', fontWeight: 700 }}>✓</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
