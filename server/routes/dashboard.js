import { Router } from 'express';
import User from '../models/User.js';
import Attendance from '../models/Attendance.js';
import Leave from '../models/Leave.js';
import Expense from '../models/Expense.js';
import Task from '../models/Task.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { startOfDay, toDateKey } from '../utils/time.js';
import { summarizeLeaves } from '../utils/leaveBalance.js';

const router = Router();

function shiftDay(offset) {
  const date = startOfDay(new Date());
  date.setDate(date.getDate() + offset);
  return date;
}

router.get('/admin', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const staff = await User.find({ role: 'employee', status: 'Active', salary: { $gt: 0 } }).sort({ name: 1 });
    const payroll = staff.reduce(
      (sum, person) => {
        sum.staffCount += 1;
        sum.oldBalance += person.oldBalance || 0;
        sum.payableSalary += person.salary || 0;
        sum.loanSummary += person.loan || 0;
        sum.deduction += person.deduction || 0;
        sum.netPayable += person.balance || 0;
        return sum;
      },
      { staffCount: 0, oldBalance: 0, payableSalary: 0, loanSummary: 0, deduction: 0, netPayable: 0 }
    );

    const today = startOfDay();
    const tomorrow = shiftDay(1);
    const active = await User.find({ role: 'employee', status: 'Active' });
    const todayLogs = await Attendance.find({ date: { $gte: today, $lt: tomorrow } });
    const byEmployee = new Map(todayLogs.map((log) => [String(log.employeeId), log.status]));
    const statuses = active.map((person) => byEmployee.get(String(person._id)) || 'Absent');
    const attendance = {
      total: statuses.length,
      present: statuses.filter((status) => status === 'Present').length,
      absent: statuses.filter((status) => status === 'Absent').length,
      halfDay: statuses.filter((status) => status === 'Half Day').length,
      late: statuses.filter((status) => status === 'Late Commers').length,
      onLeave: statuses.filter((status) => status === 'On Leave').length,
    };

    const trend = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = shiftDay(-offset);
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      const logs = await Attendance.find({ date: { $gte: day, $lt: next } });
      trend.push({
        date: day.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        present: logs.filter((log) => ['Present', 'Late Commers', 'Half Day'].includes(log.status)).length,
        absent: logs.filter((log) => log.status === 'Absent').length,
        leave: logs.filter((log) => log.status === 'On Leave').length,
      });
    }

    const expenses = await Expense.find({ status: { $ne: 'Rejected' } });
    const bucket = {};
    for (const expense of expenses) {
      bucket[expense.category] = (bucket[expense.category] || 0) + expense.amount;
    }
    const expensesByCategory = Object.entries(bucket).map(([name, value]) => ({ name, value }));

    const [pendingLeaves, pendingExpenses, tasks] = await Promise.all([
      Leave.find({ status: 'Pending' }).populate('employeeId', 'name employeeId').sort({ createdAt: -1 }).limit(5),
      Expense.find({ status: 'Pending' }).populate('employeeId', 'name employeeId').sort({ createdAt: -1 }).limit(5),
      Task.find().populate('employeeId', 'name').sort({ dueDate: 1 }),
    ]);
    const taskSummary = {
      total: tasks.length,
      pending: tasks.filter((task) => task.status === 'Pending').length,
      inProgress: tasks.filter((task) => task.status === 'In-progress').length,
      completed: tasks.filter((task) => task.status === 'Completed').length,
    };

    res.json({
      payroll,
      staff,
      attendance,
      attendanceTrend: trend,
      expensesByCategory,
      pendingLeaves,
      pendingExpenses,
      taskSummary,
      recentTasks: tasks.slice(0, 5),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/manager', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'manager') return res.status(403).json({ message: 'Manager access required' });
    const team = await User.find({ role: 'employee', managerId: req.user.id, status: 'Active' }).sort({ name: 1 });
    const ids = team.map((person) => person._id);
    const today = startOfDay();
    const tomorrow = shiftDay(1);
    const todayLogs = await Attendance.find({ employeeId: { $in: ids }, date: { $gte: today, $lt: tomorrow } });
    const byEmployee = new Map(todayLogs.map((log) => [String(log.employeeId), log]));
    const rows = team.map((person) => {
      const attendance = byEmployee.get(String(person._id)) || null;
      return { employee: person, attendance, status: attendance?.status || 'Absent' };
    });
    const count = (status) => rows.filter((row) => row.status === status).length;

    const trend = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = shiftDay(-offset);
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      const logs = await Attendance.find({ employeeId: { $in: ids }, date: { $gte: day, $lt: next } });
      trend.push({
        date: day.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        present: logs.filter((log) => ['Present', 'Late Commers', 'Half Day'].includes(log.status)).length,
        absent: logs.filter((log) => log.status === 'Absent').length,
        leave: logs.filter((log) => log.status === 'On Leave').length,
      });
    }

    const [pendingLeaves, pendingExpenses, tasks, pendingLeaveCount, pendingExpenseCount] = await Promise.all([
      Leave.find({ employeeId: { $in: ids }, status: 'Pending' })
        .populate('employeeId', 'name employeeId')
        .sort({ createdAt: -1 })
        .limit(5),
      Expense.find({ employeeId: { $in: ids }, status: 'Pending' })
        .populate('employeeId', 'name employeeId')
        .sort({ createdAt: -1 })
        .limit(5),
      Task.find({ employeeId: { $in: ids } }).populate('employeeId', 'name').sort({ dueDate: 1 }),
      Leave.countDocuments({ employeeId: { $in: ids }, status: 'Pending' }),
      Expense.countDocuments({ employeeId: { $in: ids }, status: 'Pending' }),
    ]);
    const taskSummary = {
      total: tasks.length,
      pending: tasks.filter((task) => task.status === 'Pending').length,
      inProgress: tasks.filter((task) => task.status === 'In-progress').length,
      completed: tasks.filter((task) => task.status === 'Completed').length,
    };

    res.json({
      team,
      rows,
      stats: {
        total: rows.length,
        present: count('Present'),
        absent: count('Absent'),
        halfDay: count('Half Day'),
        late: count('Late Commers'),
        onLeave: count('On Leave'),
      },
      attendanceTrend: trend,
      taskSummary,
      recentTasks: tasks.slice(0, 5),
      pendingLeaves,
      pendingExpenses,
      approvals: { leaves: pendingLeaveCount, expenses: pendingExpenseCount },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/employee', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') return res.status(403).json({ message: 'Employee access required' });
    const [tasks, leaves, expenses, logs] = await Promise.all([
      Task.find({ employeeId: req.user.id }),
      Leave.find({ employeeId: req.user.id }),
      Expense.find({ employeeId: req.user.id }).sort({ createdAt: -1 }),
      Attendance.find({ employeeId: req.user.id }).sort({ date: -1 }).limit(14),
    ]);
    const today = logs.find((log) => toDateKey(log.date) === toDateKey(new Date())) || null;
    res.json({
      today,
      tasks: {
        total: tasks.length,
        pending: tasks.filter((task) => task.status === 'Pending').length,
        inProgress: tasks.filter((task) => task.status === 'In-progress').length,
        completed: tasks.filter((task) => task.status === 'Completed').length,
        urgent: tasks.filter((task) => task.priority === 'Urgent' && task.status !== 'Completed'),
      },
      leaveBalances: summarizeLeaves(leaves),
      recentExpenses: expenses.slice(0, 4),
      recentLogs: logs,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
