import { Router } from 'express';
import mongoose from 'mongoose';
import Attendance from '../models/Attendance.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { employeeScope, managesEmployee } from '../utils/team.js';
import { saveUpload } from '../utils/mediaStore.js';
import {
  afterShiftMinutesOn,
  eachDay,
  formatDuration,
  formatTimeIST,
  istToday,
  isLatePunch,
  lateMinutesOn,
  latePenaltyDays,
  overtimeMinutesForLog,
  overtimeMinutesOn,
  parseDateInput,
  parseTimeOnDate,
  startOfDay,
  toDateKey,
} from '../utils/time.js';
import { requireModule } from '../utils/permissions.js';
import {
  SCOPED_ATTENDANCE_REGEX,
  isScopedDesignations,
  isScopedSupervisor,
} from '../utils/workshopScope.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('attendance'));

// Managers/admins keep full access; the scoped Workshop Incharge (Firoz
// Ahmad) is an employee-role account, so manager-only routes also admit him.
async function requireAttendanceManager(req, res, next) {
  try {
    if (req.user?.role === 'admin' || req.user?.role === 'manager') return next();
    if (await isScopedSupervisor(req.user)) return next();
    return res.status(403).json({ message: 'Manager or admin access required' });
  } catch (error) {
    next(error);
  }
}

function attendanceScope(user, managerId, scoped) {
  const scope = employeeScope(user, managerId);
  if (!scoped) return scope;
  return {
    ...scope,
    $or: [
      { designation: { $in: SCOPED_ATTENDANCE_REGEX } },
      { _id: user.id },
    ],
  };
}

function canManageAttendance(user, employee, scoped) {
  if (managesEmployee(user, employee)) return true;
  if (!scoped || !employee) return false;
  if (String(employee._id) === String(user.id)) return true;
  return isScopedDesignations(employee.designation);
}

function punchCoords(body, prefix) {
  const lat = Number(body?.[`${prefix}Lat`] ?? body?.latitude);
  const lng = Number(body?.[`${prefix}Lng`] ?? body?.longitude);
  const acc = Number(body?.[`${prefix}Acc`]) || Number(body?.accuracy);
  return {
    [`${prefix}Lat`]: Number.isFinite(lat) ? lat : undefined,
    [`${prefix}Lng`]: Number.isFinite(lng) ? lng : undefined,
    [`${prefix}Accuracy`]: Number.isFinite(acc) && acc > 0 ? acc : undefined,
  };
}

function summarizeRows(rows) {
  const lateCount = rows.filter(
    (row) => row.attendance?.isLate || row.status === 'Late Commers',
  ).length;
  const overtimeMinutes = rows.reduce(
    (sum, row) => sum + overtimeMinutesForLog(row.attendance, row.date),
    0,
  );
  return {
    lateCount,
    latePenaltyAbsentDays: latePenaltyDays(lateCount),
    overtimeMinutes,
    overtimeHours: Math.round((overtimeMinutes / 60) * 10) / 10,
  };
}

async function rollCall(dateStr, user, managerId, scoped) {
  const day = parseDateInput(dateStr);
  const next = new Date(day);
  next.setDate(next.getDate() + 1);
  const employees = await User.find({ ...attendanceScope(user, managerId, scoped), status: 'Active' }).sort({ name: 1 });
  const logs = await Attendance.find({
    employeeId: { $in: employees.map((employee) => employee._id) },
    date: { $gte: day, $lt: next },
  });
  const byEmployee = new Map(logs.map((log) => [String(log.employeeId), log]));
  const rows = employees.map((employee) => {
    const attendance = byEmployee.get(String(employee._id)) || null;
    return {
      employee,
      attendance,
      status: attendance?.status || 'Absent',
    };
  });
  const count = (status) => rows.filter((row) => row.status === status).length;
  const summary = summarizeRows(rows);
  return {
    date: toDateKey(day),
    stats: {
      total: rows.length,
      present: count('Present'),
      absent: count('Absent'),
      halfDay: count('Half Day'),
      late: count('Late Commers'),
      onLeave: count('On Leave'),
      ...summary,
    },
    rows,
  };
}

