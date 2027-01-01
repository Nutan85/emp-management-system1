import { Fragment, useEffect, useState } from 'react';
import { api } from '../api';
import { Avatar, Badge, Field, Modal, btnGhost, btnPrimary, inputClass } from './ui';
import { currentMonthInput, prettyDate, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { CheckCircle2, MapPin, Pencil, Search, X, XCircle } from 'lucide-react';

const DAY_CARDS = [
  ['total', 'Staff Count'],
  ['present', 'In Today'],
  ['notIn', 'Not In'],
  ['halfDay', 'Half Shift'],
  ['late', 'Late In'],
  ['onLeave', 'Approved Leave'],
];

const MONTH_CARDS = [
  ['total', 'Staff Count'],
  ['present', 'Present Days'],
  ['absent', 'Absent Days'],
  ['halfDay', 'Half Days'],
  ['late', 'Late Days'],
  ['onLeave', 'Leave Days'],
];

const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Half Day', 'Late Commers', 'On Leave'];

const toInputTime = (value) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hours += 12;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
};

const toDisplayTime = (value) => {
  if (!value) return '';
  const [hours, minutes] = value.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${String(hours % 12 || 12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${suffix}`;
};

const miniBtn =
  'inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';
const miniBtnDanger =
  'inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50';

function GeoLink({ lat, lng }) {
  if (lat == null) return null;
  return (
    <a
      className="ml-1 text-xs font-semibold text-teal-700 underline"
      href={`https://www.google.com/maps?q=${lat},${lng}`}
      target="_blank"
      rel="noreferrer"
    >
      map
    </a>
  );
}

function StatusBadge({ value }) {
  return <Badge value={value} />;
}

function ReviewBadge({ review }) {
  if (!review?.status) return null;
  return (
    <span className="ml-1.5 inline-flex items-center gap-1">
      <Badge value={review.status} />
      {review.by ? <span className="text-[10px] text-slate-400">by {review.by}</span> : null}
    </span>
  );
}

// Admin-style attendance register scoped to Helper / Labour / Labor / Welder
// for the Workshop Incharge. Day-wise (any date) and month-wise views, with
// mark / approve / reject wired to the backend APIs.
export default function WorkshopTeamRegister() {
  const { user } = useAuth();
  const [mode, setMode] = useState('day');
  const [date, setDate] = useState(todayInput());
  const [month, setMonth] = useState(currentMonthInput());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [query, setQuery] = useState('');
  const [bulkStatus, setBulkStatus] = useState('Present');
  const [detail, setDetail] = useState(null); // { employee, attendance, status, recent, date }
  const [markForm, setMarkForm] = useState(null);
  const [decision, setDecision] = useState(null); // { employeeId, employeeName, date, action, reason }

  async function load() {
    const query = mode === 'day' ? `date=${date}` : `month=${month}`;
    const payload = await api(`/attendance/team?${query}`);
    setData(payload);
    return payload;
  }

  useEffect(() => {
    let cancelled = false;
    setError('');
    setMessage('');
    const query = mode === 'day' ? `date=${date}` : `month=${month}`;
    api(`/attendance/team?${query}`)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err?.message || 'Could not load workshop attendance');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, date, month]);

  const stats = data?.stats || {};
  const cards = mode === 'day' ? DAY_CARDS : MONTH_CARDS;
  const isMonth = data?.mode === 'month';
  const selfId = String(user?._id || user?.id || '');
  const isSelf = (employee) => String(employee?._id || '') === selfId;

  const queryText = query.trim().toLowerCase();
  const visibleRows = !data
    ? []
    : data.rows.filter((row) => {
        if (!queryText) return true;
        const employee = row.employee || {};
        return [employee.name, employee.employeeId, employee.employeeCode, employee.designation]
          .some((field) => String(field || '').toLowerCase().includes(queryText));
      });

  async function submitMarkAll() {
    setBusy('markall');
    setError('');
    setMessage('');
    try {
      const payload = await api('/attendance/mark-all', {
        method: 'POST',
        body: {
          date,
          status: bulkStatus,
          employeeIds: visibleRows.map((row) => row.employee._id),
        },
      });
      setMessage(
        `Marked ${payload.marked ?? visibleRows.length} staff member${(payload.marked ?? visibleRows.length) === 1 ? '' : 's'} as ${payload.status || bulkStatus} for ${prettyDate(date)}.`,
      );
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  function openMark(employee, day, attendance) {
    setMarkForm({
      employeeId: employee._id,
      employeeName: employee.name,
      date: day || date,
      status: attendance?.status && ATTENDANCE_STATUSES.includes(attendance.status) ? attendance.status : 'Present',
      punchInTime: toInputTime(attendance?.punchInTime),
      punchOutTime: toInputTime(attendance?.punchOutTime),
      note: '',
    });
    setError('');
  }

  async function submitMark(event) {
    event.preventDefault();
    setBusy('mark');
    setError('');
    setMessage('');
    try {
      await api('/attendance/log', {
        method: 'PUT',
        body: {
          employeeId: markForm.employeeId,
          date: markForm.date,
          status: markForm.status,
          punchInTime: toDisplayTime(markForm.punchInTime),
          punchOutTime: toDisplayTime(markForm.punchOutTime),
          note: markForm.note.trim(),
        },
      });
      setMessage(`Attendance marked for ${markForm.employeeName}.`);
      setMarkForm(null);
      setDetail(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  function openDecision(employee, day, action) {
    setDecision({ employeeId: employee._id, employeeName: employee.name, date: day, action, reason: '' });
    setError('');
  }

  async function submitDecision(event) {
    event.preventDefault();
    setBusy('decision');
    setError('');
    setMessage('');
    try {
      const payload = await api('/attendance/entry-decision', {
        method: 'POST',
        body: {
          employeeId: decision.employeeId,
          date: decision.date,
          action: decision.action,
          reason: decision.reason.trim(),
        },
      });
      setMessage(payload.message || 'Decision saved.');
      setDecision(null);
      setDetail(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  function openDetail(row, day) {
    setDetail({
      employee: row.employee,
      date: day || date,
      status: row.status,
      attendance: row.attendance,
      recent: row.recent || [],
    });
    setError('');
  }

  function actionButtons(employee, day, attendance, compact = false) {
    if (isSelf(employee)) return null;
    return (
      <div className={`flex flex-wrap gap-1.5 ${compact ? '' : 'mt-2'}`}>
        <button
          type="button"
          className={miniBtn}
          disabled={busy === employee._id}
          onClick={() => openMark(employee, day, attendance)}
        >
          <Pencil size={13} /> {attendance ? 'Edit' : 'Mark'}
        </button>
        {attendance && (
          <>
            <button
              type="button"
              className={miniBtn}
              disabled={busy === employee._id}
              onClick={() => openDecision(employee, day, 'approve')}
            >
              <CheckCircle2 size={13} /> Approve
            </button>
            <button
              type="button"
              className={miniBtnDanger}
              disabled={busy === employee._id}
              onClick={() => openDecision(employee, day, 'reject')}
            >
              <XCircle size={13} /> Reject
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {[['day', 'Day-wise'], ['month', 'Month-wise']].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === value ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === 'day' ? (
          <input type="date" value={date} max={todayInput()} onChange={(event) => setDate(event.target.value)} className={inputClass} />
        ) : (
          <input type="month" value={month} max={currentMonthInput()} onChange={(event) => setMonth(event.target.value)} className={inputClass} />
        )}
        <span className="text-xs text-slate-400">Helper · Labour · Welder staff only</span>
      </div>

      {data && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, ID or designation (Helper, Labour, Welder)"
              className={`${inputClass} min-h-[44px] pl-9 pr-9`}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={15} />
              </button>
            )}
          </div>
          {mode === 'day' && (
            <div className="flex items-center gap-2">
              <select
                value={bulkStatus}
                onChange={(event) => setBulkStatus(event.target.value)}
                className={`${inputClass} min-h-[44px] w-auto`}
                aria-label="Bulk attendance status"
              >
                <option value="Present">Present</option>
                <option value="Half Day">Half Shift</option>
                <option value="Absent">Absent</option>
              </select>
              <button
                type="button"
                className={`${btnPrimary} min-h-[44px] whitespace-nowrap`}
                disabled={busy === 'markall' || visibleRows.length === 0}
                onClick={submitMarkAll}
              >
                {busy === 'markall' ? 'Marking…' : `Mark All${queryText ? ` (${visibleRows.length})` : ''}`}
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}
      {message && (
        <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      {!data && !error && <p className="mt-6 text-sm text-slate-400">Loading…</p>}

      {data && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {cards.map(([key, label]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
                <p className="mt-1 text-2xl font-semibold">{stats[key] ?? 0}</p>
              </div>
            ))}
          </div>

          {isMonth && stats.hours > 0 && (
            <div className="mt-3 grid gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm sm:grid-cols-3">
              <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Total hours</span><span className="ml-2 font-semibold">{stats.hours} h</span></p>
              <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Late days</span><span className="ml-2 font-semibold">{stats.late ?? 0}</span></p>
              <p><span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Staff</span><span className="ml-2 font-semibold">{stats.total ?? 0}</span></p>
            </div>
          )}

          {/* Desktop table */}
          <div className="mt-4 hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {isMonth
                      ? ['Employee', 'In', 'Not In', 'Half Shift', 'Late In', 'Approved Leave', 'Hours', 'Days marked', ''].map((h) => (
                          <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                        ))
                      : ['Employee', 'Punch in', 'Punch out', 'Hours', 'Status', 'Location', 'Snapshot', 'Actions'].map((h) => (
                          <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                        ))}
                  </tr>
                </thead>
                <tbody>
                  {isMonth
                    ? visibleRows.map((row) => {
                        const open = expanded === row.employee._id;
                        const marked = (row.days || []).length;
                        return (
                          <Fragment key={row.employee._id}>
                            <tr
                              className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                              onClick={() => setExpanded(open ? null : row.employee._id)}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <Avatar name={row.employee.name} size="h-9 w-9" />
                                  <div>
                                    <p className="font-medium">{row.employee.name}</p>
                                    <p className="text-xs text-slate-400">{row.employee.designation} · {row.employee.employeeId || row.employee.employeeCode}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-semibold text-emerald-700">{row.stats.present || 0}</td>
                              <td className="px-4 py-3 font-semibold text-rose-700">{row.stats.absent || 0}</td>
                              <td className="px-4 py-3 font-semibold text-amber-700">{row.stats.halfDay || 0}</td>
                              <td className="px-4 py-3 font-semibold text-orange-700">{row.stats.late || 0}</td>
                              <td className="px-4 py-3 font-semibold text-sky-700">{row.stats.onLeave || 0}</td>
                              <td className="px-4 py-3 font-semibold text-teal-700">{row.stats.hours || 0} h</td>
                              <td className="px-4 py-3 text-slate-500">{marked}</td>
                              <td className="px-4 py-3 text-xs font-semibold text-teal-700">{open ? 'Hide' : 'Days'}</td>
                            </tr>
                            {open && (
                              <tr className="border-t border-slate-100 bg-slate-50/60">
                                <td colSpan={9} className="px-4 py-3">
                                  <table className="min-w-full text-left text-xs">
                                    <thead className="text-slate-400">
                                      <tr>
                                        {['Date', 'Status', 'Punch in', 'Punch out', 'Hours', 'Late', 'Location', 'Review', ''].map((h) => (
                                          <th key={h} className="py-1 pr-4 font-semibold">{h}</th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(row.days || []).map((entry) => (
                                        <tr key={entry.date} className="border-t border-slate-100">
                                          <td className="py-1.5 pr-4 font-medium">{prettyDate(entry.date)}</td>
                                          <td className="py-1.5 pr-4"><StatusBadge value={entry.status} /></td>
                                          <td className="py-1.5 pr-4">{entry.punchInTime || '—'}</td>
                                          <td className="py-1.5 pr-4">{entry.punchOutTime || '—'}</td>
                                          <td className="py-1.5 pr-4">{entry.totalHours || '—'}</td>
                                          <td className="py-1.5 pr-4">{entry.isLate ? `Late by ${entry.lateMinutes || 0} min` : '—'}</td>
                                          <td className="py-1.5 pr-4">
                                            {entry.punchInLat != null ? (
                                              <a className="text-teal-700 underline" href={`https://www.google.com/maps?q=${entry.punchInLat},${entry.punchInLng}`} target="_blank" rel="noreferrer">map</a>
                                            ) : '—'}
                                          </td>
                                          <td className="py-1.5 pr-4">
                                            <ReviewBadge review={entry.review} />
                                          </td>
                                          <td className="py-1.5 pr-4">
                                            {entry.punchInTime || entry.status !== 'Absent' ? (
                                              <div className="flex gap-1">
                                                <button type="button" className="text-xs font-semibold text-teal-700 hover:underline" onClick={() => openMark(row.employee, entry.date, entry)}>Edit</button>
                                                {!isSelf(row.employee) && (
                                                  <>
                                                    <button type="button" className="text-xs font-semibold text-emerald-700 hover:underline" onClick={() => openDecision(row.employee, entry.date, 'approve')}>Approve</button>
                                                    <button type="button" className="text-xs font-semibold text-rose-700 hover:underline" onClick={() => openDecision(row.employee, entry.date, 'reject')}>Reject</button>
                                                  </>
                                                )}
                                              </div>
                                            ) : null}
                                          </td>
                                        </tr>
                                      ))}
                                      {marked === 0 && (
                                        <tr><td className="py-2 text-slate-400" colSpan={9}>No records this month.</td></tr>
                                      )}
                                    </tbody>
                                  </table>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    : visibleRows.map((row) => {
                        const open = expanded === row.employee._id;
                        return (
                          <Fragment key={row.employee._id}>
                            <tr className="border-t border-slate-100">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <Avatar name={row.employee.name} size="h-9 w-9" />
                                  <div>
                                    <p className="font-medium">{row.employee.name}</p>
                                    <p className="text-xs text-slate-400">{row.employee.designation} · {row.employee.employeeId || row.employee.employeeCode}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                {row.attendance?.punchInTime || '—'}
                                <GeoLink lat={row.attendance?.punchInLat} lng={row.attendance?.punchInLng} />
                              </td>
                              <td className="px-4 py-3">
                                {row.attendance?.punchOutTime || '—'}
                                <GeoLink lat={row.attendance?.punchOutLat} lng={row.attendance?.punchOutLng} />
                              </td>
                              <td className="px-4 py-3">{row.attendance?.totalHours || '—'}</td>
                              <td className="px-4 py-3">
                                <StatusBadge value={row.status} />
                                <ReviewBadge review={row.attendance?.review} />
                              </td>
                              <td className="px-4 py-3">
                                {row.attendance?.punchInLat != null ? (
                                  <a className="text-xs font-semibold text-teal-700 underline" href={`https://www.google.com/maps?q=${row.attendance.punchInLat},${row.attendance.punchInLng}`} target="_blank" rel="noreferrer">Lat: {Number(row.attendance.punchInLat).toFixed(4)}, Lng: {Number(row.attendance.punchInLng).toFixed(4)}</a>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {row.attendance?.snapshotUrl ? (
                                  <a href={row.attendance.snapshotUrl} target="_blank" rel="noreferrer">
                                    <img src={row.attendance.snapshotUrl} alt="Punch snapshot" className="h-10 w-10 rounded-lg object-cover" />
                                  </a>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button type="button" className={btnGhost} onClick={() => openDetail(row, date)}>
                                    {open ? 'Hide' : 'Details'}
                                  </button>
                                  {actionButtons(row.employee, date, row.attendance, true)}
                                </div>
                              </td>
                            </tr>
                            {open && (
                              <tr className="border-t border-slate-100 bg-slate-50/60">
                                <td colSpan={8} className="px-4 py-3">
                                  {(row.recent || []).length ? (
                                    <div className="flex flex-wrap gap-2">
                                      {row.recent.map((log) => (
                                        <span key={log.date} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                                          {log.date.slice(5)} · {log.punchInTime || '—'}–{log.punchOutTime || '—'} · {log.totalHours || '—'}
                                          <StatusBadge value={log.status} />
                                          <ReviewBadge review={log.review} />
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-slate-400">No recent punches.</p>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                  {visibleRows.length === 0 && (
                    <tr>
                      <td className="px-4 py-8 text-sm text-slate-400" colSpan={isMonth ? 9 : 8}>
                        {queryText ? `No staff match "${query}".` : 'No Helper / Labour / Welder staff found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile stacked cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {visibleRows.map((row) => {
              return (
                <div key={row.employee._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Avatar name={row.employee.name} size="h-11 w-11" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{row.employee.name}</p>
                      <p className="truncate text-xs text-slate-400">
                        {row.employee.designation} · {row.employee.employeeId || row.employee.employeeCode}
                      </p>
                    </div>
                    {isMonth ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        {row.stats.present || 0} in
                      </span>
                    ) : (
                      <>
                        <StatusBadge value={row.status} />
                        <ReviewBadge review={row.attendance?.review} />
                      </>
                    )}
                  </div>

                  {!isMonth && (
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-xl bg-slate-50 px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Punch in</p>
                        <p className="font-semibold text-slate-800">
                          {row.attendance?.punchInTime || '—'}
                          <GeoLink lat={row.attendance?.punchInLat} lng={row.attendance?.punchInLng} />
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Punch out</p>
                        <p className="font-semibold text-slate-800">
                          {row.attendance?.punchOutTime || '—'}
                          <GeoLink lat={row.attendance?.punchOutLat} lng={row.attendance?.punchOutLng} />
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Hours</p>
                        <p className="font-semibold text-slate-800">{row.attendance?.totalHours || '—'}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Location / snapshot</p>
                        <p className="font-semibold text-slate-800">
                          {row.attendance?.punchInLat != null ? (
                            <a className="text-teal-700 underline" href={`https://www.google.com/maps?q=${row.attendance.punchInLat},${row.attendance.punchInLng}`} target="_blank" rel="noreferrer">Map</a>
                          ) : '—'}
                          {row.attendance?.snapshotUrl ? (
                            <>
                              {' · '}
                              <a className="text-teal-700 underline" href={row.attendance.snapshotUrl} target="_blank" rel="noreferrer">Photo</a>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </div>
                  )}

                  {isMonth && (
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-xl bg-emerald-50 px-2 py-2"><p className="font-semibold text-emerald-700">{row.stats.present || 0}</p><p className="text-emerald-700/70">In</p></div>
                      <div className="rounded-xl bg-rose-50 px-2 py-2"><p className="font-semibold text-rose-700">{row.stats.absent || 0}</p><p className="text-rose-700/70">Absent</p></div>
                      <div className="rounded-xl bg-sky-50 px-2 py-2"><p className="font-semibold text-sky-700">{row.stats.onLeave || 0}</p><p className="text-sky-700/70">Leave</p></div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {isMonth ? (
                      <button
                        type="button"
                        className={`${miniBtn} flex-1 justify-center`}
                        onClick={() => setExpanded(expanded === row.employee._id ? null : row.employee._id)}
                      >
                        {expanded === row.employee._id ? 'Hide days' : `Days (${(row.days || []).length})`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`${miniBtn} flex-1 justify-center`}
                        onClick={() => openDetail({ ...row, recent: row.recent || [] }, date)}
                      >
                        Details
                      </button>
                    )}
                    {!isMonth && actionButtons(row.employee, date, row.attendance)}
                  </div>

                  {isMonth && expanded === row.employee._id && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                      {(row.days || []).length === 0 && <p className="text-xs text-slate-400">No records this month.</p>}
                      {(row.days || []).map((entry) => (
                        <div key={entry.date} className="rounded-xl bg-slate-50 px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-700">{prettyDate(entry.date)}</p>
                            <div className="flex items-center gap-1">
                              <StatusBadge value={entry.status} />
                              <ReviewBadge review={entry.review} />
                            </div>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {entry.punchInTime || '—'} → {entry.punchOutTime || '—'} · {entry.totalHours || '—'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <button type="button" className={miniBtn} onClick={() => openMark(row.employee, entry.date, entry)}>
                              <Pencil size={12} /> Edit
                            </button>
                            {!isSelf(row.employee) && (
                              <>
                                <button type="button" className={miniBtn} onClick={() => openDecision(row.employee, entry.date, 'approve')}>
                                  <CheckCircle2 size={12} /> Approve
                                </button>
                                <button type="button" className={miniBtnDanger} onClick={() => openDecision(row.employee, entry.date, 'reject')}>
                                  <XCircle size={12} /> Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {visibleRows.length === 0 && (
              <p className="rounded-2xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                {queryText ? `No staff match "${query}".` : 'No Helper / Labour / Welder staff found.'}
              </p>
            )}
          </div>
        </>
      )}

      {/* Mark / edit attendance modal */}
      {markForm && (
        <Modal title={`Mark attendance · ${markForm.employeeName}`} onClose={() => setMarkForm(null)}>
          <form onSubmit={submitMark} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date">
                <input
                  type="date"
                  className={inputClass}
                  value={markForm.date}
                  onChange={(event) => setMarkForm({ ...markForm, date: event.target.value })}
                  required
                />
              </Field>
              <Field label="Status">
                <select
                  className={inputClass}
                  value={markForm.status}
                  onChange={(event) => setMarkForm({ ...markForm, status: event.target.value })}
                >
                  {ATTENDANCE_STATUSES.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </Field>
              <Field label="Punch in">
                <input
                  type="time"
                  className={inputClass}
                  value={markForm.punchInTime}
                  onChange={(event) => setMarkForm({ ...markForm, punchInTime: event.target.value })}
                />
              </Field>
              <Field label="Punch out">
                <input
                  type="time"
                  className={inputClass}
                  value={markForm.punchOutTime}
                  onChange={(event) => setMarkForm({ ...markForm, punchOutTime: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Note (optional)">
              <input
                className={inputClass}
                value={markForm.note}
                placeholder="e.g. Forgot to punch, corrected by supervisor"
                onChange={(event) => setMarkForm({ ...markForm, note: event.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={btnGhost} onClick={() => setMarkForm(null)}>Cancel</button>
              <button type="submit" className={btnPrimary} disabled={busy === 'mark'}>
                {busy === 'mark' ? 'Saving…' : 'Save attendance'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Approve / reject modal */}
      {decision && (
        <Modal
          title={`${decision.action === 'approve' ? 'Approve' : 'Reject'} attendance · ${decision.employeeName}`}
          onClose={() => setDecision(null)}
        >
          <form onSubmit={submitDecision} className="space-y-3">
            <p className="text-sm text-slate-500">
              {prettyDate(decision.date)} · {decision.action === 'approve' ? 'Confirm this attendance entry.' : 'Reject this attendance entry.'}
            </p>
            <Field label={decision.action === 'reject' ? 'Reason (required)' : 'Note (optional)'}>
              <input
                className={inputClass}
                value={decision.reason}
                required={decision.action === 'reject'}
                placeholder={decision.action === 'reject' ? 'Explain why this entry is rejected' : 'Optional note'}
                onChange={(event) => setDecision({ ...decision, reason: event.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={btnGhost} onClick={() => setDecision(null)}>Cancel</button>
              <button
                type="submit"
                className={decision.action === 'reject' ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60' : btnPrimary}
                disabled={busy === 'decision'}
              >
                {busy === 'decision' ? 'Saving…' : decision.action === 'approve' ? 'Approve' : 'Reject'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Details modal */}
      {detail && (
        <Modal title={`Attendance details · ${detail.employee.name}`} onClose={() => setDetail(null)} wide>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar name={detail.employee.name} size="h-12 w-12" />
              <div>
                <p className="font-semibold text-slate-900">{detail.employee.name}</p>
                <p className="text-xs text-slate-400">
                  {detail.employee.designation} · {detail.employee.employeeId || detail.employee.employeeCode} · {prettyDate(detail.date)}
                </p>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <StatusBadge value={detail.status} />
                <ReviewBadge review={detail.attendance?.review} />
              </div>
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2">
              {[
                ['Punch in', detail.attendance?.punchInTime],
                ['Punch out', detail.attendance?.punchOutTime],
                ['Total hours', detail.attendance?.totalHours],
                ['Late', detail.attendance?.isLate ? `Late by ${detail.attendance.lateMinutes || 0} min` : 'On time'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="font-semibold text-slate-800">{value || '—'}</p>
                </div>
              ))}
            </div>

            {(detail.attendance?.punchInLat != null || detail.attendance?.punchOutLat != null) && (
              <div className="space-y-1 text-xs">
                <p className="inline-flex items-center gap-1 font-semibold text-slate-500">
                  <MapPin size={12} /> Location
                </p>
                {detail.attendance?.punchInLat != null && (
                  <a className="block text-teal-700 underline" href={`https://www.google.com/maps?q=${detail.attendance.punchInLat},${detail.attendance.punchInLng}`} target="_blank" rel="noreferrer">
                    Punch in — Lat: {Number(detail.attendance.punchInLat).toFixed(5)}, Lng: {Number(detail.attendance.punchInLng).toFixed(5)}
                  </a>
                )}
                {detail.attendance?.punchOutLat != null && (
                  <a className="block text-teal-700 underline" href={`https://www.google.com/maps?q=${detail.attendance.punchOutLat},${detail.attendance.punchOutLng}`} target="_blank" rel="noreferrer">
                    Punch out — Lat: {Number(detail.attendance.punchOutLat).toFixed(5)}, Lng: {Number(detail.attendance.punchOutLng).toFixed(5)}
                  </a>
                )}
              </div>
            )}

            {detail.attendance?.snapshotUrl && (
              <img src={detail.attendance.snapshotUrl} alt="Punch snapshot" className="h-40 w-full rounded-xl object-cover" />
            )}

            {detail.attendance?.review && (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                {detail.attendance.review.status} by {detail.attendance.review.by}
                {detail.attendance.review.reason ? ` — ${detail.attendance.review.reason}` : ''}
              </p>
            )}

            {(detail.recent || []).length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Recent punches</p>
                <div className="flex flex-wrap gap-2">
                  {detail.recent.map((log) => (
                    <span key={log.date} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                      {log.date.slice(5)} · {log.punchInTime || '—'}–{log.punchOutTime || '—'} · {log.totalHours || '—'}
                      <StatusBadge value={log.status} />
                      <ReviewBadge review={log.review} />
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              {!isSelf(detail.employee) && (
                <>
                  <button type="button" className={btnGhost} onClick={() => { setDetail(null); openMark(detail.employee, detail.date, detail.attendance); }}>
                    <Pencil size={14} /> Mark / Edit
                  </button>
                  {detail.attendance && (
                    <>
                      <button type="button" className={btnGhost} onClick={() => { setDetail(null); openDecision(detail.employee, detail.date, 'approve'); }}>
                        <CheckCircle2 size={14} /> Approve
                      </button>
                      <button
                        type="button"
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                        onClick={() => { setDetail(null); openDecision(detail.employee, detail.date, 'reject'); }}
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    </>
                  )}
                </>
              )}
              {isSelf(detail.employee) && (
                <p className="text-xs text-slate-400">Your own attendance cannot be approved or rejected here.</p>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
