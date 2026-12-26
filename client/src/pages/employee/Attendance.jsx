import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CameraOff, Clock, ListChecks, LogIn, LogOut, MapPin } from 'lucide-react';
import { api } from '../../api';
import { Alert, Badge, PageHeader, Spinner, btnGhost, btnPrimary } from '../../components/ui';
import RegularizationPanel from '../../components/RegularizationPanel';
import { currentMonthInput, prettyDate, todayInput } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { isWorkshopLead } from '../../lib/workshop';

const PERIODS = ['Daily', 'Weekly', 'Monthly', 'All'];

const dateKey = (value) => {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const parseHours = (value) => {
  const match = String(value || '').match(/(\d+)\s*h\s*(\d+)/i);
  return match ? Number(match[1]) + Number(match[2]) / 60 : 0;
};

function weekRange(value) {
  const date = new Date(`${value}T12:00:00`);
  const offset = (date.getDay() + 6) % 7;
  const start = new Date(date);
  start.setDate(start.getDate() - offset);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start: dateKey(start), end: dateKey(end) };
}

function readLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ denied: true });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        label: `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      }),
      (err) => resolve({ denied: err?.code === err?.PERMISSION_DENIED }),
      { timeout: 6000 },
    );
  });
}

export default function EmployeeAttendance() {
  const { user } = useAuth();
  const workshopLead = isWorkshopLead(user);
  const [tab, setTab] = useState('history');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [period, setPeriod] = useState('Monthly');
  const [day, setDay] = useState(todayInput());
  const [weekDay, setWeekDay] = useState(todayInput());
  const [month, setMonth] = useState(currentMonthInput());
  const [clock, setClock] = useState(new Date());
  const [cameraOn, setCameraOn] = useState(false);
  const [overtimeReason, setOvertimeReason] = useState('');
  const [team, setTeam] = useState(null);
  const [teamError, setTeamError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  async function load() {
    try {
      const payload = await api('/attendance/me');
      setData(payload);
      setOvertimeReason((current) => current || payload.today?.overtimeReason || '');
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Scoped workshop team view loads independently — a failure here must never
  // break the personal punch history or summary cards above it.
  useEffect(() => {
    if (!workshopLead) {
      setTeam(null);
      setTeamError('');
      return;
    }
    let cancelled = false;
    setTeamError('');
    api('/attendance/team')
      .then((payload) => {
        if (!cancelled) setTeam(payload);
      })
      .catch((err) => {
        if (!cancelled) {
          setTeam(null);
          setTeamError(err?.message || 'Could not load workshop attendance');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [workshopLead]);

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function startCamera() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
    } catch (err) {
      setError(err.message || 'Camera access was blocked');
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }

  function captureSnapshot() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return Promise.reject(new Error('Turn on the camera before punching'));
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not capture a snapshot'))),
        'image/jpeg',
        0.9,
      );
    });
  }

  async function punch(action) {
    const now = new Date();
    const pastShift = now.getHours() * 60 + now.getMinutes() > 18 * 60 + 30;
    if (action === 'out' && pastShift && !overtimeReason.trim()) {
      setError('Add an overtime reason before punching out after 06:30 PM.');
      return;
    }
    setBusy(action);
    setError('');
    setMessage('');
    try {
      const snapshot = await captureSnapshot();
      const geo = await readLocation();
      const formData = new FormData();
      formData.append('snapshot', snapshot, 'snapshot.jpg');
      formData.append('action', action);
      formData.append(
        'location',
        geo?.label || (geo?.denied ? 'Location permission denied' : 'Location unavailable'),
      );
      if (geo && !geo.denied) {
        const prefix = action === 'in' ? 'punchIn' : 'punchOut';
        formData.append(`${prefix}Lat`, geo.latitude);
        formData.append(`${prefix}Lng`, geo.longitude);
        formData.append(`${prefix}Acc`, geo.accuracy);
      }
      if (overtimeReason.trim()) formData.append('overtimeReason', overtimeReason.trim());
      const payload = await api('/attendance/punch', { method: 'POST', formData });
      setMessage(payload.message || 'Attendance marked');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function saveOvertimeReason() {
    setBusy('reason');
    setError('');
    setMessage('');
    try {
      await api('/attendance/me/overtime-reason', {
        method: 'PATCH',
        body: { overtimeReason: overtimeReason.trim() },
      });
      setMessage('Overtime reason saved for today.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const logs = data?.logs || [];
  const todayRecord = data?.today || logs.find((log) => dateKey(log.date) === todayInput()) || null;
  const range = weekRange(weekDay);

  const visible = useMemo(() => {
    if (period === 'All') return logs;
    if (period === 'Monthly') return logs.filter((log) => dateKey(log.date).startsWith(month));
    if (period === 'Weekly') return logs.filter((log) => dateKey(log.date) >= range.start && dateKey(log.date) <= range.end);
    return logs.filter((log) => dateKey(log.date) === day);
  }, [logs, period, month, range.start, range.end, day]);

  const stats = useMemo(() => {
    const count = (statuses) => visible.filter((log) => statuses.includes(log.status)).length;
    const hours = visible.reduce((total, log) => total + parseHours(log.totalHours), 0);
    return {
      present: count(['Present', 'Late Commers']),
      halfDay: count(['Half Day']),
      onLeave: count(['On Leave']),
      absent: count(['Absent']),
      hours: hours ? hours.toFixed(1) : '0',
    };
  }, [visible]);

  if (!data && !error) return <Spinner />;

  return (
    <div>
      <PageHeader
        eyebrow="Attendance"
        title="My attendance"
        subtitle="Punch in and out with a webcam snapshot, then review your daily, weekly and monthly attendance history."
      />

      <div className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm sm:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Shift timing</p>
          <p className="mt-1 font-semibold text-slate-900">09:30 AM – 06:30 PM</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Late rule</p>
          <p className="mt-1 font-semibold text-slate-900">After 10:00 AM · 30 min grace</p>
          <p className="text-xs text-slate-500">Every 2 late marks = 0.5 absent day</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Overtime rule</p>
          <p className="mt-1 font-semibold text-slate-900">60+ full minutes after 06:30 PM</p>
          <p className="text-xs text-slate-500">Reason required for any punch-out after 06:30 PM</p>
        </div>
      </div>

      <div className="mb-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {[
          ['history', 'History & punches'],
          ['punch', 'Mark attendance'],
          ['regularization', 'Missed punch / Regularization'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === value ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <Alert>{error}</Alert>
      {message && (
        <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      {tab === 'regularization' ? (
        <RegularizationPanel />
      ) : tab === 'punch' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Webcam check-in</p>
                <p className="text-xs text-slate-500">
                  A live snapshot is required for every punch. Only one punch-in and one punch-out are allowed per day.
                </p>
              </div>
              <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-sm font-semibold text-slate-700">
                {clock.toLocaleTimeString('en-IN')}
              </span>
            </div>
            <div className="relative mt-4 overflow-hidden rounded-2xl bg-slate-900">
              <video ref={videoRef} playsInline muted className="h-64 w-full object-cover" />
              {!cameraOn && (
                <div className="absolute inset-0 grid place-items-center bg-slate-900/80 text-center text-slate-300">
                  <div>
                    <Camera size={28} className="mx-auto text-teal-300" />
                    <p className="mt-2 text-sm">Camera is off</p>
                    <button type="button" className={`${btnPrimary} mt-3`} onClick={startCamera}>
                      <Camera size={15} /> Turn on camera
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {cameraOn ? (
                <button type="button" className={btnGhost} onClick={stopCamera}>
                  <CameraOff size={15} /> Stop camera
                </button>
              ) : (
                <button type="button" className={btnGhost} onClick={startCamera}>
                  <Camera size={15} /> Start camera
                </button>
              )}
              <button
                type="button"
                className={btnPrimary}
                disabled={busy === 'in' || Boolean(todayRecord?.punchInTime)}
                onClick={() => punch('in')}
              >
                <LogIn size={15} /> {busy === 'in' ? 'Punching…' : 'Punch in'}
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy === 'out' || !todayRecord?.punchInTime || Boolean(todayRecord?.punchOutTime)}
                onClick={() => punch('out')}
              >
                <LogOut size={15} /> {busy === 'out' ? 'Punching…' : 'Punch out'}
              </button>
            </div>
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin size={13} /> Location is captured when your browser allows it — if permission is denied, the punch is still recorded and marked "Location permission denied".
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-900">Today</p>
            <p className="text-xs text-slate-500">{prettyDate(clock)}</p>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Status</span>
                <Badge value={todayRecord?.status || 'Not marked'} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Punch in</span>
                <span className="font-semibold">{todayRecord?.punchInTime || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Punch out</span>
                <span className="font-semibold">{todayRecord?.punchOutTime || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Hours</span>
                <span className="font-semibold">{todayRecord?.totalHours || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Late mark</span>
                <span className="font-semibold">
                  {todayRecord?.isLate ? `Late by ${todayRecord.lateMinutes || 0} min` : 'On time'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Qualified overtime</span>
                <span className="font-semibold">
                  {todayRecord?.overtimeMinutes
                    ? `${Math.round((todayRecord.overtimeMinutes / 60) * 10) / 10} h`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Overtime reason
              </label>
              <textarea
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
                rows={3}
                value={overtimeReason}
                placeholder="Required if you work past 06:30 PM"
                onChange={(event) => setOvertimeReason(event.target.value)}
              />
              <button
                type="button"
                className={`${btnGhost} mt-2 w-full`}
                onClick={saveOvertimeReason}
                disabled={!todayRecord?.punchInTime || Boolean(todayRecord?.punchOutTime) || busy === 'reason'}
              >
                {busy === 'reason' ? 'Saving…' : 'Save overtime reason'}
              </button>
              <p className="mt-2 text-xs text-slate-400">
                Extra time counts only after 60 full minutes past 06:30 PM.
              </p>
            </div>

            {(todayRecord?.punchInLat != null || todayRecord?.punchOutLat != null || todayRecord?.punchInLocation) && (
              <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs">
                <p className="inline-flex items-center gap-1 text-slate-400">
                  <MapPin size={11} /> Location
                </p>
                {todayRecord?.punchInLat != null && (
                  <a className="block text-teal-700 underline" href={`https://www.google.com/maps?q=${todayRecord.punchInLat},${todayRecord.punchInLng}`} target="_blank" rel="noreferrer">
                    Punch in — Lat: {Number(todayRecord.punchInLat).toFixed(5)}, Lng: {Number(todayRecord.punchInLng).toFixed(5)}
                    {todayRecord.punchInAccuracy != null ? ` (±${Math.round(todayRecord.punchInAccuracy)}m)` : ''}
                  </a>
                )}
                {todayRecord?.punchOutLat != null && (
                  <a className="block text-teal-700 underline" href={`https://www.google.com/maps?q=${todayRecord.punchOutLat},${todayRecord.punchOutLng}`} target="_blank" rel="noreferrer">
                    Punch out — Lat: {Number(todayRecord.punchOutLat).toFixed(5)}, Lng: {Number(todayRecord.punchOutLng).toFixed(5)}
                    {todayRecord.punchOutAccuracy != null ? ` (±${Math.round(todayRecord.punchOutAccuracy)}m)` : ''}
                  </a>
                )}
                {!todayRecord?.punchInLat && todayRecord?.punchInLocation && (
                  <p className="text-slate-500">{todayRecord.punchInLocation}</p>
                )}
              </div>
            )}

            {todayRecord?.snapshotUrl && (
              <img
                src={todayRecord.snapshotUrl}
                alt="Today's punch snapshot"
                className="mt-4 h-32 w-full rounded-xl object-cover"
              />
            )}
          </section>
        </div>
      ) : (
        <>
          {workshopLead && teamError && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Workshop team attendance could not be loaded: {teamError}
            </div>
          )}
          {team && (
            <section className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-semibold">Workshop team attendance</h2>
                  <p className="text-xs text-slate-500">
                    Helper · Labour · Welder staff — {prettyDate(team.date)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-inset ring-emerald-200">{team.stats.present} in</span>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 ring-1 ring-inset ring-slate-200">{team.stats.notIn} not in</span>
                  <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 ring-1 ring-inset ring-rose-200">{team.stats.absent} absent</span>
                  <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-sky-700 ring-1 ring-inset ring-sky-200">{team.stats.onLeave} on leave</span>
                  <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-inset ring-amber-200">{team.stats.halfDay} half shift</span>
                </div>
              </div>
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
                    {team.rows.map((row) => (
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
                    {team.rows.length === 0 && (
                      <tr><td className="px-4 py-6 text-center text-sm text-slate-400" colSpan={7}>No Helper / Labour / Welder staff found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {team.rows.some((row) => row.recent.length) && (
                <div className="border-t border-slate-100 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Recent punches</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {team.rows
                      .flatMap((row) =>
                        row.recent.map((log) => ({ ...log, name: row.employee.name })),
                      )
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
            </section>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Present (filter)', stats.present, 'text-emerald-700 bg-emerald-50'],
              ['Half day (filter)', stats.halfDay, 'text-amber-700 bg-amber-50'],
              ['On leave (filter)', stats.onLeave, 'text-sky-700 bg-sky-50'],
              ['Absent (filter)', stats.absent, 'text-rose-700 bg-rose-50'],
              ['Hours (filter)', stats.hours, 'text-teal-700 bg-teal-50'],
              ['Late marks (month)', data?.summary?.lateCount ?? 0, 'text-orange-700 bg-orange-50'],
              ['Late penalty (month)', `${data?.summary?.latePenaltyAbsentDays ?? 0} d`, 'text-rose-700 bg-rose-50'],
              ['Overtime (month)', `${data?.summary?.overtimeHours ?? 0} h`, 'text-indigo-700 bg-indigo-50'],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
                <div className="mt-2 flex items-center justify-between">
                  <p className="text-2xl font-semibold text-slate-900">{value}</p>
                  <span className={`rounded-lg p-2 ${tone}`}><Clock size={16} /></span>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Late penalty is monthly: every 2 late marks equal 0.5 absent day. Only qualified overtime
            (60+ minutes after 06:30 PM) is counted.
          </p>

          <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-semibold">My attendance punches</h2>
                <p className="text-xs text-slate-500">Filter by day, week or month to review punch logs.</p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                  {PERIODS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPeriod(value)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        period === value ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                {period === 'Daily' && (
                  <input type="date" value={day} max={todayInput()} onChange={(event) => setDay(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                )}
                {period === 'Weekly' && (
                  <div className="flex items-center gap-2">
                    <input type="date" value={weekDay} onChange={(event) => setWeekDay(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                    <span className="text-xs text-slate-400">{prettyDate(`${range.start}T12:00:00`)} – {prettyDate(`${range.end}T12:00:00`)}</span>
                  </div>
                )}
                {period === 'Monthly' && (
                  <input type="month" value={month} max={currentMonthInput()} onChange={(event) => setMonth(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {['Date', 'Day', 'Status', 'Punch in', 'Punch out', 'Hours', 'Late', 'Overtime', 'Location', 'Snapshot'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((log) => {
                    const date = new Date(log.date);
                    return (
                      <tr key={log._id} className="border-t border-slate-100">
                        <td className="whitespace-nowrap px-4 py-3 font-medium">{prettyDate(log.date)}</td>
                        <td className="px-4 py-3 text-slate-500">{date.toLocaleDateString('en-IN', { weekday: 'short' })}</td>
                        <td className="px-4 py-3"><Badge value={log.status} /></td>
                        <td className="whitespace-nowrap px-4 py-3">{log.punchInTime || '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3">{log.punchOutTime || '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3">{log.totalHours || '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {log.isLate || log.status === 'Late Commers' ? (
                            <span className="font-semibold text-orange-700">
                              Late by {log.lateMinutes || 0} min
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="min-w-[180px] px-4 py-3">
                          {log.overtimeMinutes ? (
                            <>
                              <p className="font-semibold text-indigo-700">
                                {Math.round((log.overtimeMinutes / 60) * 10) / 10} h qualified
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">{log.overtimeReason || 'No reason recorded'}</p>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {log.punchInLat != null || log.punchOutLat != null ? (
                            <div className="space-y-0.5 text-xs">
                              {log.punchInLat != null && (
                                <a
                                  className="block text-teal-700 underline"
                                  href={`https://www.google.com/maps?q=${log.punchInLat},${log.punchInLng}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  In {Number(log.punchInLat).toFixed(4)}, {Number(log.punchInLng).toFixed(4)}
                                </a>
                              )}
                              {log.punchOutLat != null && (
                                <a
                                  className="block text-teal-700 underline"
                                  href={`https://www.google.com/maps?q=${log.punchOutLat},${log.punchOutLng}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Out {Number(log.punchOutLat).toFixed(4)}, {Number(log.punchOutLng).toFixed(4)}
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {log.snapshotUrl ? (
                            <a href={log.snapshotUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal-700">
                              View
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {visible.length === 0 && (
              <div className="px-5 py-10 text-center">
                <ListChecks size={22} className="mx-auto text-slate-300" />
                <p className="mt-2 text-sm text-slate-400">No attendance records for this period.</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
