import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Alert, Avatar, Badge, Modal, PageHeader, Spinner, btnGhost, inputClass } from '../../components/ui';
import { currentMonthInput, prettyDate, todayInput } from '../../lib/format';

const STATS = [
  ['total', 'Staff Count', 'All'],
  ['present', 'In Today', 'Present'],
  ['absent', 'Not In', 'Absent'],
  ['halfDay', 'Half Shift', 'Half Day'],
  ['late', 'Late In', 'Late Commers'],
  ['onLeave', 'Approved Leave', 'On Leave'],
];

const PERIODS = ['Daily', 'Weekly', 'Monthly'];

const dateKey = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function weekRange(value) {
  const date = new Date(`${value}T12:00:00`);
  const offset = (date.getDay() + 6) % 7;
  const start = new Date(date);
  start.setDate(start.getDate() - offset);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { from: dateKey(start), to: dateKey(end) };
}

function monthRange(value) {
  const [year, month] = value.split('-').map(Number);
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);
  return { from: dateKey(start), to: dateKey(end) };
}

export default function ManagerAttendance() {
  const [period, setPeriod] = useState('Daily');
  const [day, setDay] = useState(todayInput());
  const [weekDay, setWeekDay] = useState(todayInput());
  const [month, setMonth] = useState(currentMonthInput());
  const [statusFilter, setStatusFilter] = useState('All');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState(null);
  const [shot, setShot] = useState('');

  async function load() {
    setError('');
    try {
      if (period === 'Daily') {
        if (!day) return;
        setData(await api(`/attendance?date=${day}`));
        return;
      }
      if (period === 'Weekly' && !weekDay) return;
      if (period === 'Monthly' && !month) return;
      const range = period === 'Weekly' ? weekRange(weekDay) : monthRange(month);
      setData(await api(`/attendance?from=${range.from}&to=${range.to}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [period, day, weekDay, month]);

  async function openLogs(employeeId) {
    try {
      setLogs(await api(`/attendance/logs/${employeeId}`));
    } catch (err) {
      setError(err.message);
    }
  }

  const rows = data?.rows || [];
  const visibleRows = statusFilter === 'All' ? rows : rows.filter((row) => row.status === statusFilter);
  const rangeLabel = period === 'Daily'
    ? prettyDate(day)
    : period === 'Weekly'
      ? `${prettyDate(`${weekRange(weekDay).from}T12:00:00`)} – ${prettyDate(`${weekRange(weekDay).to}T12:00:00`)}`
      : prettyDate(`${monthRange(month).from}T12:00:00`).replace(/^\d{2} /, '');

  return (
    <div>
      <PageHeader
        eyebrow="Team"
        title="Team Attendance"
        subtitle="Punch-in and punch-out records for employees assigned to you, filtered by day, week or month."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              {PERIODS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPeriod(value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    period === value ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
            {period === 'Daily' && (
              <input type="date" value={day} max={todayInput()} onChange={(event) => setDay(event.target.value)} className={inputClass} />
            )}
            {period === 'Weekly' && (
              <input type="date" value={weekDay} onChange={(event) => setWeekDay(event.target.value)} className={inputClass} />
            )}
            {period === 'Monthly' && (
              <input type="month" value={month} max={currentMonthInput()} onChange={(event) => setMonth(event.target.value)} className={inputClass} />
            )}
          </div>
        }
      />
      <Alert>{error}</Alert>
      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {STATS.map(([key, label, value]) => {
              const active = statusFilter === value;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={`rounded-2xl border bg-white px-4 py-4 text-left shadow-sm transition hover:border-teal-300 hover:shadow-md ${
                    active ? 'border-teal-500 ring-2 ring-teal-500/15' : 'border-slate-200'
                  }`}
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-1 text-2xl font-semibold">{data.stats[key]}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm sm:grid-cols-3">
            <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Late marks</span><span className="ml-2 font-semibold">{data.stats.lateCount ?? 0}</span></p>
            <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Late penalty</span><span className="ml-2 font-semibold">{data.stats.latePenaltyAbsentDays ?? 0} absent day(s)</span></p>
            <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Qualified overtime</span><span className="ml-2 font-semibold">{data.stats.overtimeHours ?? 0} h</span></p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {rangeLabel} · showing {statusFilter === 'All' ? 'everyone' : statusFilter} · {visibleRows.length} row{visibleRows.length === 1 ? '' : 's'}
            </p>
            {statusFilter !== 'All' && (
              <button type="button" className="text-xs font-semibold text-teal-700" onClick={() => setStatusFilter('All')}>
                Clear filter
              </button>
            )}
          </div>

          <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {['Date', 'Employee', 'Punch in', 'Punch out', 'Hours', 'Break', 'Late', 'Overtime / reason', 'Status', 'Snapshot', 'Actions'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.date ? `${row.date}-${row.employee._id}` : row.employee._id} className="border-t border-slate-100">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                        {prettyDate(row.date || day)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={row.employee.name} src={row.employee.profilePhoto} size="h-9 w-9" />
                          <div>
                            <p className="font-medium">{row.employee.name}</p>
                            <p className="text-xs text-slate-400">{row.employee.designation} · {row.employee.employeeId}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{row.attendance?.punchInTime || '—'}</td>
                      <td className="px-4 py-3">{row.attendance?.punchOutTime || '—'}</td>
                      <td className="px-4 py-3">{row.attendance?.totalHours || '—'}</td>
                      <td className="px-4 py-3">{row.attendance?.breakHours || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {row.attendance?.isLate || row.status === 'Late Commers' ? (
                          <span className="font-semibold text-orange-700">Late by {row.attendance?.lateMinutes || 0} min</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="min-w-[190px] px-4 py-3">
                        {row.attendance?.overtimeMinutes || row.attendance?.overtimeReason ? (
                          <>
                            {row.attendance.overtimeMinutes ? (
                              <p className="font-semibold text-indigo-700">
                                {Math.round((row.attendance.overtimeMinutes / 60) * 10) / 10} h qualified
                              </p>
                            ) : null}
                            <p className="mt-0.5 text-xs text-slate-500">
                              {row.attendance.overtimeReason || 'No reason recorded'}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3"><Badge value={row.status} /></td>
                      <td className="px-4 py-3">
                        {row.attendance?.snapshotUrl ? (
                          <button type="button" onClick={() => setShot(row.attendance.snapshotUrl)}>
                            <img src={row.attendance.snapshotUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                          </button>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button type="button" className={btnGhost} onClick={() => openLogs(row.employee._id)}>View Logs</button>
                      </td>
                    </tr>
                  ))}
                  {visibleRows.length === 0 && (
                    <tr>
                      <td className="px-4 py-8 text-slate-400" colSpan={11}>
                        {rows.length ? `No ${statusFilter.toLowerCase()} records in this period.` : 'No employees are assigned to you yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {logs && (
        <Modal title={`Logs · ${logs.employee.name}`} onClose={() => setLogs(null)} wide>
          <div className="space-y-3">
            {logs.logs.map((log) => (
              <div key={log._id} className="rounded-xl border border-slate-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{prettyDate(log.date)}</p>
                  <Badge value={log.status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {log.punchInTime || '—'} → {log.punchOutTime || '—'} · {log.totalHours || '—'} · break {log.breakHours || '—'}
                </p>
                {(log.isLate || log.status === 'Late Commers') && (
                  <p className="mt-1 text-sm font-semibold text-orange-700">
                    Late by {log.lateMinutes || 0} min (late after 10:00 AM)
                  </p>
                )}
                {(log.overtimeMinutes > 0 || log.overtimeReason) && (
                  <p className="mt-1 text-sm text-indigo-700">
                    {log.overtimeMinutes > 0
                      ? `Qualified overtime ${Math.round((log.overtimeMinutes / 60) * 10) / 10} h`
                      : 'Overtime under 1 h (unqualified)'}
                    {' · reason: '}
                    {log.overtimeReason || '—'}
                  </p>
                )}
                {log.remarks?.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm text-slate-600">
                    {log.remarks.map((item) => (
                      <li key={item._id}>“{item.text}” — {item.authorName}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {logs.logs.length === 0 && <p className="text-sm text-slate-400">No logs yet.</p>}
          </div>
        </Modal>
      )}

      {shot && (
        <Modal title="Attendance snapshot" onClose={() => setShot('')}>
          <img src={shot} alt="Attendance snapshot" className="w-full rounded-xl" />
        </Modal>
      )}
    </div>
  );
}
