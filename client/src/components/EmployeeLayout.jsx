import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Banknote, CalendarCheck, ChevronRight, ClipboardList, FileText, LayoutDashboard, ListTodo, LogOut, Menu, MessageCircle, Receipt, ScrollText, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../lib/permissions';
import ModuleGate from './ModuleGate';
import EmployeeProfileDrawer from './EmployeeProfileDrawer';
import { Avatar } from './ui';

const LINKS = [
  { to: '/employee', label: 'Overview', module: 'dashboard', icon: LayoutDashboard, end: true },
  { to: '/employee/attendance', module: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/employee/tasks', module: 'tasks', label: 'My Tasks', icon: ListTodo },
  { to: '/employee/daily-work', module: 'dailyWork', label: 'Daily Work', icon: FileText },
  { to: '/employee/leave', module: 'leaves', label: 'Leave', icon: ClipboardList },
  { to: '/employee/expenses', module: 'expenses', label: 'Expenses', icon: Receipt },
  { to: '/employee/advance-payment', module: 'advances', label: 'Advance Payment', icon: Banknote },
  { to: '/employee/payment', module: 'payroll', label: 'Payment', icon: Wallet },
  { to: '/employee/chat', module: 'chat', label: 'Chat', icon: MessageCircle },
  { to: '/employee/rules', module: 'dashboard', label: 'Rules & Policies', icon: ScrollText },
];

export default function EmployeeLayout() {
  const { user, logout } = useAuth();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const nav = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#0A0E1A] font-bold text-teal-300">KP</div>
        <div>
          <p className="text-sm font-semibold leading-tight text-slate-900">KP Industries</p>
          <p className="text-xs text-slate-500">Employee portal</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {LINKS.filter((link) => can(link.module)).map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-600 hover:bg-slate-50'
              }`
            }
          >
            <link.icon size={18} />
            {link.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50"
          title="Open my profile"
        >
          <Avatar name={user?.name} src={user?.profilePhoto} size="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-800">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">{user?.designation} · ID {user?.employeeId}</p>
          </div>
          <ChevronRight size={15} className="text-slate-400" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f6f7fb]">
      <aside className="fixed inset-y-0 left-0 hidden w-[260px] lg:block">{nav}</aside>
      {open && <button className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-[260px] bg-white transition lg:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        {nav}
      </aside>
      <div className="min-w-0 lg:pl-[260px]">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <button type="button" className="rounded-xl border border-slate-200 p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <p className="text-sm font-medium text-slate-500">KP Technologies · Employee workspace</p>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </header>
        <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-8">
          <ModuleGate><Outlet /></ModuleGate>
        </main>
      </div>
      <EmployeeProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
