import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, LogIn, LogOut } from 'lucide-react';
import { api } from '../api';
import { btnGhost, btnPrimary } from './ui';
import { prettyDate } from '../lib/format';

function readLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ denied: true });
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        label: `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`,
      }),
      (err) => resolve({ denied: err?.code === err?.PERMISSION_DENIED }),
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
  const [cameraError, setCameraError] = useState('');
  const [allowNoSnapshot, setAllowNoSnapshot] = useState(false);
  const [geoNote, setGeoNote] = useState('');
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

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }

  function cameraErrorMessage(err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
      return 'Camera permission denied — allow camera access in your browser to punch with a snapshot.';
    }
    if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError' || err?.name === 'AbortError') {
      return 'Camera is in use by another app or tab. Close it and tap Retry.';
    }
    if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
      return 'No camera found on this device.';
    }
    return err?.message || 'Could not start the camera';
  }

  async function startCamera() {
    setCameraError('');
    // Always release any previous stream before requesting a new one.
    stopCamera();
    const attempts = [
      { video: { width: { ideal: 640 }, height: { ideal: 480 } } },
      { video: true },
      { video: { facingMode: 'user' } },
    ];
    let lastError = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraOn(true);
        return;
      } catch (err) {
        lastError = err;
        // Permission/device errors won't be fixed by retrying with other constraints.
        if (['NotAllowedError', 'SecurityError', 'NotFoundError'].includes(err?.name)) break;
      }
    }
    setCameraError(cameraErrorMessage(lastError));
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
      let snapshot = null;
      if (!allowNoSnapshot) {
        try {
          snapshot = await captureSnapshot();
        } catch (err) {
          setCameraError(`${err.message} — enable "Punch without camera" below or tap Camera to retry.`);
          setAllowNoSnapshot(true);
          setBusy('');
          return;
        }
      }
      const geo = await readLocation();
      setGeoNote(geo?.denied ? 'Location permission denied — punch saved without GPS.' : '');
      const formData = new FormData();
      if (snapshot) formData.append('snapshot', snapshot, 'snapshot.jpg');
      else formData.append('allowNoSnapshot', 'true');
      formData.append('action', action);
      formData.append(
        'location',
        geo?.label || (geo?.denied ? 'Location permission denied' : 'Location unavailable'),
      );
      if (geo && !geo.denied) {
        formData.append(`${action === 'in' ? 'punchIn' : 'punchOut'}Lat`, geo.latitude);
        formData.append(`${action === 'in' ? 'punchIn' : 'punchOut'}Lng`, geo.longitude);
        formData.append(`${action === 'in' ? 'punchIn' : 'punchOut'}Acc`, geo.accuracy);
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
    <section className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">Webcam check-in</p>
          <p className="text-xs text-slate-500">{prettyDate(clock)}</p>
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
          {clock.toLocaleTimeString('en-IN')}
        </span>
      </div>

      <div className="relative mt-3 flex-1 overflow-hidden rounded-xl bg-slate-900">
        <video ref={videoRef} playsInline muted className="h-full min-h-36 w-full object-cover" />
        {!cameraOn && (
          <div className="absolute inset-0 grid place-items-center bg-slate-900/80 text-slate-300">
            <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={startCamera}>
              <Camera size={13} /> Camera off — tap to enable
            </button>
          </div>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
      {cameraError && <p className="mt-2 text-xs font-medium text-amber-700">{cameraError}</p>}
      {message && <p className="mt-2 text-xs font-medium text-emerald-700">{message}</p>}
      {geoNote && <p className="mt-2 text-xs font-medium text-amber-700">{geoNote}</p>}
      {!cameraOn && (
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-500">
          <input
            type="checkbox"
            checked={allowNoSnapshot}
            onChange={(event) => setAllowNoSnapshot(event.target.checked)}
            className="h-3.5 w-3.5 accent-teal-700"
          />
          Punch without camera snapshot
        </label>
      )}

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

      {today?.punchInTime && !today?.punchOutTime && (
        <textarea
          className="mt-3 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-teal-600"
          rows={2}
          value={overtimeReason}
          placeholder="Overtime reason (needed after 06:30 PM)"
          onChange={(event) => setOvertimeReason(event.target.value)}
        />
      )}
    </section>
  );
}
