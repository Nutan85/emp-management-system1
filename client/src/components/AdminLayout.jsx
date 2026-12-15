import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Banknote,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  FileBarChart,
  FileText,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageCircle,
  Receipt,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PasswordChangeModal from './PasswordChange';
import { MASTER_LINKS } from '../lib/format';

const LINKS = [
  { to: '/admin', label: 'DashBoard', icon: LayoutDashboard, end: true },
  { to: '/admin/attendance', label: 'Attendance Management', icon: CalendarCheck },
  { to: '/admin/employees', label: 'Employee Directory', icon: Users },
  { to: '/admin/reports', label: 'Report Section', icon: FileBarChart },
  { to: '/admin/leaves', label: 'Leave Requests', icon: ClipboardList },
  { to: '/admin/expenses', label: 'Expense Claims', icon: Receipt },
  { to: '/admin/advances', label: 'Advance Requests', icon: Banknote },
  { to: '/admin/payroll', label: 'Payroll', icon: Wallet },
  { to: '/admin/tasks', label: 'Task Management', icon: ListTodo },
  { to: '/admin/daily-work', label: 'Daily Work', icon: FileText },
  { to: '/admin/chat', label: 'Chat', icon: MessageCircle },
];

function SideNav({ onNavigate }) {
  const location = useLocation();
  const manageActive = location.pathname.startsWith('/admin/manage');
  const [manageOpen, setManageOpen] = useState(manageActive);

  useEffect(() => {
    if (manageActive) setManageOpen(true);
  }, [manageActive]);

  const itemClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
      isActive ? 'bg-white/10 text-white shadow-inner' : 'text-slate-400 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <div className="flex h-full flex-col bg-[#0A0E1A] text-white">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-500 font-bold text-[#0A0E1A]">KP</div>
        <div>
          <p className="text-sm font-semibold leading-tight">KP Industries</p>
          <p className="text-xs text-slate-400">KP Technologies</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Workspace</p>
        {LINKS.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} className={itemClass} onClick={onNavigate}>
            <link.icon size={18} />
            <span>{link.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setManageOpen((open) => !open)}
          className={`mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
            manageActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'
          }`}
        >
          <ChevronDown size={18} className={`transition ${manageOpen ? 'rotate-0' : '-rotate-90'}`} />
          Manage
        </button>
        {manageOpen && (
          <div className="ml-4 space-y-0.5 border-l border-white/10 pl-3">
            {MASTER_LINKS.map(([type, label]) => (
              <NavLink
                key={type}
                to={`/admin/manage/${type}`}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-teal-500/15 text-teal-200' : 'text-slate-400 hover:text-white'}`
                }
              >
                {label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
      <div className="border-t border-white/10 px-5 py-4 text-xs text-slate-500">Enterprise EMS · Payroll & attendance</div>
    </div>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  function search(event) {
    event.preventDefault();
    navigate(`/admin/employees?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <div className="min-h-screen bg-[#f3f5f9]">
      <aside className="fixed inset-y-0 left-0 hidden w-[268px] lg:block">
        <SideNav />
      </aside>
      {open && <button className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-[268px] transition lg:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <SideNav onNavigate={() => setOpen(false)} />
      </aside>
      <div className="lg:pl-[268px]">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <button type="button" className="rounded-xl border border-slate-200 p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <form onSubmit={search} className="relative hidden max-w-md flex-1 md:block">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search employees, ID, designation"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:bg-white"
            />
          </form>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-800">{user?.name}</p>
              <p className="text-xs text-slate-400">Admin · {user?.employeeId}</p>
            </div>
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              title="Change password"
            >
              <KeyRound size={16} />
              <span className="hidden sm:inline">Password</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
      <PasswordChangeModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
