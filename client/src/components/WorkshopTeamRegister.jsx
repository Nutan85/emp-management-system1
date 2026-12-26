import { Fragment, useEffect, useState } from 'react';
import { api } from '../api';
import { Avatar, Badge, btnGhost, inputClass } from './ui';
import { currentMonthInput, prettyDate, todayInput } from '../lib/format';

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

// Admin-style attendance register scoped to Helper / Labour / Labor / Welder
// for the Workshop Incharge. Day-wise (any date) and month-wise views.
export default function WorkshopTeamRegister() {
  const [mode, setMode] = useState('day');
  const [date, setDate] = useState(todayInput());
  const [month, setMonth] = useState(currentMonthInput());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError('');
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

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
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
        {mode === 'day' ? (
          <input type="date" value={date} max={todayInput()} onChange={(event) => setDate(event.target.value)} className={inputClass} />
        ) : (
          <input type="month" value={month} max={currentMonthInput()} onChange={(event) => setMonth(event.target.value)} className={inputClass} />
        )}
        <span className="text-xs text-slate-400">Helper · Labour · Welder staff only</span>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Workshop team attendance could not be loaded: {error}
        </div>
      )}

      {!data && !error && <p className="mt-6 text-sm text-slate-400">Loading…</p>}

      {data && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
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

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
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
                    ? data.rows.map((row) => {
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
                                        {['Date', 'Status', 'Punch in', 'Punch out', 'Hours', 'Late', 'Location'].map((h) => (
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
                                        </tr>
                                      ))}
                                      {marked === 0 && (
                                        <tr><td className="py-2 text-slate-400" colSpan={7}>No records this month.</td></tr>
                                      )}
                                    </tbody>
                                  </table>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    : data.rows.map((row) => {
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
                              <td className="px-4 py-3"><StatusBadge value={row.status} /></td>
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
                                <button type="button" className={btnGhost} onClick={() => setExpanded(open ? null : row.employee._id)}>
                                  {open ? 'Hide' : 'Details'}
                                </button>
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
                  {(isMonth ? data.rows : data.rows).length === 0 && (
                    <tr>
                      <td className="px-4 py-8 text-sm text-slate-400" colSpan={isMonth ? 9 : 8}>
                        No Helper / Labour / Welder staff found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
