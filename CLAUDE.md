# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**IN&OUT** is a calorie balance tracking app built with React + Supabase + Netlify Functions + Anthropic Claude API. Users log meals and activities to track daily calorie intake vs burn, set goals (lose/maintain/gain), and view analytics over time.

## Quick Start

```bash
# Install dependencies
npm install

# Copy environment template (fill in your Supabase + Anthropic keys)
cp .env.example .env.local

# Start dev server (Vite + Netlify Functions)
netlify dev

# Build for production
npm run build

# Linting
npm run lint
```

Dev server runs at `http://localhost:8888` (default) or use `--host 0.0.0.0` to expose on LAN for mobile testing at `http://<LOCAL_IP>:8888`.

## Model Selection

**Default to Claude Haiku** for all development work on this project to optimize token usage and cost. This codebase is well-established with clear patterns and architecture — Haiku is more than capable for:
- Code reviews and edits
- Bug fixes
- Feature implementation
- Refactoring and optimization

Use `/model haiku` to explicitly set Haiku as the active model, or `/fast` for faster output (uses Opus with faster inference). Switch to Sonnet (`/model sonnet`) only for complex architectural decisions or novel problems that benefit from extended reasoning.

## Architecture

### 4-Page Tab Navigation

The app uses React Router with 4 distinct pages, all sharing a unified TabBar component (`src/components/TabBar.jsx`):

1. **Home** (`/home`): Hero screen with 3 large numbers
   - IN (green, top-left): total calories eaten today
   - OUT (orange, top-right): total calories burned (BMR + steps + gym)
   - DIFFERENCE (pill): OUT - IN as deficit/surplus (green if positive, orange if negative)
   - Date navigation (ChevronLeft/ChevronRight, disabled on today)
   - Each number is tappable: IN → /in, OUT → /out, DIFFERENCE → /dashboard

2. **IN** (`/in`): Food Logging
   - Photo button: triggers file input, sends base64 to `/.netlify/functions/estimate-calories` for Claude Vision analysis
   - Manual button: opens modal for typing description + calories
   - Displays all food_logs for selected date
   - **Critical Pattern**: Full state reset in `handlePhotoSelect()` before FileReader starts to prevent stale state on second upload

3. **OUT** (`/out`): Activity Tracking
   - BMR row: displays static profile.bmr (resting metabolic rate)
   - Steps input: saves to activity_logs, calculates step_calories via `stepsToCalories(steps, weight_kg)`
   - Gym sessions list: add/delete workouts with duration and calories
   - Each row updates Supabase on blur/Enter (steps) or modal save (gym)

4. **Dashboard** (`/dashboard`): Analytics
   - 4 stat cards in 2×2 grid: Avg Daily IN, Avg Daily OUT, Avg Balance, Days Logged
   - **Each card is tappable**: opens ChartModal with daily/weekly/monthly/yearly tab selector
   - ChartModal shows bar chart and period average summary
   - Weekly bar chart (static, 7-day view) + Weight trend line chart (30-day)
   - Weight logger: input today's weight, Save button

### State Management

**Date state is lifted to App.jsx** and passed as props to Home/In/Out pages:
```jsx
const [date, setDate] = useState(todayStr)
// Each page receives: date, setDate
// Changing date in one tab shows same date in other tabs
```

Profile data is stored in localStorage (key: `in-out-profile`) and passed as a prop. User ID is derived from localStorage (`in-out-user-id`), auto-generated if missing.

### Supabase Tables

All tables use `user_id` as a string key (not UUID) to enable offline-first logic with localStorage:

| Table | Columns | Key Points |
|-------|---------|-----------|
| `user_profiles` | user_id, weight_kg, height_cm, age, sex, body_fat_percent, goal, bmr | Stores profile + calculated BMR via Katch-McArdle formula |
| `food_logs` | id, user_id, date, description, calories, source ('manual' or 'ai'), created_at | 3 meals/day expected; source indicates AI estimate vs manual entry |
| `activity_logs` | id, user_id, date, steps, step_calories, updated_at | Unique(user_id, date); step_calories pre-calculated and stored |
| `gym_sessions` | id, user_id, date, name, duration_minutes, calories_burned, created_at | Multiple sessions per day allowed |
| `weight_logs` | id, user_id, date, weight_kg, created_at | Unique(user_id, date); shows 30-day trend on Dashboard |

**Run this SQL in Supabase SQL Editor to provision tables** (see `src/lib/supabase.js` comments for full schema).

### Netlify Function: estimate-calories

**Path**: `netlify/functions/estimate-calories.js`

POST endpoint that receives:
```json
{
  "image": "<base64 string>",
  "mediaType": "image/jpeg|png|gif|webp",
  "context": "optional user text"
}
```

Returns Claude Sonnet 4.6 vision analysis:
```json
{
  "calories": 450,
  "description": "Grilled chicken with rice",
  "breakdown": [
    { "item": "Chicken breast", "calories": 280 },
    { "item": "Brown rice", "calories": 170 }
  ],
  "confidence": "high|medium|low"
}
```

System prompt is cached (ephemeral) to reduce token spend. Errors return `{ error: "message" }`.

### Date Arithmetic (Critical)

