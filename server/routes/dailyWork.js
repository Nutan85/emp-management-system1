import { Router } from 'express';
import mongoose from 'mongoose';
import DailyWork from '../models/DailyWork.js';
import User from '../models/User.js';
import { requireAuth, requireManagerOrAdmin } from '../middleware/auth.js';
import { parseDateInput, toDateKey } from '../utils/time.js';
import { assertTeamEmployee, assertTeamRecord, recordFilter } from '../utils/team.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('dailyWork'));

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const POPULATE = [
  { path: 'employeeId', select: 'name employeeId designation department managerId' },
  { path: 'managerId', select: 'name employeeId' },
  { path: 'reviewedBy', select: 'name role' },
];

function resolveDate(value) {
  const text = String(value || '').trim();
  if (!text) return toDateKey(new Date());
  if (!DATE_PATTERN.test(text)) return null;
  const parsed = parseDateInput(text);
  return Number.isNaN(parsed.getTime()) ? null : toDateKey(parsed);
}

function text(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean).join('\n');
  return String(value || '').trim();
}

router.post('/', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Employees submit daily work' });
    }
    const date = resolveDate(req.body.date);
    if (!date) return res.status(400).json({ message: 'Enter a valid date (YYYY-MM-DD)' });
    if (date > toDateKey(new Date())) {
      return res.status(400).json({ message: 'Daily work cannot be submitted for a future date' });
    }
    const summary = text(req.body.summary || req.body.workDone);
    if (!summary) return res.status(400).json({ message: 'Describe the work you completed' });
    const hoursSpent = Number(req.body.hoursSpent);
    if (req.body.hoursSpent === undefined || req.body.hoursSpent === '' || !Number.isFinite(hoursSpent) || hoursSpent < 0 || hoursSpent > 24) {
      return res.status(400).json({ message: 'Hours spent is required and must be between 0 and 24' });
    }

    const employee = await User.findById(req.user.id).select('managerId');
    const fields = {
      summary,
      tasksWorkedOn: text(req.body.tasksWorkedOn),
      hoursSpent: Number.isFinite(hoursSpent) ? hoursSpent : 0,
      blockers: text(req.body.blockers),
      nextPlan: text(req.body.nextPlan),
      managerId: employee?.managerId || null,
    };

    const existing = await DailyWork.findOne({ employeeId: req.user.id, date });
    if (existing) {
      if (existing.status === 'reviewed') {
        return res.status(409).json({ message: 'This submission has already been reviewed and can no longer be edited' });
      }
      Object.assign(existing, fields);
      await existing.save();
      const populated = await existing.populate(POPULATE);
      return res.json({ dailyWork: populated, updated: true });
    }

    const dailyWork = await DailyWork.create({ employeeId: req.user.id, date, ...fields });
    const populated = await dailyWork.populate(POPULATE);
    res.status(201).json({ dailyWork: populated, updated: false });
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'employee') {
      filter.employeeId = req.user.id;
    } else if (req.user.role === 'manager') {
      if (req.query.employeeId) {
        await assertTeamEmployee(req.user, req.query.employeeId);
        filter.employeeId = req.query.employeeId;
      } else {
        Object.assign(filter, await recordFilter(req.user, { managerField: 'managerId' }));
      }
    } else {
      if (req.query.employeeId && mongoose.isValidObjectId(req.query.employeeId)) {
        filter.employeeId = req.query.employeeId;
      }
      if (req.query.managerId && mongoose.isValidObjectId(req.query.managerId)) {
        filter.managerId = req.query.managerId;
      }
    }
    if (req.query.date) {
      const date = resolveDate(req.query.date);
      if (!date) return res.status(400).json({ message: 'Enter a valid date (YYYY-MM-DD)' });
      filter.date = date;
    }
    const summaryFilter = { ...filter };
    if (req.query.status === 'submitted' || req.query.status === 'reviewed') filter.status = req.query.status;

    const dailyWorks = await DailyWork.find(filter).populate(POPULATE).sort({ date: -1, createdAt: -1 });
    const summaryDocs = filter.status
      ? await DailyWork.find(summaryFilter).select('status')
      : dailyWorks;
    const summary = {
      total: summaryDocs.length,
      submitted: summaryDocs.filter((item) => item.status === 'submitted').length,
      reviewed: summaryDocs.filter((item) => item.status === 'reviewed').length,
    };
    res.json({ dailyWorks, summary });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/review', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const dailyWork = await DailyWork.findById(req.params.id);
    if (!dailyWork) return res.status(404).json({ message: 'Daily work submission not found' });
    await assertTeamRecord(req.user, dailyWork);

    const remark = text(req.body.remark);
    dailyWork.status = 'reviewed';
    dailyWork.reviewedBy = req.user.id;
    dailyWork.reviewedAt = new Date();
    if (req.user.role === 'manager') dailyWork.managerRemark = remark;
    else dailyWork.adminRemark = remark;
    await dailyWork.save();

    const populated = await dailyWork.populate(POPULATE);
    res.json({ dailyWork: populated });
  } catch (error) {
    next(error);
  }
});

export default router;
