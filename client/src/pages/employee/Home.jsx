import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck, ClipboardList, FileText, ListTodo, Receipt, Wallet } from 'lucide-react';
import { api } from '../../api';
import { Badge, Spinner } from '../../components/ui';
import WebcamPunch from '../../components/WebcamPunch';
import { useAuth } from '../../context/AuthContext';
import { inr, prettyDate, todayInput } from '../../lib/format';
import { isWorkshopLead } from '../../lib/workshop';

const CLAIM_LABELS = { Expense: 'Expense', Advance: 'Advance / loan' };

export default function EmployeeHome() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [dailyWork, setDailyWork] = useState(null);
  const [advances, setAdvances] = useState([]);
  const [team, setTeam] = useState(null);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const workshopLead = isWorkshopLead(user);

  useEffect(() => {
    Promise.all([
      api('/dashboard/employee'),
      api('/tasks'),
      api('/daily-work'),
      api('/advances'),
    ])
      .then(([dashboard, taskData, dailyData, advanceData]) => {
        setData(dashboard);
        setTasks(taskData.tasks || []);
        setDailyWork(dailyData);
        setAdvances(advanceData.advances || []);
      })
      .catch((err) => setError(err.message));
  }, [refreshKey]);

  useEffect(() => {
    if (!workshopLead) {
      setTeam(null);
      return;
    }
    api('/attendance/team')
      .then(setTeam)
      .catch(() => setTeam(null));
  }, [workshopLead, refreshKey]);

  const pendingTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status !== 'Completed')
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        .slice(0, 3),
    [tasks],
  );

  const todayWork = useMemo(() => {
    const works = dailyWork?.dailyWorks || [];
    return works.find((work) => String(work.date).slice(0, 10) === todayInput()) || null;
  }, [dailyWork]);

  const recentClaims = useMemo(() => {
    const expenses = (data?.recentExpenses || []).map((expense) => ({
      key: `expense-${expense._id}`,
      kind: 'Expense',
      title: expense.category,
      detail: expense.projectName || expense.description,
      amount: expense.amount,
      status: expense.status,
      date: expense.createdAt || expense.expenseDate,
      to: '/employee/expenses',
    }));
    const advancesList = advances.slice(0, 3).map((advance) => ({
      key: `advance-${advance._id}`,
      kind: 'Advance',
      title: 'Salary advance / loan',
      detail: `${advance.installments} month repayment`,
      amount: advance.amount,
      status: advance.status,
      date: advance.createdAt,
      to: '/employee/advance-payment',
    }));
    return [...expenses, ...advancesList]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 4);
  }, [data, advances]);

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <Spinner />;

  const leaveRemaining = data.leaveBalances.reduce((total, item) => total + item.remaining, 0);

  const links = [
    ['/employee/attendance', 'Mark attendance', 'Camera-verified punch in and punch out', CalendarCheck],
    ['/employee/tasks', 'My tasks', `${data.tasks.pending} pending · ${data.tasks.inProgress} in progress`, ListTodo],
    ['/employee/daily-work', 'Submit daily work', "Today's end-of-day report for your manager", FileText],
    ['/employee/leave', 'Apply for leave', 'Casual, sick, comp off, earned', ClipboardList],
    ['/employee/expenses', 'Upload a bill', 'Images or PDFs up to 5MB', Receipt],
  ];

  return (
    <div>
      <header className="pb-2 pt-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">KP Industries</p>
        <h1 className="mt-1.5 text-2xl font-semibold leading-snug tracking-tight">Hello, {user?.name?.split(' ')[0]}</h1>
        <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-500">
          {user?.designation} · {user?.department} · ID {user?.employeeId}
        </p>
      </header>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <Link
          to="/employee/daily-work"
          className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md lg:col-span-12"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Daily work</p>
              <p className="mt-1 text-xs text-slate-500">Today's update to your manager</p>
            </div>
            <Badge value={todayWork ? (todayWork.status === 'reviewed' ? 'Reviewed' : 'Submitted') : 'Pending'} />
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {todayWork
              ? todayWork.status === 'reviewed'
                ? 'Reviewed by your reporting manager.'
                : 'Submitted and awaiting review.'
              : 'Not submitted yet for today.'}
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
            {todayWork ? 'Update daily work' : 'Submit daily work'} <ArrowUpRight size={14} className="transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <WebcamPunch onPunched={() => setRefreshKey((key) => key + 1)} />
        </div>
        <Link
          to="/employee/attendance"
          className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Today's attendance</h2>
            <span className="flex items-center gap-1 text-xs font-semibold text-teal-700">
              Details <ArrowUpRight size={13} className="transition group-hover:text-teal-600" />
            </span>
          </div>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <Badge value={data.today?.punchInTime || data.today?.punchOutTime ? data.today.status : 'Not punched in'} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Punch in</span>
              <span className="font-semibold">{data.today?.punchInTime || '—'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Punch out</span>
              <span className="font-semibold">{data.today?.punchOutTime || '—'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Hours</span>
              <span className="font-semibold">{data.today?.totalHours || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Location</span>
              {data.today?.punchInLat != null ? (
                <a
                  className="truncate font-semibold text-teal-700 underline"
                  href={`https://www.google.com/maps?q=${data.today.punchInLat},${data.today.punchInLng}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => event.stopPropagation()}
                >
                  Lat: {Number(data.today.punchInLat).toFixed(4)}, Lng: {Number(data.today.punchInLng).toFixed(4)}
                </a>
              ) : (
                <span className="font-semibold text-slate-400">—</span>
              )}
            </div>
          </div>
        </Link>
      </div>

      {workshopLead && team && (
        <Link
          to="/employee/attendance"
          className="group mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm transition hover:border-teal-300 hover:shadow-md"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Workshop attendance</p>
            <p className="text-xs text-slate-500">Helper · Labour · Welder team — today</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-inset ring-emerald-200">{team.stats.present} in</span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 ring-1 ring-inset ring-slate-200">{team.stats.notIn} not in</span>
            <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 ring-1 ring-inset ring-rose-200">{team.stats.absent} absent</span>
            <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-sky-700 ring-1 ring-inset ring-sky-200">{team.stats.onLeave} on leave</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {team.rows.slice(0, 8).map((row) => (
              <span
                key={row.employee._id}
                className={`rounded-md px-2 py-1 text-[11px] font-medium ring-1 ring-inset ${
                  row.attendance?.punchInTime
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-slate-50 text-slate-500 ring-slate-200'
                }`}
              >
                {row.employee.name.split(' ')[0]}
              </span>
            ))}
            {team.rows.length > 8 && (
              <span className="text-[11px] font-semibold text-slate-400">+{team.rows.length - 8} more</span>
            )}
          </div>
          <span className="flex items-center gap-1 text-xs font-semibold text-teal-700">
            View all <ArrowUpRight size={13} className="transition group-hover:text-teal-600" />
          </span>
        </Link>
      )}

      <div className="mt-4 grid auto-rows-fr gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {links.map(([to, title, subtitle, Icon]) => (
          <Link
            key={to}
            to={to}
            className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-500/40 hover:shadow-md"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-teal-700">
              <Icon size={18} />
            </span>
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Link to="/employee/tasks" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Pending tasks due soon</h2>
            <span className="flex items-center gap-1 text-xs font-semibold text-teal-700">
              View all <ArrowUpRight size={13} className="transition group-hover:text-teal-600" />
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {pendingTasks.length === 0 && <p className="text-sm text-slate-400">Nothing pending — you're clear.</p>}
            {pendingTasks.map((task) => (
              <div key={task._id} className="rounded-xl bg-slate-50 px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{task.title}</p>
                  <Badge value={task.priority} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Due {prettyDate(task.dueDate)}
                  {task.targetDate ? ` · target ${prettyDate(task.targetDate)}` : ''}
                </p>
              </div>
            ))}
          </div>
        </Link>

        <Link to="/employee/leave" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Leave balance</h2>
            <span className="flex items-center gap-1 text-xs font-semibold text-teal-700">
              {leaveRemaining} days left <ArrowUpRight size={13} className="transition group-hover:text-teal-600" />
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {data.leaveBalances.slice(0, 4).map((item) => (
              <div key={item.type}>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">{item.type}</span>
                  <span className="font-semibold text-slate-700">{item.remaining} <span className="font-normal text-slate-400">/ {item.entitled}</span></span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full bg-teal-600" style={{ width: `${Math.min(100, (item.used / (item.entitled || 1)) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
            Apply for leave <ArrowUpRight size={12} className="transition group-hover:text-teal-600" />
          </span>
        </Link>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent expenses & advances</h2>
            <Wallet size={16} className="text-slate-400" />
          </div>
          <div className="mt-3 space-y-2.5">
            {recentClaims.length === 0 && <p className="text-sm text-slate-400">No recent claims.</p>}
            {recentClaims.map((claim) => (
              <Link key={claim.key} to={claim.to} className="block rounded-xl bg-slate-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{CLAIM_LABELS[claim.kind]} · {inr(claim.amount)}</p>
                  <Badge value={claim.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">{claim.detail || claim.title}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
