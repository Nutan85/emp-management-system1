export function startOfDay(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parseDateInput(dateStr) {
  if (!dateStr) return startOfDay();
  const [year, month, day] = String(dateStr).split('-').map(Number);
  if (!year || !month || !day) return startOfDay();
  return new Date(year, month - 1, day);
}

export function toDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatTime(value = new Date()) {
  let hours = value.getHours();
  const minutes = String(value.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${suffix}`;
}

export function parseTimeOnDate(day, timeStr) {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const suffix = match[3].toUpperCase();
  if (suffix === 'PM' && hours !== 12) hours += 12;
  if (suffix === 'AM' && hours === 12) hours = 0;
  const date = startOfDay(day);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

export function formatDuration(ms) {
  const totalMinutes = Math.max(0, Math.round(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

export const SHIFT_START = '09:30 AM';
export const SHIFT_END = '06:30 PM';
export const LATE_CUTOFF = '10:00 AM';
export const LATE_GRACE_MINUTES = 30;
export const MIN_OVERTIME_MINUTES = 60;

function timeOnDay(day, hours, minutes) {
  const date = startOfDay(day);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

export function lateMinutesOn(day, timeStr) {
  const punched = parseTimeOnDate(day, timeStr);
  if (!punched) return 0;
  const cutoff = timeOnDay(day, 10, 0);
  return Math.max(0, Math.round((punched - cutoff) / 60000));
}

export function isLatePunch(day, timeStr) {
  return lateMinutesOn(day, timeStr) > 0;
}

export function afterShiftMinutesOn(day, timeStr) {
  const punched = parseTimeOnDate(day, timeStr);
  if (!punched) return 0;
  const shiftEnd = timeOnDay(day, 18, 30);
  return Math.max(0, Math.round((punched - shiftEnd) / 60000));
}

// Only full extra hours after the shift end count (minimum 60 minutes).
export function overtimeMinutesOn(day, timeStr) {
  const extra = afterShiftMinutesOn(day, timeStr);
  return extra >= MIN_OVERTIME_MINUTES ? extra : 0;
}

export function latePenaltyDays(lateCount) {
  return Math.floor(Math.max(0, Number(lateCount) || 0) / 2) * 0.5;
}

export function overtimeMinutesForLog(log, fallbackDay) {
  if (!log) return 0;
  if (Number(log.overtimeMinutes) > 0) return Number(log.overtimeMinutes);
  if (log.punchOutTime) return overtimeMinutesOn(fallbackDay || log.date, log.punchOutTime);
  const match = String(log.totalHours || '').match(/(\d+)\s*h\s*(\d+)\s*m/i);
  if (!match) return 0;
  const extra = Number(match[1]) * 60 + Number(match[2]) - 540;
  return extra >= MIN_OVERTIME_MINUTES ? extra : 0;
}

export function eachDay(start, end) {
  const days = [];
  const cursor = startOfDay(start);
  const last = startOfDay(end);
  while (cursor <= last && days.length < 31) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}
