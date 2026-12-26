import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import { api } from '../../api';
import { Avatar, Badge, PageHeader, Spinner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { inr, prettyDate } from '../../lib/format';

const STATS = [
  ['total', 'Staff Count'],
  ['present', 'In Today'],
  ['absent', 'Not In'],
  ['halfDay', 'Half Shift'],
  ['late', 'Late In'],
  ['onLeave', 'Approved Leave'],
];

export default function ManagerDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/dashboard/manager').then(setData).catch((err) => setError(err.message));
    const timer = setInterval(() => {
      api('/dashboard/manager').then(setData).catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, []);

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <Spinner />;

  return (
    <div>
      <PageHeader
        eyebrow="Manager"
        title={`Hello, ${user?.name?.split(' ')[0]}`}
        subtitle="Today's punch-in status, tasks, and pending approvals for the employees who report to you."
        actions={
          <Link to="/manager/attendance" className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
            Open attendance register
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {STATS.map(([key, label]) => (
          <Link
            key={key}
            to="/manager/attendance"
            className="group relative cursor-pointer rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{data.stats[key]}</p>
            <ArrowUpRight size={13} className="absolute bottom-3 right-3 text-slate-300 transition group-hover:text-teal-600" />
          </Link>
        ))}
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Team attendance, last 7 days</h2>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.attendanceTrend}>
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="present" fill="#0f766e" radius={[6, 6, 0, 0]} />
              <Bar dataKey="absent" fill="#fda4af" radius={[6, 6, 0, 0]} />
              <Bar dataKey="leave" fill="#7dd3fc" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Link to="/manager/tasks" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Tasks</h2>
            <span className="flex items-center gap-1 text-sm font-semibold text-teal-700">
              Open <ArrowUpRight size={14} className="transition group-hover:text-teal-600" />
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <p className="text-slate-500">Total <span className="font-semibold text-slate-900">{data.taskSummary.total}</span></p>
            <p className="text-slate-500">Pending <span className="font-semibold text-amber-700">{data.taskSummary.pending}</span></p>
            <p className="text-slate-500">In-progress <span className="font-semibold text-sky-700">{data.taskSummary.inProgress}</span></p>
            <p className="text-slate-500">Completed <span className="font-semibold text-emerald-700">{data.taskSummary.completed}</span></p>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {data.recentTasks.map((task) => (
              <li key={task._id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="truncate">{task.title}</span>
                <Badge value={task.status} />
              </li>
            ))}
            {data.recentTasks.length === 0 && <li className="text-slate-400">No tasks assigned yet.</li>}
          </ul>
        </Link>

        <Link to="/manager/leaves" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Leave requests</h2>
            <span className="flex items-center gap-1 text-sm font-semibold text-teal-700">
              {data.approvals.leaves} pending <ArrowUpRight size={14} className="transition group-hover:text-teal-600" />
            </span>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {data.pendingLeaves.map((leave) => (
              <li key={leave._id} className="rounded-xl bg-slate-50 px-3 py-2">
                <p className="font-medium">{leave.employeeId?.name}</p>
                <p className="text-xs text-slate-500">
                  {leave.leaveType} · {prettyDate(leave.startDate)} – {prettyDate(leave.endDate)}
                </p>
              </li>
            ))}
            {data.pendingLeaves.length === 0 && <li className="text-slate-400">Nothing awaiting review.</li>}
          </ul>
        </Link>

        <Link to="/manager/expenses" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500/40 hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Expense claims</h2>
            <span className="flex items-center gap-1 text-sm font-semibold text-teal-700">
              {data.approvals.expenses} pending <ArrowUpRight size={14} className="transition group-hover:text-teal-600" />
            </span>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {data.pendingExpenses.map((expense) => (
              <li key={expense._id} className="rounded-xl bg-slate-50 px-3 py-2">
                <p className="font-medium">{expense.employeeId?.name} · {inr(expense.amount)}</p>
                <p className="text-xs text-slate-500">{expense.category} · {prettyDate(expense.expenseDate)}</p>
              </li>
            ))}
            {data.pendingExpenses.length === 0 && <li className="text-slate-400">Nothing awaiting review.</li>}
          </ul>
        </Link>
      </div>

      <Link
        to="/manager/attendance"
        className="group mt-4 block cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-emerald-500/40 hover:shadow-md"
      >
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-semibold">Today</h2>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-teal-700">
            Full register <ArrowUpRight size={14} className="transition group-hover:text-teal-600" />
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {['Employee', 'Punch in', 'Punch out', 'Hours', 'Status'].map((heading) => (
                  <th key={heading} className="px-5 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.employee._id} className="border-t border-slate-100">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={row.employee.name} src={row.employee.profilePhoto} size="h-9 w-9" />
                      <div>
                        <p className="font-medium">{row.employee.name}</p>
                        <p className="text-xs text-slate-400">{row.employee.designation} · {row.employee.employeeId}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">{row.attendance?.punchInTime || '—'}</td>
                  <td className="px-5 py-3">{row.attendance?.punchOutTime || '—'}</td>
                  <td className="px-5 py-3">{row.attendance?.totalHours || '—'}</td>
                  <td className="px-5 py-3"><Badge value={row.status} /></td>
                </tr>
              ))}
              {data.rows.length === 0 && (
                <tr><td className="px-5 py-8 text-slate-400" colSpan={5}>No employees are assigned to you yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Link>
    </div>
  );
}
