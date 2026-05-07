import { useNavigate } from 'react-router-dom'
import { Home, Utensils, Flame, BarChart2 } from 'lucide-react'

const TABS = [
  { key: 'home',      label: 'Home',  Icon: Home,      path: '/home' },
  { key: 'in',        label: 'IN',    Icon: Utensils,  path: '/in' },
  { key: 'out',       label: 'OUT',   Icon: Flame,     path: '/out' },
  { key: 'dashboard', label: 'Stats', Icon: BarChart2, path: '/dashboard' }
]

export default function TabBar({ active }) {
  const navigate = useNavigate()
  return (
    <div className="tab-bar">
      {TABS.map(({ key, label, Icon, path }) => (
        <button
          key={key}
          className={`tab-btn ${active === key ? 'active' : ''}`}
          onClick={() => navigate(path)}
        >
          <Icon size={21} />
          {label}
        </button>
      ))}
    </div>
  )
}
