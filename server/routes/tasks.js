import { Router } from 'express';
import mongoose from 'mongoose';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { requireAuth, requireManagerOrAdmin } from '../middleware/auth.js';
import { parseDateInput } from '../utils/time.js';
import { assertTeamEmployee, recordFilter } from '../utils/team.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('tasks'));

router.get('/', async (req, res, next) => {
  try {
    const scope = await recordFilter(req.user);
    const filter = { ...scope };
    if (req.query.employeeId && req.user.role !== 'employee') {
      await assertTeamEmployee(req.user, req.query.employeeId);
      filter.employeeId = req.query.employeeId;
    }
    if (req.query.priority && req.query.priority !== 'All') filter.priority = req.query.priority;
    if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
    const tasks = await Task.find(filter)
      .populate('employeeId', 'name employeeId designation')
      .populate('assignedBy', 'name role designation')
      .sort({ dueDate: 1 });
    const all = await Task.find(scope);
    const summary = {
      total: all.length,
      pending: all.filter((task) => task.status === 'Pending').length,
      inProgress: all.filter((task) => task.status === 'In-progress').length,
      completed: all.filter((task) => task.status === 'Completed').length,
    };
    res.json({ tasks, summary });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    const detail = String(req.body.detail || '').trim();
    if (!title) return res.status(400).json({ message: 'Task title is required' });
    const employee = mongoose.isValidObjectId(req.body.employeeId)
      ? await User.findOne({ _id: req.body.employeeId, role: 'employee' })
      : null;
    if (!employee) return res.status(400).json({ message: 'Assign the task to an employee' });
    await assertTeamEmployee(req.user, employee._id);
    if (!['Urgent', 'Normal', 'Low'].includes(req.body.priority)) {
      return res.status(400).json({ message: 'Choose a priority' });
    }
    const assigner = await User.findById(req.user.id).select('name role');
    const task = await Task.create({
      employeeId: employee._id,
      title,
      detail,
      priority: req.body.priority,
      status: 'Pending',
      dueDate: parseDateInput(req.body.dueDate),
      assignedBy: req.user.id,
      assignedByName: assigner?.name || (req.user.role === 'manager' ? 'Manager' : 'KP Admin'),
      assignedByRole: req.user.role === 'manager' ? 'Manager' : 'Admin',
    });
    const populated = await task.populate([
      { path: 'employeeId', select: 'name employeeId designation' },
      { path: 'assignedBy', select: 'name role designation' },
    ]);
    res.status(201).json({ task: populated });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (req.user.role === 'employee') {
      if (String(task.employeeId) !== String(req.user.id)) {
        return res.status(403).json({ message: 'You can update only your tasks' });
      }
    } else {
      await assertTeamEmployee(req.user, task.employeeId);
    }
    if (req.body.status) {
      if (!['Completed', 'Pending', 'In-progress'].includes(req.body.status)) {
        return res.status(400).json({ message: 'Invalid status' });
      }
      task.status = req.body.status;
    }
    if (req.body.pendingReason !== undefined) {
      const pendingReason = String(req.body.pendingReason || '').trim().slice(0, 600);
      task.pendingReason = pendingReason;
      task.pendingReasonAt = pendingReason ? new Date() : null;
    }
    if (req.body.targetDate !== undefined) {
      task.targetDate = req.body.targetDate ? parseDateInput(req.body.targetDate) : null;
    }
    if (req.user.role !== 'employee') {
      if (req.body.title) task.title = String(req.body.title).trim();
      if (req.body.detail !== undefined) task.detail = String(req.body.detail).trim();
      if (req.body.priority && ['Urgent', 'Normal', 'Low'].includes(req.body.priority)) task.priority = req.body.priority;
      if (req.body.dueDate) task.dueDate = parseDateInput(req.body.dueDate);
    }
    await task.save();
    const populated = await task.populate([
      { path: 'employeeId', select: 'name employeeId designation' },
      { path: 'assignedBy', select: 'name role designation' },
    ]);
    res.json({ task: populated });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    await assertTeamEmployee(req.user, task.employeeId);
    await task.deleteOne();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
