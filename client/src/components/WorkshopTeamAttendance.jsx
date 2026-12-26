import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Badge } from './ui';
import { prettyDate } from '../lib/format';

const DAY_TONE = {
  Present: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  'Late Commers': 'bg-orange-100 text-orange-800 ring-orange-200',
  'Half Day': 'bg-amber-100 text-amber-800 ring-amber-200',
  Absent: 'bg-rose-100 text-rose-700 ring-rose-200',
  'On Leave': 'bg-sky-100 text-sky-800 ring-sky-200',
};

function monthDays(month) {
  const [year, mon] = month.split('-').map(Number);
  const count = new Date(year, mon, 0).getDate();
  return Array.from({ length: count }, (_, index) => {
    const day = index + 1;
    return {
      key: `${month}-${String(day).padStart(2, '0')}`,
      day,
      label: new Date(year, mon - 1, day).toLocaleDateString('en-IN', { weekday: 'short' }),
    };
  });
}

function StatChip({ label, value, tone }) {
  return (
    <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tone}`}>
      {value} {label}
    </span>
  );
}

// Scoped Helper/Labour/Labor/Welder attendance for the Workshop Incharge.
// Follows the parent page's period filter: Daily → ?date=, Monthly → ?month=.
export default function WorkshopTeamAttendance({ period, day, month }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const query = useMemo(() => {
    if (period === 'Daily' && day) return `date=${day}`;
    if (period === 'Monthly' && month) return `month=${month}`;
    return '';
  }, [period, day, month]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api(`/attendance/team${query ? `?${query}` : ''}`)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err?.message || 'Could not load workshop attendance');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (error) {
    return (
      <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Workshop team attendance could not be loaded: {error}
      </div>
    );
  }
  if (!data) {
    return loading ? (
      <div className="mb-4 rounded-2xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-400 shadow-sm">
        Loading workshop team attendance…
      </div>
    ) : null;
  }

  const isMonth = data.mode === 'month';
  const days = isMonth ? monthDays(data.month) : [];
  const byDate = (row) => new Map((row.days || []).map((entry) => [entry.date, entry]));

  return (
    <section className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Workshop team attendance</h2>
          <p className="text-xs text-slate-500">
            Helper · Labour · Welder staff — {isMonth ? prettyDate(`${data.month}-15T12:00:00`) : prettyDate(data.date)}
            {isMonth ? ' (monthly)' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {isMonth ? (
            <>
              <StatChip label="present days" value={data.stats.present} tone="bg-emerald-50 text-emerald-700 ring-emerald-200" />
              <StatChip label="absent" value={data.stats.absent} tone="bg-rose-50 text-rose-700 ring-rose-200" />
              <StatChip label="half" value={data.stats.halfDay} tone="bg-amber-50 text-amber-800 ring-amber-200" />
              <StatChip label="late" value={data.stats.late} tone="bg-orange-50 text-orange-700 ring-orange-200" />
              <StatChip label="hours" value={data.stats.hours} tone="bg-teal-50 text-teal-700 ring-teal-200" />
            </>
          ) : (
            <>
              <StatChip label="in" value={data.stats.present} tone="bg-emerald-50 text-emerald-700 ring-emerald-200" />
              <StatChip label="not in" value={data.stats.notIn} tone="bg-slate-100 text-slate-600 ring-slate-200" />
              <StatChip label="absent" value={data.stats.absent} tone="bg-rose-50 text-rose-700 ring-rose-200" />
              <StatChip label="on leave" value={data.stats.onLeave} tone="bg-sky-50 text-sky-700 ring-sky-200" />
              <StatChip label="half shift" value={data.stats.halfDay} tone="bg-amber-50 text-amber-800 ring-amber-200" />
            </>
          )}
        </div>
      </div>

      {isMonth ? (
        <div className="divide-y divide-slate-100">
          {data.rows.map((row) => {
            const map = byDate(row);
            return (
              <div key={row.employee._id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{row.employee.name}</p>
                    <p className="text-xs text-slate-400">
                      {row.employee.designation || '—'} · {row.employee.employeeId || row.employee.employeeCode}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-inset ring-emerald-200">{row.stats.present}P</span>
                    <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-700 ring-1 ring-inset ring-rose-200">{row.stats.absent}A</span>
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-inset ring-amber-200">{row.stats.halfDay}H</span>
                    <span className="rounded-md bg-orange-50 px-2 py-0.5 text-orange-700 ring-1 ring-inset ring-orange-200">{row.stats.late}L</span>
                    <span className="rounded-md bg-teal-50 px-2 py-0.5 text-teal-700 ring-1 ring-inset ring-teal-200">{row.stats.hours}h</span>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-7 gap-1 sm:grid-cols-10 lg:grid-cols-14">
                  {days.map(({ key, day: dayNum, label }) => {
                    const entry = map.get(key);
                    const tone = entry ? DAY_TONE[entry.status] || 'bg-slate-100 text-slate-600 ring-slate-200' : 'bg-slate-50 text-slate-300 ring-slate-100';
                    return (
                      <span
                        key={key}
                        title={entry ? `${entry.status} · ${entry.punchInTime || '—'} – ${entry.punchOutTime || '—'}` : 'No record'}
                        className={`rounded-md px-1.5 py-1 text-center text-[10px] font-semibold ring-1 ring-inset ${tone}`}
                      >
                        <span className="block text-[9px] font-medium opacity-70">{label}</span>
                        {dayNum}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {data.rows.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-slate-400">No Helper / Labour / Welder staff found.</p>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {['Employee', 'Role', 'Status', 'Punch in', 'Punch out', 'Hours', 'Location'].map((heading) => (
                    <th key={heading} className="px-4 py-2.5 font-semibold">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.employee._id} className="border-t border-slate-100">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">{row.employee.name}</p>
                      <p className="text-xs text-slate-400">{row.employee.employeeId || row.employee.employeeCode}</p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{row.employee.designation || '—'}</td>
                    <td className="px-4 py-2.5"><Badge value={row.status} /></td>
                    <td className="px-4 py-2.5 font-medium">{row.attendance?.punchInTime || '—'}</td>
                    <td className="px-4 py-2.5 font-medium">{row.attendance?.punchOutTime || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{row.attendance?.totalHours || '—'}</td>
                    <td className="px-4 py-2.5">
                      {row.attendance?.punchInLat != null ? (
                        <a
                          className="text-teal-700 underline"
                          href={`https://www.google.com/maps?q=${row.attendance.punchInLat},${row.attendance.punchInLng}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Lat: {Number(row.attendance.punchInLat).toFixed(4)}, Lng: {Number(row.attendance.punchInLng).toFixed(4)}
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {data.rows.length === 0 && (
                  <tr><td className="px-4 py-6 text-center text-sm text-slate-400" colSpan={7}>No Helper / Labour / Welder staff found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {data.rows.some((row) => row.recent?.length) && (
            <div className="border-t border-slate-100 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Recent punches</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {data.rows
                  .flatMap((row) => (row.recent || []).map((log) => ({ ...log, name: row.employee.name })))
                  .sort((a, b) => (a.date < b.date ? 1 : -1))
                  .slice(0, 10)
                  .map((log, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-inset ring-slate-200"
                    >
                      <span className="font-semibold text-slate-800">{log.name.split(' ')[0]}</span>
                      {log.date.slice(5)} · {log.punchInTime || '—'}–{log.punchOutTime || '—'}
                      <Badge value={log.status} />
                    </span>
                  ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
