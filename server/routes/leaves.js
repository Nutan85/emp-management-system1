import { Router } from 'express';
import Leave from '../models/Leave.js';
import Attendance from '../models/Attendance.js';
import User from '../models/User.js';
import { requireAuth, requireManagerOrAdmin } from '../middleware/auth.js';
import { eachDay, parseDateInput } from '../utils/time.js';
import { leaveDays, summarizeLeaves } from '../utils/leaveBalance.js';
import { assertTeamEmployee, assertTeamRecord, recordFilter } from '../utils/team.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('leaves'));

const TYPES = ['Casual Leave', 'Sick Leave', 'Comp Off', 'Earned Leave'];

router.get('/', async (req, res, next) => {
  try {
    const filter = await recordFilter(req.user, { managerField: 'managerId' });
    if (req.query.employeeId && req.user.role !== 'employee') {
      await assertTeamEmployee(req.user, req.query.employeeId);
      filter.employeeId = req.query.employeeId;
    }
    const leaves = await Leave.find(filter)
      .populate('employeeId', 'name employeeId designation department managerId')
      .populate('managerId', 'name employeeId role')
      .sort({ createdAt: -1 });
    const balances = req.user.role === 'employee' ? summarizeLeaves(leaves) : [];
    res.json({ leaves, balances });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') return res.status(403).json({ message: 'Employees submit leave requests' });
    const leaveType = req.body.leaveType;
    const reason = String(req.body.reason || '').trim();
    if (!TYPES.includes(leaveType)) return res.status(400).json({ message: 'Choose a valid leave type' });
    if (!reason) return res.status(400).json({ message: 'Reason is required' });
    const startDate = parseDateInput(req.body.startDate);
    const endDate = parseDateInput(req.body.endDate);
    if (endDate < startDate) return res.status(400).json({ message: 'End date cannot be before the start date' });
    const days = leaveDays(startDate, endDate);
    if (days > 31) return res.status(400).json({ message: 'Leave cannot exceed 31 days' });
    const prior = await Leave.find({ employeeId: req.user.id, status: 'Approved' });
    const balance = summarizeLeaves(prior).find((item) => item.type === leaveType);
    if (days > balance.remaining) {
      return res.status(400).json({
        message: `${leaveType} has ${balance.remaining} day${balance.remaining === 1 ? '' : 's'} left. This request is ${days} day${days === 1 ? '' : 's'}.`,
      });
    }
    const employee = await User.findById(req.user.id).select('managerId');
    const leave = await Leave.create({
      employeeId: req.user.id,
      managerId: employee?.managerId || null,
      leaveType,
      startDate,
      endDate,
      reason,
      status: 'Pending',
    });
    res.status(201).json({ leave });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    const remark = String(req.body.remark || '').trim();
    if (status === 'Rejected' && !remark) {
      return res.status(400).json({ message: 'Add a remark explaining the rejection' });
    }
    const leave = await Leave.findById(req.params.id);
    if (!leave) return res.status(404).json({ message: 'Leave request not found' });
    if (leave.status !== 'Pending') {
      return res.status(409).json({ message: 'This leave request is already finalized and cannot be changed' });
    }
    await assertTeamRecord(req.user, leave);
    const admin = await User.findById(req.user.id);
    leave.status = status;
    leave.remark = remark;
    leave.remarkBy = remark ? admin?.name || 'Admin' : '';
    leave.decidedAt = new Date();
    await leave.save();
    if (status === 'Approved') {
      const employee = await User.findById(leave.employeeId).select('managerId');
      const managerId = leave.managerId || employee?.managerId || null;
      for (const day of eachDay(leave.startDate, leave.endDate)) {
        const existing = await Attendance.findOne({ employeeId: leave.employeeId, date: day });
        if (existing?.punchInTime) continue;
        await Attendance.findOneAndUpdate(
          { employeeId: leave.employeeId, date: day },
          { $set: { status: 'On Leave', managerId, totalHours: '00h 00m', breakHours: '00h 00m' } },
          { upsert: true, setDefaultsOnInsert: true }
        );
      }
    }
    await leave.populate('employeeId', 'name employeeId designation department managerId');
    const populated = await leave.populate('managerId', 'name employeeId role');
    res.json({ leave: populated });
  } catch (error) {
    next(error);
  }
});

export default router;