// Weekly/monthly roll call: one row per employee per day in the inclusive range.
async function rollRange(fromStr, toStr, user, managerId, scoped) {
  const span = eachDay(parseDateInput(fromStr), parseDateInput(toStr));
  const days = (span.length ? span : [startOfDay()]).reverse();
  const first = days[days.length - 1];
  const last = days[0];
  const next = new Date(last);
  next.setDate(next.getDate() + 1);
  const employees = await User.find({ ...attendanceScope(user, managerId, scoped), status: 'Active' }).sort({ name: 1 });
  const employeeIds = employees.map((employee) => employee._id);
  const logs = await Attendance.find({
    employeeId: { $in: employeeIds },
    date: { $gte: first, $lt: next },
  });
  const byKey = new Map(
    logs.map((log) => [`${String(log.employeeId)}|${toDateKey(log.date)}`, log]),
  );
  const rows = [];
  for (const day of days) {
    for (const employee of employees) {
      const attendance = byKey.get(`${String(employee._id)}|${toDateKey(day)}`) || null;
      rows.push({
        date: toDateKey(day),
        employee,
        attendance,
        status: attendance?.status || 'Absent',
      });
    }
  }
  const count = (status) => rows.filter((row) => row.status === status).length;
  const summary = summarizeRows(rows);
  return {
    from: toDateKey(first),
    to: toDateKey(last),
    days: days.length,
    stats: {
      total: rows.length,
      present: count('Present'),
      absent: count('Absent'),
      halfDay: count('Half Day'),
      late: count('Late Commers'),
      onLeave: count('On Leave'),
      ...summary,
    },
    rows,
  };
}

router.get('/', requireAttendanceManager, async (req, res, next) => {
  try {
    const scoped = await isScopedSupervisor(req.user);
    if (req.query.from && req.query.to) {
      return res.json(await rollRange(req.query.from, req.query.to, req.user, req.query.managerId, scoped));
    }
    res.json(await rollCall(req.query.date, req.user, req.query.managerId, scoped));
  } catch (error) {
    next(error);
  }
});

router.get('/me', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') return res.status(403).json({ message: 'Employee access required' });
    const filter = { employeeId: req.user.id };
    if (req.query.month && /^\d{4}-\d{2}$/.test(req.query.month)) {
      const [year, month] = req.query.month.split('-').map(Number);
      filter.date = { $gte: new Date(year, month - 1, 1), $lt: new Date(year, month, 1) };
    }
    const logs = await Attendance.find(filter).sort({ date: -1 }).limit(req.query.month ? 32 : 90).lean();
    const todayRecord = await Attendance.findOne({ employeeId: req.user.id, date: istToday() }).lean();
    const monthKey = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : `${startOfDay().getFullYear()}-${String(startOfDay().getMonth() + 1).padStart(2, '0')}`;
    const [summaryYear, summaryMonth] = monthKey.split('-').map(Number);
    const monthStart = new Date(summaryYear, summaryMonth - 1, 1);
    const monthEnd = new Date(summaryYear, summaryMonth, 1);
    const monthLogs = req.query.month
      ? logs.filter((log) => log.date >= monthStart && log.date < monthEnd)
      : await Attendance.find({
          employeeId: req.user.id,
          date: { $gte: monthStart, $lt: monthEnd },
        }).lean();
    const summary = summarizeRows(
      monthLogs.map((log) => ({ date: log.date, status: log.status, attendance: log })),
    );
    res.json({
      today: todayRecord || null,
      logs,
      summary: { month: monthKey, ...summary },
      scopedTeam: await isScopedSupervisor(req.user),
    });
  } catch (error) {
    next(error);
  }
});

// Capture the overtime reason while the employee is still working after 06:30 PM.
router.patch('/me/overtime-reason', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') return res.status(403).json({ message: 'Employee access required' });
    const record = await Attendance.findOne({ employeeId: req.user.id, date: startOfDay() });
    if (!record?.punchInTime) {
      return res.status(400).json({ message: 'Punch in before adding an overtime reason' });
    }
    if (record.punchOutTime) {
      return res.status(400).json({ message: 'Overtime reason can no longer be edited after punch out' });
    }
    record.overtimeReason = String(req.body.overtimeReason || '').trim().slice(0, 300);
    await record.save();
    res.json({ attendance: record });
  } catch (error) {
    next(error);
  }
});

