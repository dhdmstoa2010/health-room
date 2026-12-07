import {
  CalendarDays, ChartColumn, ChartPie, ClipboardList, HeartPulse, Hospital, House,
  LogOut, Package, Pill, Printer, School, Settings, UserRoundPlus,
} from 'lucide-react'
import { logout } from '@/lib/auth'
import { NAV } from './nav'

const ICONS = {
  logs: ClipboardList, 'logs-print': Printer, hospital: Hospital, chronic: UserRoundPlus,
  purchases: Package, ledger: Pill, 'stats-class': ChartColumn, 'stats-symptom': ChartPie,
  schedule: CalendarDays, classes: School,
}

function Icon({ path }: { path: keyof typeof ICONS }) {
  const Svg = ICONS[path]
  return <Svg size={16} aria-hidden="true" />
}

export function Sidebar({ path, open = false }: { path: string; open?: boolean }) {
  return (
  <aside className={`sidebar ${open ? 'open' : ''}`}>
    <div className="brand">
      <i><HeartPulse size={16} aria-hidden="true" /></i>
      보건실 관리
    </div>
    <a className={`nav-link ${path === 'dashboard' ? 'active' : ''}`} href="#/dashboard">
      <House size={16} aria-hidden="true" />
      대시보드
    </a>
    {NAV.map((g) => (
      <div className="nav-group" key={g.group}>
        <h3>{g.group}</h3>
        {g.items.map((i) => (
          <a key={i.path} className={`nav-link ${path === i.path ? 'active' : ''}`} href={`#/${i.path}`}>
            <Icon path={i.path} />
            {i.label}
          </a>
        ))}
      </div>
    ))}
    <div className="nav-bottom">
      <a className={`nav-link ${path === 'settings' ? 'active' : ''}`} href="#/settings">
        <Settings size={16} aria-hidden="true" />
        설정
      </a>
      <button type="button" className="nav-link w-full text-left" onClick={logout}>
        <LogOut size={16} aria-hidden="true" />
        로그아웃
      </button>
    </div>
  </aside>
  )
}
