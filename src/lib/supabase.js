import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export function getUserId() {
  let id = localStorage.getItem('in-out-user-id')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('in-out-user-id', id)
  }
  return id
}

// Use local date parts — avoids UTC-offset shifting the date
export function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Pure UTC arithmetic — no timezone shift possible
export function offsetDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const result = new Date(Date.UTC(y, m - 1, d + days))
  return result.toISOString().split('T')[0]
}

export function formatDateLabel(dateStr) {
  const today = todayStr()
  const yesterday = offsetDate(today, -1)
  if (dateStr === today) return 'Today'
  if (dateStr === yesterday) return 'Yesterday'
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric'
  })
}

// ~0.5 cal per step per 70 kg; scales with body weight
export function stepsToCalories(steps, weightKg = 70) {
  return Math.round(steps * weightKg * 0.0005)
}

/*
  Required Supabase tables — run in your Supabase SQL editor:

  create table user_profiles (
    id uuid primary key default gen_random_uuid(),
    user_id text not null unique,
    weight_kg numeric not null,
    height_cm numeric not null,
    age integer not null,
    sex text not null,
    body_fat_percent numeric not null,
    goal text not null,
    bmr numeric not null,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  );

  create table food_logs (
    id uuid primary key default gen_random_uuid(),
    user_id text not null,
    date date not null,
    description text not null,
    calories integer not null,
    source text default 'manual',
    created_at timestamptz default now()
  );

  create table activity_logs (
    id uuid primary key default gen_random_uuid(),
    user_id text not null,
    date date not null,
    steps integer default 0,
    step_calories integer default 0,
    updated_at timestamptz default now(),
    unique(user_id, date)
  );

  create table gym_sessions (
    id uuid primary key default gen_random_uuid(),
    user_id text not null,
    date date not null,
    name text not null,
    duration_minutes integer default 0,
    calories_burned integer not null,
    created_at timestamptz default now()
  );

  create table weight_logs (
    id uuid primary key default gen_random_uuid(),
    user_id text not null,
    date date not null,
    weight_kg numeric not null,
    created_at timestamptz default now(),
    unique(user_id, date)
  );
*/