// Approve/reject decisions are stored as remark entries (schema unchanged):
// "[APPROVED]" or "[REJECTED] <reason>". The latest one wins.
function reviewFromRemarks(remarks) {
  const list = Array.isArray(remarks) ? remarks : [];
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const match = String(list[index]?.text || '').match(/^\[(APPROVED|REJECTED)\]\s*(.*)$/);
    if (!match) continue;
    return {
      status: match[1] === 'APPROVED' ? 'Approved' : 'Rejected',
      reason: match[2] || '',
      by: list[index]?.authorName || '',
      at: list[index]?.createdAt || null,
    };
  }
  return null;
}

function slimTeamLog(log) {
  return {
    date: toDateKey(log.date),
    status: log.status || '',
    punchInTime: log.punchInTime || '',
    punchOutTime: log.punchOutTime || '',
    punchInLat: log.punchInLat ?? null,
    punchInLng: log.punchInLng ?? null,
    punchOutLat: log.punchOutLat ?? null,
    punchOutLng: log.punchOutLng ?? null,
    totalHours: log.totalHours || '',
    isLate: Boolean(log.isLate),
    lateMinutes: log.lateMinutes || 0,
    snapshotUrl: log.snapshotUrl || '',
    review: reviewFromRemarks(log.remarks),
  };
}

function hoursValue(value) {
  const match = String(value || '').match(/(\d+)\s*h(?:\s*(\d+))?/i);
  return match ? Number(match[1]) + Number(match[2] || 0) / 60 : 0;
}

function emptyTeamStats() {
  return { present: 0, absent: 0, halfDay: 0, late: 0, onLeave: 0, notIn: 0, hours: 0 };
}

function tallyTeamDay(stats, status, isLate, hours) {
  if (status === 'Present' || status === 'Late Commers') stats.present += 1;
  else if (status === 'Absent') stats.absent += 1;
  else if (status === 'Half Day') stats.halfDay += 1;
  else if (status === 'On Leave') stats.onLeave += 1;
  if (isLate || status === 'Late Commers') stats.late += 1;
  stats.hours += hours;
}

