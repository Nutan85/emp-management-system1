import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { Alert, Avatar, Badge, Modal, PageHeader, Spinner, btnGhost, btnPrimary, inputClass, labelClass } from '../../components/ui';
import RegularizationPanel from '../../components/RegularizationPanel';
import { currentMonthInput, prettyDate, todayInput } from '../../lib/format';

const STATS = [
  ['total', 'Staff Count', 'All'],
  ['present', 'In Today', 'Present'],
  ['absent', 'Not In', 'Absent'],
  ['halfDay', 'Half Shift', 'Half Day'],
  ['late', 'Late In', 'Late Commers'],
  ['onLeave', 'Approved Leave', 'On Leave'],
];

const MONTH_STATS = [
  ['present', 'In', 'Present'],
  ['absent', 'Not In', 'Absent'],
  ['halfDay', 'Half Shift', 'Half Day'],
  ['late', 'Late In', 'Late Commers'],
  ['onLeave', 'Approved Leave', 'On Leave'],
];

function monthRange(month) {
  const [year, mon] = month.split('-').map(Number);
  const last = new Date(year, mon, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

function GeoLink({ lat, lng, label }) {
  if (lat == null) return null;
  return (
    <a
      className="text-xs font-semibold text-teal-700 underline"
      href={`https://www.google.com/maps?q=${lat},${lng}`}
      target="_blank"
      rel="noreferrer"
    >
      {label}
    </a>
  );
}

export default function AdminAttendance() {
  const [date, setDate] = useState(todayInput());
  const [managerId, setManagerId] = useState('');
  const [managers, setManagers] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState(null);
  const [remark, setRemark] = useState(null);
  const [text, setText] = useState('');
  const [shot, setShot] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [view, setView] = useState('register');
  const [mode, setMode] = useState('day');
  const [month, setMonth] = useState(currentMonthInput());
  const [monthData, setMonthData] = useState(null);
  const [toggling, setToggling] = useState('');

  async function load(nextDate = date, nextManagerId = managerId) {
    setError('');
    if (!nextDate) return;
    try {
      const params = new URLSearchParams({ date: nextDate });
      if (nextManagerId) params.set('managerId', nextManagerId);
      setData(await api(`/attendance?${params.toString()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadMonth(nextMonth = month, nextManagerId = managerId) {
    setError('');
    if (!nextMonth) return;
    try {
      const { from, to } = monthRange(nextMonth);
      const params = new URLSearchParams({ from, to });
      if (nextManagerId) params.set('managerId', nextManagerId);
      setMonthData(await api(`/attendance?${params.toString()}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (mode === 'day') load(date, managerId);
    else loadMonth(month, managerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, managerId, mode, month]);

  const monthRows = useMemo(() => {
    const rows = monthData?.rows || [];
    const byEmployee = new Map();
    for (const row of rows) {
      const key = String(row.employee._id);
      if (!byEmployee.has(key)) {
        byEmployee.set(key, { employee: row.employee, counts: { Present: 0, Absent: 0, 'Half Day': 0, 'Late Commers': 0, 'On Leave': 0 }, total: 0 });
      }
      const entry = byEmployee.get(key);
      entry.counts[row.status] = (entry.counts[row.status] || 0) + 1;
      entry.total += 1;
    }
    return [...byEmployee.values()];
  }, [monthData]);

  const monthStats = useMemo(() => {
    const rows = monthData?.rows || [];
    const count = (status) => rows.filter((row) => row.status === status).length;
    return {
      present: count('Present'),
      absent: count('Absent'),
      halfDay: count('Half Day'),
      late: count('Late Commers'),
      onLeave: count('On Leave'),
      total: monthRows.length ? rows.length : 0,
    };
  }, [monthData, monthRows]);

  async function setDayStatus(row, status) {
    setToggling(`${row.employee._id}-${status}`);
    setError('');
    try {
      await api('/attendance/log', {
        method: 'PUT',
        body: {
          employeeId: row.employee._id,
          date,
          status,
          punchInTime: row.attendance?.punchInTime || '',
          punchOutTime: row.attendance?.punchOutTime || '',
          totalHours: row.attendance?.totalHours || '',
          breakHours: row.attendance?.breakHours || '',
        },
      });
      await load(date, managerId);
    } catch (err) {
      setError(err.message);
    } finally {
      setToggling('');
    }
  }

  useEffect(() => {
    api('/employees?role=manager').then((result) => setManagers(result.employees)).catch(() => {});
  }, []);

  async function markAll() {
    if (!window.confirm('Mark every active employee present for this date? People already on leave stay on leave.')) return;
    try {
      setData(await api('/attendance/mark-all', { method: 'POST', body: { date, managerId } }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveRemark(event) {
    event.preventDefault();
    try {
      await api('/attendance/remark', {
        method: 'POST',
        body: { employeeId: remark.employee._id, date, text },
      });
      setRemark(null);
      setText('');
      load(date, managerId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function openLogs(employeeId) {
    try {
      setLogs(await api(`/attendance/logs/${employeeId}`));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Daily control"
        title="Attendance Management"
        subtitle="Punch-in and punch-out register with camera snapshots, remarks, and a mark-all action."
        actions={
          <>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[['day', 'Day-wise'], ['month', 'Month-wise']].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMode(value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mode === value ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select className={inputClass} value={managerId} onChange={(event) => setManagerId(event.target.value)}>
              <option value="">All managers</option>
              {managers.map((manager) => (
                <option key={manager._id} value={manager._id}>{manager.name}</option>
              ))}
            </select>
            {mode === 'day' ? (
              <>
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
                <button type="button" className={btnPrimary} onClick={markAll} disabled={!date}>Mark All</button>
              </>
            ) : (
              <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className={inputClass} />
            )}
          </>
        }
      />
      <Alert>{error}</Alert>

      <div className="mb-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {[
          ['register', 'Attendance register'],
          ['regularization', 'Regularization requests'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setView(value)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              view === value ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'regularization' ? (
        <RegularizationPanel admin />
      ) : mode === 'month' ? (
        !monthData ? (
          <Spinner />
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {MONTH_STATS.map(([key, label, value]) => {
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
                    <p className="mt-1 text-2xl font-semibold">{monthStats[key]}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      {['Employee', 'In', 'Not In', 'Half Shift', 'Late In', 'Approved Leave', 'Days marked'].map((heading) => (
                        <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthRows.map((entry) => (
                      <tr key={entry.employee._id} className="border-t border-slate-100">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={entry.employee.name} src={entry.employee.profilePhoto} size="h-9 w-9" />
                            <div>
                              <p className="font-medium">{entry.employee.name}</p>
                              <p className="text-xs text-slate-400">{entry.employee.designation} · {entry.employee.employeeId}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">{entry.counts.Present || 0}</td>
                        <td className="px-4 py-3 font-semibold text-rose-700">{entry.counts.Absent || 0}</td>
                        <td className="px-4 py-3 font-semibold text-amber-700">{entry.counts['Half Day'] || 0}</td>
                        <td className="px-4 py-3 font-semibold text-orange-700">{entry.counts['Late Commers'] || 0}</td>
                        <td className="px-4 py-3 font-semibold text-sky-700">{entry.counts['On Leave'] || 0}</td>
                        <td className="px-4 py-3 text-slate-500">{entry.total}</td>
                      </tr>
                    ))}
                    {monthRows.length === 0 && (
                      <tr>
                        <td className="px-4 py-8 text-sm text-slate-400" colSpan={7}>No employees in scope for this month.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      ) : !data ? (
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
            <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">For payroll</span><span className="ml-2 font-semibold">{data.stats.latePenaltyAbsentDays ?? 0} absent day(s) penalty</span></p>
            <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Qualified overtime</span><span className="ml-2 font-semibold">{data.stats.overtimeHours ?? 0} h</span></p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Showing {statusFilter === 'All' ? 'everyone' : statusFilter} ·{' '}
              {statusFilter === 'All' ? data.rows.length : data.rows.filter((row) => row.status === statusFilter).length} employee(s)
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
                    {['Employee', 'Punch in', 'Punch out', 'Hours', 'Break', 'Late', 'Overtime / reason', 'Status', 'Snapshot', 'Actions'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(statusFilter === 'All' ? data.rows : data.rows.filter((row) => row.status === statusFilter)).map((row) => (
                    <tr key={row.employee._id} className="border-t border-slate-100">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={row.employee.name} src={row.employee.profilePhoto} size="h-9 w-9" />
                          <div>
                            <p className="font-medium">{row.employee.name}</p>
                            <p className="text-xs text-slate-400">{row.employee.designation} · {row.employee.employeeId}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {row.attendance?.punchInTime || '—'}
                        <GeoLink lat={row.attendance?.punchInLat} lng={row.attendance?.punchInLng} label="map" />
                      </td>
                      <td className="px-4 py-3">
                        {row.attendance?.punchOutTime || '—'}
                        <GeoLink lat={row.attendance?.punchOutLat} lng={row.attendance?.punchOutLng} label="map" />
                      </td>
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
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <Badge value={row.status} />
                          <button
                            type="button"
                            title="Mark Present"
                            disabled={Boolean(toggling) || row.status === 'Present'}
                            onClick={() => setDayStatus(row, 'Present')}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-40"
                          >
                            P
                          </button>
                          <button
                            type="button"
                            title="Mark Absent"
                            disabled={Boolean(toggling) || row.status === 'Absent'}
                            onClick={() => setDayStatus(row, 'Absent')}
                            className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40"
                          >
                            A
                          </button>
                        </div>
                      </td>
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
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={btnGhost} onClick={() => openLogs(row.employee._id)}>View Logs</button>
                          <button type="button" className={btnGhost} onClick={() => { setRemark(row); setText(''); }}>Add Remark</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {(statusFilter === 'All' ? data.rows : data.rows.filter((row) => row.status === statusFilter)).length === 0 && (
                    <tr>
                      <td className="px-4 py-8 text-sm text-slate-400" colSpan={10}>
                        {data.rows.length ? `No ${statusFilter.toLowerCase()} records for this date.` : 'No active employees found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {remark && (
        <Modal title={`Remark · ${remark.employee.name}`} onClose={() => setRemark(null)}>
          <form onSubmit={saveRemark} className="space-y-4">
            <label className="block">
              <span className={labelClass}>Note for {prettyDate(date)}</span>
              <textarea className={inputClass} rows={4} value={text} onChange={(event) => setText(event.target.value)} required />
            </label>
            <button className={btnPrimary} type="submit">Save remark</button>
          </form>
        </Modal>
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
