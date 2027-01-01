import { Router } from 'express';
import AttendanceRegularization from '../models/AttendanceRegularization.js';
import Attendance from '../models/Attendance.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import {
  SCOPED_ATTENDANCE_REGEX,
  isScopedDesignations,
  isScopedSupervisor,
} from '../utils/workshopScope.js';
import {
  formatDuration,
  lateMinutesOn,
  overtimeMinutesOn,
  parseDateInput,
  parseTimeOnDate,
  startOfDay,
  toDateKey,
} from '../utils/time.js';
import { recordFilter } from '../utils/team.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('attendance'));

const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Half Day', 'Late Commers', 'On Leave'];

function normalizeTime(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) return null;
  let suffix = match[3] ? match[3].toUpperCase() : '';
  if (suffix) {
    if (hours < 1 || hours > 12) return null;
    if (suffix === 'PM' && hours !== 12) hours += 12;
    if (suffix === 'AM' && hours === 12) hours = 0;
  } else {
    if (hours > 23) return null;
    suffix = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
  }
  const displayHour = suffix === 'PM' || suffix === 'AM' ? hours % 12 || 12 : hours;
  return `${String(displayHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

function derivedStatus({ punchInTime, punchOutTime }) {
  const day = startOfDay();
  if (punchInTime && lateMinutesOn(day, punchInTime) > 0) return 'Late Commers';
  const start = parseTimeOnDate(day, punchInTime);
  const end = parseTimeOnDate(day, punchOutTime);
  if (start && end && (end - start) / 60000 < 300) return 'Half Day';
  return 'Present';
}

async function writeAttendance({ employeeId, managerId, day, punchInTime, punchOutTime, status, remark, authorName }) {
  const start = parseTimeOnDate(day, punchInTime);
  const end = parseTimeOnDate(day, punchOutTime);
  const minutes = start && end ? Math.round((end - start) / 60000) : 0;
  const lateMinutes = punchInTime ? lateMinutesOn(day, punchInTime) : 0;
  const update = {
    managerId: managerId || null,
    punchInTime,
    punchOutTime,
    totalHours: start && end ? formatDuration(end - start) : '00h 00m',
    breakHours: minutes >= 300 ? '00h 30m' : '00h 00m',
    isLate: lateMinutes > 0,
    lateMinutes,
    overtimeMinutes: punchOutTime ? overtimeMinutesOn(day, punchOutTime) : 0,
    status: status || derivedStatus({ punchInTime, punchOutTime }),
  };
  if (start) update.punchInAt = start;
  if (end) update.punchOutAt = end;
  const record = await Attendance.findOneAndUpdate(
    { employeeId, date: day },
    { $set: update },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  if (remark) {
    record.remarks.push({ text: remark, authorName: authorName || 'Admin' });
    await record.save();
  }
  return record;
}

function populateRequest(query) {
  return query
    .populate('employeeId', 'name employeeId employeeCode designation department profilePhoto managerId')
    .populate('resolvedBy', 'name role');
}

router.get('/', async (req, res, next) => {
  try {
    let filter = await recordFilter(req.user, { managerField: 'managerId' });
    // The scoped Workshop Incharge (employee role) reviews regularization
    // requests for Helper / Labour / Welder staff plus his own.
    if (req.user.role === 'employee' && (await isScopedSupervisor(req.user))) {
      const scopedEmployees = await User.find({
        role: 'employee',
        designation: { $in: SCOPED_ATTENDANCE_REGEX },
        isExEmployee: { $ne: true },
      }).select('_id');
      filter = {
        $or: [
          { employeeId: { $in: scopedEmployees.map((member) => member._id) } },
          { employeeId: req.user.id },
          { managerId: req.user.id },
        ],
      };
    }
    const requests = await populateRequest(
      AttendanceRegularization.find(filter).sort({ createdAt: -1 })
    );
    requests.sort(
      (a, b) =>
        (a.status === 'Pending' ? 0 : 1) - (b.status === 'Pending' ? 0 : 1) ||
        new Date(b.createdAt) - new Date(a.createdAt)
    );
    res.json({ requests });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Employees submit attendance regularization requests' });
    }
    const day = parseDateInput(req.body.date);
    if (day > startOfDay()) {
      return res.status(400).json({ message: 'Regularization can be requested only for today or earlier dates' });
    }
    const punchInTime = normalizeTime(req.body.punchInTime);
    const punchOutTime = normalizeTime(req.body.punchOutTime);
    if (punchInTime === null || punchOutTime === null) {
      return res.status(400).json({ message: 'Use a valid time such as 09:30 AM' });
    }
    if (!punchInTime && !punchOutTime) {
      return res.status(400).json({ message: 'Request at least one punch-in or punch-out time' });
    }
    const reason = String(req.body.reason || '').trim();
    if (!reason) return res.status(400).json({ message: 'Explain why attendance needs regularization' });

    const open = await AttendanceRegularization.findOne({
      employeeId: req.user.id,
      date: day,
      status: { $in: ['Pending', 'Granted'] },
    });
    if (open) {
      return res.status(409).json({ message: 'You already have an open regularization request for this date' });
    }
    const employee = await User.findById(req.user.id).select('managerId');
    const request = await AttendanceRegularization.create({
      employeeId: req.user.id,
      managerId: employee?.managerId || null,
      date: day,
      requestedPunchInTime: punchInTime,
      requestedPunchOutTime: punchOutTime,
      reason: reason.slice(0, 500),
      status: 'Pending',
    });
    res.status(201).json({ request });
  } catch (error) {
    next(error);
  }
});

// Admin or the scoped Workshop Incharge decides: mark attendance directly,
// grant the employee self-marking access, or reject. Scoped supervisors may
// only decide requests for Helper / Labour / Welder staff, never their own.
router.post('/:id/decision', async (req, res, next) => {
  try {
    const action = req.body.action;
    if (!['mark', 'grant', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Choose mark, grant or reject' });
    }
    const request = await populateRequest(AttendanceRegularization.findById(req.params.id));
    if (!request) return res.status(404).json({ message: 'Regularization request not found' });
    if (request.status !== 'Pending') {
      return res.status(409).json({ message: 'This regularization request is already finalized' });
    }
    let reviewerRole = 'Admin';
    if (req.user.role !== 'admin') {
      const employee = request.employeeId;
      const employeeId = employee?._id || employee;
      const allowed =
        (await isScopedSupervisor(req.user)) &&
        isScopedDesignations(employee?.designation) &&
        String(employeeId) !== String(req.user.id);
      if (!allowed) {
        return res.status(403).json({ message: 'This request is outside your workshop scope' });
      }
      reviewerRole = 'Workshop Incharge';
    }
    const admin = await User.findById(req.user.id).select('name role designation');
    const remark = String(req.body.remark || '').trim();
    if (action === 'reject' && !remark) {
      return res.status(400).json({ message: 'Add a remark explaining the rejection' });
    }

    if (action === 'mark') {
      const punchInTime = normalizeTime(req.body.punchInTime ?? request.requestedPunchInTime);
      const punchOutTime = normalizeTime(req.body.punchOutTime ?? request.requestedPunchOutTime);
      if (punchInTime === null || punchOutTime === null) {
        return res.status(400).json({ message: 'Use a valid punch time such as 09:30 AM' });
      }
      const status = ATTENDANCE_STATUSES.includes(req.body.status) ? req.body.status : '';
      const employee = await User.findById(request.employeeId).select('managerId');
      await writeAttendance({
        employeeId: request.employeeId,
        managerId: employee?.managerId || request.managerId,
        day: request.date,
        punchInTime,
        punchOutTime,
        status,
        remark: remark || `Attendance regularized by ${admin?.name || 'Admin'}`,
        authorName: admin?.name || 'Admin',
      });
      request.status = 'Marked';
    } else if (action === 'grant') {
      request.status = 'Granted';
    } else {
      request.status = 'Rejected';
    }

    request.adminRemark = remark;
    request.resolvedBy = req.user.id;
    request.resolvedByName = admin?.name || 'Admin';
    request.resolvedByRole = reviewerRole;
    request.decidedAt = new Date();
    await request.save();
    request.employeeId = await User.findById(request.employeeId).select(
      'name employeeId employeeCode designation department profilePhoto managerId'
    );
    res.json({ request });
  } catch (error) {
    next(error);
  }
});

// After an admin grants access, the employee marks their own punch for that date.
router.post('/:id/self-mark', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Employee access required' });
    }
    const request = await AttendanceRegularization.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Regularization request not found' });
    if (String(request.employeeId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'You can mark only your own regularization requests' });
    }
    if (request.status !== 'Granted') {
      return res.status(409).json({ message: 'Attendance marking is not enabled for this request' });
    }
    const punchInTime = normalizeTime(req.body.punchInTime ?? request.requestedPunchInTime);
    const punchOutTime = normalizeTime(req.body.punchOutTime ?? request.requestedPunchOutTime);
    if (punchInTime === null || punchOutTime === null) {
      return res.status(400).json({ message: 'Use a valid punch time such as 09:30 AM' });
    }
    if (!punchInTime && !punchOutTime) {
      return res.status(400).json({ message: 'Add a punch-in or punch-out time before marking attendance' });
    }
    const employee = await User.findById(req.user.id).select('managerId');
    await writeAttendance({
      employeeId: request.employeeId,
      managerId: employee?.managerId || request.managerId,
      day: request.date,
      punchInTime,
      punchOutTime,
      remark: `Self-marked after admin granted attendance access (${toDateKey(request.date)})`,
      authorName: 'Employee',
    });
    request.status = 'Completed';
    request.selfMarkedAt = new Date();
    await request.save();
    res.json({ request, message: 'Attendance marked for the regularized date' });
  } catch (error) {
    next(error);
  }
});

export default router;