// Scoped workshop attendance for the Workshop Incharge (Firoz Ahmad, 10007):
// Helper / Labour / Labor / Welder staff plus his own record. Supports
// ?date=YYYY-MM-DD (day roll call, default today) and ?month=YYYY-MM
// (per-employee day grid + monthly aggregates). Every other role gets 403.
router.get('/team', async (req, res, next) => {
  try {
    if (!(await isScopedSupervisor(req.user))) {
      return res.status(403).json({ message: 'Scoped team access required' });
    }
    const monthParam = String(req.query.month || '');
    const monthMode = /^\d{4}-\d{2}$/.test(monthParam);
    const day = monthMode
      ? null
      : req.query.date
        ? parseDateInput(req.query.date)
        : startOfDay();
    const employees = await User.find({
      ...attendanceScope(req.user, undefined, true),
      status: 'Active',
    })
      .sort({ name: 1 })
      .select('name employeeId employeeCode designation role phone')
      .lean();
    const employeeIds = employees.map((employee) => employee._id);

    if (monthMode) {
      const [year, month] = monthParam.split('-').map(Number);
      const monthStart = new Date(year, month - 1, 1);
      const monthEnd = new Date(year, month, 1);
      const logs = employeeIds.length
        ? await Attendance.find({
            employeeId: { $in: employeeIds },
            date: { $gte: monthStart, $lt: monthEnd },
          }).lean()
        : [];
      const totals = emptyTeamStats();
      const rows = employees.map((employee) => {
        const days = logs
          .filter((log) => String(log.employeeId) === String(employee._id))
          .sort((a, b) => new Date(a.date) - new Date(b.date))
          .map(slimTeamLog);
        const stats = emptyTeamStats();
        for (const entry of days) {
          tallyTeamDay(stats, entry.status, entry.isLate, hoursValue(entry.totalHours));
        }
        for (const key of Object.keys(totals)) totals[key] += stats[key];
        return { employee, days, stats };
      });
      totals.hours = Math.round(totals.hours * 10) / 10;
      return res.json({
        mode: 'month',
        month: monthParam,
        stats: { total: rows.length, ...totals },
        rows,
      });
    }

    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    const recentStart = new Date(day);
    recentStart.setDate(recentStart.getDate() - 6);
    const logs = employeeIds.length
      ? await Attendance.find({
          employeeId: { $in: employeeIds },
          date: { $gte: recentStart, $lt: next },
        }).lean()
      : [];
    const key = (employeeId, date) => `${String(employeeId)}|${toDateKey(date)}`;
    const byDay = new Map(logs.map((log) => [key(log.employeeId, log.date), log]));
    const dayKey = toDateKey(day);
    const rows = employees.map((employee) => {
      const today = byDay.get(key(employee._id, day)) || null;
      const recent = logs
        .filter(
          (log) =>
            String(log.employeeId) === String(employee._id) &&
            toDateKey(log.date) !== dayKey,
        )
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5)
        .map(slimTeamLog);
      return {
        employee,
        status: today?.status || 'Not punched in',
        attendance: today ? slimTeamLog(today) : null,
        recent,
      };
    });
    const count = (statuses) =>
      rows.filter((row) => statuses.includes(row.status)).length;
    res.json({
      mode: 'day',
      date: dayKey,
      stats: {
        total: rows.length,
        present: count(['Present', 'Late Commers']),
        absent: count(['Absent']),
        notIn: rows.filter((row) => !row.attendance).length,
        onLeave: count(['On Leave']),
        halfDay: count(['Half Day']),
        late: rows.filter(
          (row) => row.attendance && (row.attendance.isLate || row.status === 'Late Commers'),
        ).length,
      },
      rows,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/logs/:employeeId', requireAttendanceManager, async (req, res, next) => {
  try {
    const employee = await User.findById(req.params.employeeId);
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    if (!canManageAttendance(req.user, employee, await isScopedSupervisor(req.user))) {
      return res.status(403).json({ message: 'This employee is not in your team' });
    }
    const logs = await Attendance.find({ employeeId: employee._id }).sort({ date: -1 }).limit(60);
    res.json({ employee, logs });
  } catch (error) {
    next(error);
  }
});

router.post('/punch', upload.single('snapshot'), async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') return res.status(403).json({ message: 'Employee access required' });
    const action = req.body.action === 'out' ? 'out' : 'in';
    // A webcam snapshot is required by default; clients may explicitly opt into
    // a snapshot-less punch (e.g. camera blocked) via allowNoSnapshot=true.
    const noSnapshot = !req.file;
    if (noSnapshot && req.body.allowNoSnapshot !== 'true') {
      return res.status(400).json({ message: 'A webcam snapshot is required to mark attendance' });
    }
    if (req.file && !req.file.mimetype.startsWith('image/')) {
      return res.status(400).json({ message: 'Snapshot must be an image' });
    }

    const day = istToday();
    const capturedAt = new Date();
    const stamp = formatTimeIST(capturedAt);
    const snapshotUrl = req.file ? `/api/media/${await saveUpload(req.file, req.user.id)}` : '';
    const location = String(req.body.location || '').trim().slice(0, 180) || 'Location unavailable';
    const employee = await User.findById(req.user.id).select('managerId');
    let record = await Attendance.findOne({ employeeId: req.user.id, date: day });

    if (action === 'in') {
      if (record?.punchInTime) return res.status(400).json({ message: 'You have already punched in today' });
      if (record?.status === 'On Leave') {
        return res.status(400).json({ message: 'You are marked on leave today' });
      }
      const lateMinutes = lateMinutesOn(day, stamp);
      const isLate = lateMinutes > 0;
      if (!record) {
        record = new Attendance({ employeeId: req.user.id, date: day });
      }
      record.managerId = employee?.managerId || null;
      record.punchInTime = stamp;
      record.punchInAt = capturedAt;
      record.punchInLocation = location;
      Object.assign(record, punchCoords(req.body, 'punchIn'));
      record.snapshotUrl = snapshotUrl;
      record.isLate = isLate;
      record.lateMinutes = lateMinutes;
      record.status = isLatePunch(day, stamp) ? 'Late Commers' : 'Present';
      record.breakHours = '00h 00m';
      await record.save();
      return res.json({
        attendance: record,
        message: isLate
          ? `Punched in at ${stamp} · late by ${lateMinutes} minute${lateMinutes === 1 ? '' : 's'}`
          : `Punched in at ${stamp}`,
      });
    }

    if (!record?.punchInTime) return res.status(400).json({ message: 'Punch in before punching out' });
    if (record.punchOutTime) return res.status(400).json({ message: 'You have already punched out today' });

    const overtimeReason = String(req.body.overtimeReason || '').trim().slice(0, 300);
    if (afterShiftMinutesOn(day, stamp) > 0 && !overtimeReason) {
      return res.status(400).json({
        message: 'Add an overtime reason before punching out after 06:30 PM',
      });
    }

    const start = parseTimeOnDate(day, record.punchInTime);
    const end = parseTimeOnDate(day, stamp);
    const totalHours = start && end ? formatDuration(end - start) : '00h 00m';
    const minutes = start && end ? Math.round((end - start) / 60000) : 0;
    const overtimeMinutes = overtimeMinutesOn(day, stamp);
    record.managerId = employee?.managerId || null;
    record.punchOutTime = stamp;
    record.punchOutAt = capturedAt;
    record.punchOutLocation = location;
    Object.assign(record, punchCoords(req.body, 'punchOut'));
    record.punchOutSnapshotUrl = snapshotUrl;
    record.totalHours = totalHours;
    record.breakHours = minutes >= 300 ? '00h 30m' : '00h 00m';
    record.overtimeMinutes = overtimeMinutes;
    record.overtimeReason = overtimeReason;
    if (minutes > 0 && minutes < 300 && record.status !== 'On Leave') record.status = 'Half Day';
    await record.save();
    const overtimeNote = overtimeMinutes
      ? ` · ${Math.round((overtimeMinutes / 60) * 10) / 10} h qualified overtime`
      : '';
    res.json({ attendance: record, message: `Punched out at ${stamp}${overtimeNote}` });
  } catch (error) {
    next(error);
  }
});