**Use only functions from `src/lib/supabase.js`**:
- `todayStr()`: Returns YYYY-MM-DD using local getFullYear/getMonth/getDate (avoids UTC-offset shifting)
- `offsetDate(dateStr, days)`: Uses Date.UTC() to add/subtract days without timezone skew
- `formatDateLabel(dateStr)`: Returns "Today", "Yesterday", or short formatted date

**Never** use `new Date(dateStr + 'T00:00:00')` or `toISOString()` for date math — these shift the date by timezone offset in non-UTC regions.

### Styling & Design System

`src/index.css` defines:
- **Colors**: --green (#22c55e), --orange (#f97316), --blue, grays
- **Components**: Card, button (btn-green, btn-orange, btn-ghost, btn-outline-*), input, badge, modal
- **Layout**: 430px max-width for mobile, tab-bar fixed at bottom, padding/spacing conventions
- **Icons**: lucide-react (Flame, Footprints, Dumbbell, etc.)

All UI follows mobile-first design with 24px horizontal padding. Tab bar shows 4 icons + labels.

## Formulas

**Katch-McArdle BMR** (used in Onboarding):
```
LBM (lean body mass) = weight_kg × (1 - body_fat_percent / 100)
BMR = 370 + (21.6 × LBM)
```

**Steps to Calories** (used when logging steps):
```
step_calories = steps × weight_kg × 0.0005
```
(Simplified formula; assumes ~0.5 kcal per step per 70kg body weight)

## Testing with Sample Data

**File**: `test-data.sql` (ready to import)

Generates realistic 64-day dataset (Mar 1 - May 3, 2026) for user `test-user-1`:
- 192 food logs (3 meals/day, 350–780 kcal range, ~1/3 marked AI source)
- 64 activity logs (3500–12000 steps/day)
- 30 gym sessions (10 workout types, 3–4 per week)
- 64 weight logs (85kg → 82kg with daily ±0.1–0.2kg noise)
- Profile: 32M, 85kg, 178cm, 18% BF, BMR=1876, goal=lose

**To load test data**:
1. Paste `test-data.sql` into Supabase SQL Editor
2. Run it
3. In browser console: `localStorage.setItem('in-out-user-id', 'test-user-1'); location.reload()`
4. Onboarding will be skipped; Home screen loads with test data

## Key Code Patterns

**Photo Analysis with Full State Reset**:
```jsx
function handlePhotoSelect(e) {
  // Hard reset all photo state FIRST
  setShowModal(false)
  setAiLoading(false)
  setAiEstimate(null)
  setImagePreview(null)
  setNewFood({ description: '', calories: '', imageBase64: null, mediaType: null })
  
  // Then start FileReader
  const reader = new FileReader()
  reader.onload = async (ev) => {
    // Full object replacement when setting AI results (not merge)
    setNewFood({ description: data.description || '', calories: String(data.calories), imageBase64: base64, mediaType: mt })
  }
}
```
This prevents second upload from carrying over state from first upload.

**Supabase Upsert for Unique Dates**:
```jsx
async function commitSteps(val) {
  const steps = parseInt(val) || 0
  const stepCalories = stepsToCalories(steps, profile.weight_kg)
  const payload = { user_id: userId, date, steps, step_calories: stepCalories }
  
  if (activityLog) {
    // If exists, update by ID
    await supabase.from('activity_logs').update(payload).eq('id', activityLog.id)
  } else {
    // If not exists, insert new
    const { data } = await supabase.from('activity_logs').insert(payload).select().single()
    if (data) setActivityLog(data)
  }
}
```
Explicit update/insert is more reliable than upsert with onConflict in RLS-protected tables.

**Tappable Stat Cards**:
```jsx
<button onClick={() => setChartModal(stat)} style={{...}}>
  <div>{stat.value}</div>
</button>
// Opens ChartModal with daily/weekly/monthly/yearly tabs
```

## Common Tasks

**Run dev server on LAN for mobile testing**:
```bash
netlify dev --host 0.0.0.0
# Then open http://<your-local-ip>:8888 on phone
```

**Add a new food meal type**:
Edit `src/pages/In.jsx` — meals are sent directly to modal as-is.

**Change BMR calculation**:
Edit Onboarding.jsx `calcBMR()` function; update Dashboard stats formula in supabase.js if needed.

**Debug Supabase queries**:
Add `.on('error', e => console.error(e))` after `.select()` calls; check browser network tab for response.

**Test AI photo analysis locally**:
Visit `/in` tab, click "Photo", select any image from device. Check browser console for fetch errors or response.

## Environment Variables

See `.env.example`:
- `VITE_SUPABASE_URL`: Public Supabase project URL (exposed to browser, safe)
- `VITE_SUPABASE_ANON_KEY`: Anon key (exposed to browser, RLS-gated)
- `ANTHROPIC_API_KEY`: Server-only, no VITE_ prefix (available only to Netlify Functions)

Netlify Dev injects all three; Netlify production uses deploy secrets.

## Dependencies

- **react-router-dom@7**: Client-side routing with guards
- **@supabase/supabase-js@2**: Database client
- **recharts@3**: Charting library (bar, line, tooltips)
- **lucide-react@1**: Icon library
- **@anthropic-ai/sdk@0.55+**: Claude API client (Netlify function only)

No additional state management (Redux/Zustand) — React useState + lifting for simplicity.
