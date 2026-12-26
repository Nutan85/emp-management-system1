import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, LogIn, LogOut, MapPin } from 'lucide-react';
import { api } from '../api';
import { Badge, btnGhost, btnPrimary } from './ui';
import { prettyDate } from '../lib/format';

function readLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        label: `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`,
      }),
      () => resolve(null),
      { timeout: 6000 },
    );
  });
}

// Compact webcam check-in card shared by dashboards. Uses the same
// /attendance/me + /attendance/punch APIs as the Attendance page.
export default function WebcamPunch({ onPunched }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [clock, setClock] = useState(new Date());
  const [overtimeReason, setOvertimeReason] = useState('');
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
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => {
      clearInterval(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      formData.append('location', geo?.label || 'Location unavailable');
      if (geo) {
        formData.append('latitude', geo.latitude);
        formData.append('longitude', geo.longitude);
      }
      if (overtimeReason.trim()) formData.append('overtimeReason', overtimeReason.trim());
      const payload = await api('/attendance/punch', { method: 'POST', formData });
      setMessage(payload.message || 'Attendance marked');
      await load();
      onPunched?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const today = data?.today || null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">Webcam check-in</p>
          <p className="text-xs text-slate-500">{prettyDate(clock)}</p>
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
          {clock.toLocaleTimeString('en-IN')}
        </span>
      </div>

      <div className="relative mt-3 overflow-hidden rounded-xl bg-slate-900">
        <video ref={videoRef} playsInline muted className="h-36 w-full object-cover" />
        {!cameraOn && (
          <div className="absolute inset-0 grid place-items-center bg-slate-900/80 text-slate-300">
            <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={startCamera}>
              <Camera size={13} /> Camera off — tap to enable
            </button>
          </div>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
      {message && <p className="mt-2 text-xs font-medium text-emerald-700">{message}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {cameraOn ? (
          <button type="button" className={btnGhost} onClick={stopCamera}>
            <CameraOff size={14} /> Stop
          </button>
        ) : (
          <button type="button" className={btnGhost} onClick={startCamera}>
            <Camera size={14} /> Camera
          </button>
        )}
        <button
          type="button"
          className={btnPrimary}
          disabled={busy === 'in' || Boolean(today?.punchInTime)}
          onClick={() => punch('in')}
        >
          <LogIn size={14} /> {busy === 'in' ? '…' : 'Punch in'}
        </button>
        <button
          type="button"
          className={btnPrimary}
          disabled={busy === 'out' || !today?.punchInTime || Boolean(today?.punchOutTime)}
          onClick={() => punch('out')}
        >
          <LogOut size={14} /> {busy === 'out' ? '…' : 'Punch out'}
        </button>
      </div>

      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Status</span>
          <Badge value={today?.status || 'Not marked'} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Punch in</span>
          <span className="font-semibold">{today?.punchInTime || '—'}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Punch out</span>
          <span className="font-semibold">{today?.punchOutTime || '—'}</span>
        </div>
        {today?.punchOutTime && (
          <p className="text-slate-500">Hours {today.totalHours || '—'}</p>
        )}
        {today?.punchInTime && !today?.punchOutTime && (
          <textarea
            className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-teal-600"
            rows={2}
            value={overtimeReason}
            placeholder="Overtime reason (needed after 06:30 PM)"
            onChange={(event) => setOvertimeReason(event.target.value)}
          />
        )}
        {(today?.punchInLat != null || today?.punchOutLat != null) && (
          <p className="inline-flex items-center gap-1 text-slate-400">
            <MapPin size={11} />
            {today?.punchInLat != null && (
              <a
                className="text-teal-700 underline"
                href={`https://www.google.com/maps?q=${today.punchInLat},${today.punchInLng}`}
                target="_blank"
                rel="noreferrer"
              >
                In {Number(today.punchInLat).toFixed(4)}, {Number(today.punchInLng).toFixed(4)}
              </a>
            )}
            {today?.punchOutLat != null && (
              <a
                className="text-teal-700 underline"
                href={`https://www.google.com/maps?q=${today.punchOutLat},${today.punchOutLng}`}
                target="_blank"
                rel="noreferrer"
              >
                Out {Number(today.punchOutLat).toFixed(4)}, {Number(today.punchOutLng).toFixed(4)}
              </a>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