const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Half Day', 'Late Commers', 'On Leave'];

// Manual correction of a single day's attendance from the employee detail page.
router.put('/log', requireAttendanceManager, async (req, res, next) => {
  try {
    const employee = await User.findById(req.body.employeeId).select('role managerId designation');
    if (!employee || employee.role !== 'employee') {
      return res.status(404).json({ message: 'Employee not found' });
    }
    if (!canManageAttendance(req.user, employee, await isScopedSupervisor(req.user))) {
      return res.status(403).json({ message: 'This employee is not in your team' });
    }
    const day = parseDateInput(req.body.date);
    const status = ATTENDANCE_STATUSES.includes(req.body.status) ? req.body.status : 'Present';
    const punchInTime = String(req.body.punchInTime || '').trim().slice(0, 20);
    const punchOutTime = String(req.body.punchOutTime || '').trim().slice(0, 20);
    let totalHours = String(req.body.totalHours || '').trim().slice(0, 20);
    const start = parseTimeOnDate(day, punchInTime);
    const end = parseTimeOnDate(day, punchOutTime);
    if (!totalHours && start && end) totalHours = formatDuration(end - start);
    const lateMinutes = lateMinutesOn(day, punchInTime);
    const record = await Attendance.findOneAndUpdate(
      { employeeId: employee._id, date: day },
      {
        $set: {
          managerId: employee.managerId || null,
          status,
          punchInTime,
          punchOutTime,
          totalHours: totalHours || '00h 00m',
          breakHours: String(req.body.breakHours || '').trim().slice(0, 20) || '00h 00m',
          isLate: lateMinutes > 0,
          lateMinutes,
          overtimeMinutes: overtimeMinutesOn(day, punchOutTime),
          overtimeReason: String(req.body.overtimeReason || '').trim().slice(0, 300),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    const note = String(req.body.note || req.body.remark || '').trim().slice(0, 300);
    if (note) {
      const author = await User.findById(req.user.id).select('name').lean();
      record.remarks.push({ text: note, authorName: author?.name || 'Admin' });
      await record.save();
    }
    res.json({ attendance: record });
  } catch (error) {
    next(error);
  }
});

router.post('/remark', requireAttendanceManager, async (req, res, next) => {
  try {
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ message: 'Remark text is required' });
    const day = parseDateInput(req.body.date);
    const employee = await User.findById(req.body.employeeId);
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    if (!canManageAttendance(req.user, employee, await isScopedSupervisor(req.user))) {
      return res.status(403).json({ message: 'This employee is not in your team' });
    }
    const author = await User.findById(req.user.id);
    let record = await Attendance.findOne({ employeeId: employee._id, date: day });
    if (!record) {
      record = new Attendance({
        employeeId: employee._id,
        managerId: employee.managerId || null,
        date: day,
        status: 'Absent',
        totalHours: '00h 00m',
        breakHours: '00h 00m',
      });
    }
    record.remarks.push({ text, authorName: author?.name || 'Admin' });
    await record.save();
    res.json({ attendance: record });
  } catch (error) {
    next(error);
  }
});

router.post('/mark-all', requireAttendanceManager, async (req, res, next) => {
  try {
    const day = parseDateInput(req.body.date);
    const scoped = await isScopedSupervisor(req.user);
    const status = ATTENDANCE_STATUSES.includes(req.body.status) ? req.body.status : 'Present';
    // Optional subset (e.g. the rows currently visible after a search filter).
    // Ids are still intersected with the caller's attendance scope.
    const idFilter = Array.isArray(req.body.employeeIds) && req.body.employeeIds.length
      ? req.body.employeeIds.filter((id) => mongoose.isValidObjectId(id))
      : null;
    const query = {
      ...attendanceScope(req.user, req.body.managerId, scoped),
      status: 'Active',
    };
    if (idFilter) query._id = { $in: idFilter };
    // The scoped Workshop Incharge never bulk-marks his own record.
    if (scoped) query._id = { ...(query._id || {}), $ne: req.user.id };
    const employees = await User.find(query);
    const withPunches = status === 'Present' || status === 'Half Day' || status === 'Late Commers';
    for (const employee of employees) {
      const existing = await Attendance.findOne({ employeeId: employee._id, date: day });
      if (existing?.status === 'On Leave') continue;
      if (!existing) {
        await Attendance.create({
          employeeId: employee._id,
          managerId: employee.managerId || null,
          date: day,
          status,
          punchInTime: withPunches ? '09:30 AM' : '',
          punchOutTime: withPunches ? '06:30 PM' : '',
          totalHours: withPunches ? '09h 00m' : '00h 00m',
          breakHours: withPunches ? '00h 30m' : '00h 00m',
          isLate: false,
          lateMinutes: 0,
          overtimeMinutes: 0,
        });
        continue;
      }
      existing.managerId = employee.managerId || null;
      existing.status = status;
      if (withPunches) {
        if (!existing.punchInTime) existing.punchInTime = '09:30 AM';
        if (!existing.punchOutTime) {
          existing.punchOutTime = '06:30 PM';
          existing.totalHours = '09h 00m';
          existing.breakHours = '00h 30m';
        }
      }
      await existing.save();
    }
    res.json({
      ...(await rollCall(toDateKey(day), req.user, req.body.managerId, scoped)),
      marked: employees.length,
      status,
    });
  } catch (error) {
    next(error);
  }
});

// Approve or reject a single day's attendance entry. The decision is recorded
// as a remark ("[APPROVED]" / "[REJECTED] <reason>") so no schema change is
// needed; the latest decision wins. Self-approval is blocked.
router.post('/entry-decision', requireAttendanceManager, async (req, res, next) => {
  try {
    const action = req.body.action === 'reject' ? 'reject' : req.body.action === 'approve' ? 'approve' : '';
    if (!action) return res.status(400).json({ message: 'Choose approve or reject' });
    const employee = await User.findById(req.body.employeeId).select('role managerId name designation');
    if (!employee || employee.role !== 'employee') {
      return res.status(404).json({ message: 'Employee not found' });
    }
    const scoped = await isScopedSupervisor(req.user);
    if (!canManageAttendance(req.user, employee, scoped)) {
      return res.status(403).json({ message: 'This employee is not in your team' });
    }
    if (String(employee._id) === String(req.user.id)) {
      return res.status(403).json({ message: 'You cannot approve or reject your own attendance' });
    }
    const reason = String(req.body.reason || '').trim().slice(0, 300);
    if (action === 'reject' && !reason) {
      return res.status(400).json({ message: 'Add a reason for the rejection' });
    }
    const day = parseDateInput(req.body.date);
    const record = await Attendance.findOne({ employeeId: employee._id, date: day });
    if (!record) {
      return res.status(404).json({ message: 'No attendance entry exists for this date' });
    }
    const author = await User.findById(req.user.id).select('name').lean();
    const authorName = author?.name || 'Admin';
    record.remarks.push({
      text: action === 'approve' ? '[APPROVED]' : `[REJECTED] ${reason}`,
      authorName,
    });
    await record.save();
    res.json({
      attendance: record,
      review: reviewFromRemarks(record.remarks),
      message: action === 'approve' ? 'Attendance approved' : 'Attendance rejected',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
