import { useState, useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Camera, Plus, Trash2 } from 'lucide-react'
import { supabase, getUserId, todayStr, formatDateLabel, offsetDate } from '../lib/supabase'
import TabBar from '../components/TabBar'

export default function In({ profile, date, setDate }) {
  const userId = getUserId()
  const fileInputRef = useRef(null)

  const [foodLogs, setFoodLogs]     = useState([])
  const [showModal, setShowModal]   = useState(false)
  const [showIngredients, setShowIngredients] = useState(false)
  const [aiLoading, setAiLoading]   = useState(false)
  const [imagePreview, setImagePreview] = useState(null)
  const [aiEstimate, setAiEstimate] = useState(null)
  const [aiError, setAiError]       = useState(null)
  const [newFood, setNewFood]       = useState({ description: '', calories: '', imageBase64: null, mediaType: null })
  const [ingredients, setIngredients] = useState([{ item: '', type: 'grams', amount: '', size: 'medium' }])

  const totalIn = foodLogs.reduce((s, f) => s + f.calories, 0)
  const isToday = date === todayStr()

  useEffect(() => { loadFood() }, [date])

  async function loadFood() {
    const { data } = await supabase
      .from('food_logs').select('*')
      .eq('user_id', userId).eq('date', date).order('created_at')
    setFoodLogs(data ?? [])
  }

  function handlePhotoSelect(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''

    // Full reset before new analysis
    setShowModal(false)
    setShowIngredients(false)
    setAiLoading(false)
    setAiEstimate(null)
    setAiError(null)
    setImagePreview(null)
    setNewFood({ description: '', calories: '', imageBase64: null, mediaType: null })
    setIngredients([{ item: '', type: 'grams', amount: '', size: 'medium' }])

    const reader = new FileReader()
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result
      const base64  = dataUrl.split(',')[1]
      const mt      = file.type

      setImagePreview(dataUrl)
      setNewFood({ description: '', calories: '', imageBase64: base64, mediaType: mt })
      setShowModal(true)
      setAiLoading(true)

      try {
        const timeoutId = setTimeout(() => {
          setAiLoading(false)
          setAiError('Analysis took too long. Please edit manually or try again.')
        }, 15000)

        const res = await fetch('/.netlify/functions/estimate-calories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64, mediaType: mt })
        })

        clearTimeout(timeoutId)

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.error || `HTTP ${res.status}`)
        }

        const data = await res.json()
        if (data.error) {
          setAiError(data.error)
          setAiLoading(false)
          return
        }

        if (data.calories) {
          setAiEstimate(data)
          setNewFood({ description: data.description || '', calories: String(data.calories), imageBase64: base64, mediaType: mt })
          setAiError(null)
        } else {
          setAiError('Could not detect food in image. Please try another photo or edit manually.')
        }
      } catch (err) {
        console.error('AI estimate failed:', err)
        setAiError(`Analysis failed: ${err.message}`)
      } finally {
        setAiLoading(false)
      }
    }
    reader.readAsDataURL(file)
  }

  async function saveFood() {
    if (!newFood.description || !newFood.calories) return
    const entry = {
      user_id: userId,
      date,
      description: newFood.description,
      calories: parseInt(newFood.calories),
      source: newFood.imageBase64 ? 'ai' : 'manual'
    }
    const { data, error } = await supabase.from('food_logs').insert(entry).select().single()
    if (error) { console.error('saveFood:', error); return }
    if (data) setFoodLogs(f => [...f, data])
    dismissModal()
  }

  function dismissModal() {
    setShowModal(false)
    setShowIngredients(false)
    setNewFood({ description: '', calories: '', imageBase64: null, mediaType: null })
    setImagePreview(null)
    setAiEstimate(null)
    setAiError(null)
    setIngredients([{ item: '', type: 'grams', amount: '', size: 'medium' }])
  }

  function addIngredient() {
    setIngredients(prev => [...prev, { item: '', type: 'grams', amount: '', size: 'medium' }])
  }

  function removeIngredient(idx) {
    setIngredients(prev => prev.filter((_, i) => i !== idx))
  }

  function updateIngredient(idx, field, value) {
    setIngredients(prev => {
      const updated = [...prev]
      updated[idx] = { ...updated[idx], [field]: value }
      return updated
    })
  }

  function formatIngredientForContext(ing) {
    if (!ing.item.trim()) return ''
    if (ing.type === 'count') {
      const sizeNote = ing.size && ing.size !== 'medium' ? ` (${ing.size})` : ''
      return `${ing.amount} ${ing.item}${sizeNote}`
    }
    return `${ing.amount}g of ${ing.item}`
  }

  async function analyzeWithIngredients() {
    console.log('[analyzeWithIngredients] Starting...')
    if (!newFood.imageBase64) {
      console.error('[analyzeWithIngredients] No image base64')
      return
    }

    // Build context from ingredients
    const validIngredients = ingredients
      .map(formatIngredientForContext)
      .filter(Boolean)

    const context = validIngredients.length > 0
      ? `User provided these ingredients: ${validIngredients.join(', ')}. Use this to improve accuracy.`
      : ''

    console.log('[analyzeWithIngredients] Context:', context)
    setAiLoading(true)
    setAiError(null)

    try {
      const timeoutId = setTimeout(() => {
        console.error('[analyzeWithIngredients] Timeout after 15s')
        setAiLoading(false)
        setAiError('Analysis took too long. Please edit manually.')
      }, 15000)

      console.log('[analyzeWithIngredients] Calling API...')
      const res = await fetch('/.netlify/functions/estimate-calories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: newFood.imageBase64,
          mediaType: newFood.mediaType,
          context
        })
      })

      clearTimeout(timeoutId)

      console.log('[analyzeWithIngredients] Response status:', res.status)
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `HTTP ${res.status}`)
      }

      const data = await res.json()
      console.log('[analyzeWithIngredients] Response data:', data)

      if (data.error) {
        console.error('[analyzeWithIngredients] API error:', data.error)
        setAiError(data.error)
      } else if (data.calories) {
        console.log('[analyzeWithIngredients] Success! Calories:', data.calories)
        setAiEstimate(data)
        setNewFood(f => ({
          ...f,
          description: data.description || f.description,
          calories: String(data.calories)
        }))
        setShowIngredients(false)
      } else {
        console.error('[analyzeWithIngredients] No calories in response')
        setAiError('No calorie estimate received')
      }
    } catch (err) {
      console.error('[analyzeWithIngredients] Error:', err)
      setAiError(`Analysis failed: ${err.message}`)
    } finally {
      setAiLoading(false)
    }
  }

  async function deleteFood(id) {
    await supabase.from('food_logs').delete().eq('id', id)
    setFoodLogs(f => f.filter(x => x.id !== id))
  }

  return (
    <div className="app-screen">
      {/* Header */}
      <div className="home-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 1 }}>
              Calories IN
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#16a34a', lineHeight: 1, letterSpacing: '-1px' }}>
              {totalIn.toLocaleString()}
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

      {/* Food list */}
      <div style={{ padding: '14px' }}>
        <div className="card" style={{ borderTop: '3px solid #22c55e' }}>
          {foodLogs.length > 0 ? (
            <div style={{ marginBottom: 12 }}>
              {foodLogs.map(food => (
                <div key={food.id} className="log-item">
                  <div className="log-icon" style={{ background: '#dcfce7' }}>🍽️</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="truncate font-medium text-sm">{food.description}</div>
                    {food.source === 'ai' && <span className="badge badge-green">AI</span>}
                  </div>
                  <div style={{ color: '#16a34a', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                    {food.calories.toLocaleString()}
                  </div>
                  <button className="btn btn-ghost btn-icon" style={{ padding: 4, marginLeft: 2 }}
                    onClick={() => deleteFood(food.id)}>
                    <Trash2 size={13} color="#9ca3af" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '20px 0' }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🥗</div>
              <p className="text-sm">Nothing logged yet</p>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>Take a photo or add manually</p>
            </div>
          )}

          <div className="flex gap-2">
            <button className="btn btn-outline-green btn-sm flex-1" onClick={() => fileInputRef.current?.click()}>
              <Camera size={14} /> Take Photo
            </button>
            <button className="btn btn-outline-green btn-sm flex-1" onClick={() => fileInputRef.current?.click()}>
              📷 Upload Photo
            </button>
            <button className="btn btn-outline-green btn-sm flex-1" onClick={() => setShowModal(true)}>
              <Plus size={14} /> Manual
            </button>
          </div>
          <input ref={fileInputRef} type="file" accept="image/*"
            style={{ display: 'none' }} onChange={handlePhotoSelect} />
        </div>
      </div>

      <TabBar active="in" />

      {/* Log food modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && dismissModal()}>
          <div className="modal-sheet">
            <div className="modal-handle" />
            <h3 style={{ fontWeight: 800, fontSize: 18, marginBottom: 16 }}>Log Food</h3>

            {imagePreview && (
              <img src={imagePreview} alt="Food"
                style={{ width: '100%', height: 160, objectFit: 'cover', borderRadius: 12, marginBottom: 12 }} />
            )}

            {aiLoading && (
              <div className="ai-result-bar" style={{ marginBottom: 12 }}>
                <div className="spinner" /> Claude is analyzing your food…
              </div>
            )}

            {aiError && (
              <div style={{
                marginBottom: 12,
                padding: 12,
                borderRadius: 8,
                background: '#fee2e2',
                border: '1px solid #fecaca',
                fontSize: 13,
                color: '#991b1b'
              }}>
                ⚠️ {aiError}
              </div>
            )}

            {aiEstimate && !aiLoading && (
              <div className="ai-result-bar" style={{ marginBottom: 12 }}>
                ✨ AI estimated {aiEstimate.calories} kcal — edit below if needed
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div className="field">
                <label className="label">Description</label>
                <input className="input" placeholder="e.g. Grilled chicken with rice"
                  value={newFood.description}
                  onChange={e => setNewFood(f => ({ ...f, description: e.target.value }))}
                  autoFocus={!imagePreview} />
              </div>
              <div className="field">
                <label className="label">Calories (kcal)</label>
                <input className="input" type="number" placeholder="e.g. 450"
                  value={newFood.calories}
                  onChange={e => setNewFood(f => ({ ...f, calories: e.target.value }))} />
              </div>

              {imagePreview && !aiLoading && (
                <button className="btn btn-outline-green btn-sm w-full" onClick={() => setShowIngredients(true)}>
                  📋 {aiEstimate ? 'Refine with ingredients' : 'Add ingredients for better accuracy'}
                </button>
              )}

              <div className="flex gap-2">
                <button className="btn btn-ghost flex-1" onClick={dismissModal}>Cancel</button>
                <button className="btn btn-green flex-1" onClick={saveFood}
                  disabled={!newFood.description || !newFood.calories}
                  style={{ opacity: newFood.description && newFood.calories ? 1 : 0.4 }}>
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ingredient detail modal */}
      {showIngredients && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowIngredients(false)}>
          <div className="modal-sheet">
            <div className="modal-handle" />
            <h3 style={{ fontWeight: 800, fontSize: 18, marginBottom: 12 }}>Food Ingredients</h3>
            <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 16 }}>
              List the ingredients visible in your photo with approximate amounts for better calorie accuracy.
            </p>

            <div style={{ maxHeight: '50vh', overflowY: 'auto', marginBottom: 16 }}>
              {ingredients.map((ing, idx) => (
                <div key={idx} style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid #e5e7eb' }}>
                  <div className="field" style={{ marginBottom: 8 }}>
                    <label className="label" style={{ marginBottom: 3 }}>Item</label>
                    <input className="input" placeholder="e.g. Chicken, egg, banana"
                      value={ing.item}
                      onChange={e => updateIngredient(idx, 'item', e.target.value)} />
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                      <label className="label" style={{ marginBottom: 3 }}>Type</label>
                      <select style={{
                        width: '100%', padding: '10px 14px', border: '1.5px solid #e5e7eb',
                        borderRadius: 10, fontSize: 15, fontFamily: 'inherit', background: 'white'
                      }}
                        value={ing.type}
                        onChange={e => updateIngredient(idx, 'type', e.target.value)}>
                        <option value="grams">Grams (g)</option>
                        <option value="count">Count</option>
                      </select>
                    </div>
                    <div className="field" style={{ width: 90, marginBottom: 0 }}>
                      <label className="label" style={{ marginBottom: 3 }}>Amount</label>
                      <input className="input" type="number" placeholder="0"
                        value={ing.amount}
                        onChange={e => updateIngredient(idx, 'amount', e.target.value)} />
                    </div>
                  </div>

                  {ing.type === 'count' && (
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" style={{ marginBottom: 3 }}>Size</label>
                      <select style={{
                        width: '100%', padding: '10px 14px', border: '1.5px solid #e5e7eb',
                        borderRadius: 10, fontSize: 15, fontFamily: 'inherit', background: 'white'
                      }}
                        value={ing.size}
                        onChange={e => updateIngredient(idx, 'size', e.target.value)}>
                        <option value="small">Small</option>
                        <option value="medium">Medium</option>
                        <option value="large">Large</option>
                      </select>
                    </div>
                  )}

                  {ingredients.length > 1 && (
                    <button className="btn btn-ghost btn-icon btn-sm" style={{ marginTop: 8 }} onClick={() => removeIngredient(idx)}>
                      <Trash2 size={14} color="#9ca3af" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button className="btn btn-outline-green btn-sm w-full" onClick={addIngredient} style={{ marginBottom: 12 }}>
              <Plus size={14} /> Add Ingredient
            </button>

            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => setShowIngredients(false)}>Cancel</button>
              <button className="btn btn-green flex-1" onClick={analyzeWithIngredients} disabled={aiLoading}>
                {aiLoading ? 'Analyzing…' : 'Analyze'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
