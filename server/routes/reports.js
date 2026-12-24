import { Router } from 'express';
import User from '../models/User.js';
import Attendance from '../models/Attendance.js';
import AdvancePayment from '../models/AdvancePayment.js';
import Leave from '../models/Leave.js';
import Expense from '../models/Expense.js';
import Master from '../models/Master.js';
import Branch from '../models/Branch.js';
import { requireAuth, requireManagerOrAdmin } from '../middleware/auth.js';
import { employeeScope } from '../utils/team.js';
import { startOfDay } from '../utils/time.js';
import { computePayroll, monthBounds, monthLabel, normalizeMonth } from '../utils/payroll.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth, requireManagerOrAdmin);
router.use(requireModule('reports'));

router.get('/filters', async (req, res, next) => {
  try {
    const [employees, managers, masters, branches] = await Promise.all([
      User.find(employeeScope(req.user, req.query.managerId))
        .sort({ name: 1 })
        .select('name employeeId')
        .lean(),
      req.user.role === 'admin'
        ? User.find({ role: 'manager' }).sort({ name: 1 }).select('name employeeId').lean()
        : [],
      Master.find({ isActive: true }).select('type name code').lean(),
      Branch.find({ isActive: { $ne: false } }).select('name').sort({ createdAt: 1 }).lean(),
    ]);
    const names = (type) => masters.filter((item) => item.type === type).map((item) => item.name);
    res.json({
      employees,
      managers,
      branches: branches.map((branch) => branch.name),
      departments: names('department'),
      devices: [...new Set(masters.filter((item) => item.type === 'biometric-device').map((item) => item.code || item.name).filter(Boolean))],
      templates: names('salary-template'),
    });
  } catch (error) {
    next(error);
  }
});

// Monthly employee attendance & salary report — aggregates real payroll
// snapshots (attendance, leaves, overtime, advances, deductions) per employee.
router.get('/monthly', async (req, res, next) => {
  try {
    const month = normalizeMonth(req.query.month);
    const filter = employeeScope(req.user, req.query.managerId);
    if (req.query.employeeId) filter._id = req.query.employeeId;
    if (req.query.branch) filter.branch = req.query.branch;
    if (req.query.department) filter.department = req.query.department;
    if (req.query.biometricDevice) filter.biometricDevice = req.query.biometricDevice;
    if (req.query.salaryTemplate) filter.salaryTemplate = req.query.salaryTemplate;

    const employees = await User.find(filter).sort({ employeeId: 1 }).lean();
    if (!employees.length) {
      return res.json({
        reportType: 'monthly-employee',
        month,
        monthLabel: monthLabel(month),
        totals: { employees: 0, presentDays: 0, absentDays: 0, halfDays: 0, overtimeHours: 0, monthlySalary: 0, actualSalary: 0 },
        rows: [],
      });
    }

    // Batch-fetch the month's attendance logs and approved advances once,
    // then hand each employee their slice — avoids 2N queries per report.
    const { start, end } = monthBounds(month);
    const ids = employees.map((employee) => employee._id);
    const [allLogs, allAdvances] = await Promise.all([
      Attendance.find({ employeeId: { $in: ids }, date: { $gte: start, $lt: end } }).lean(),
      AdvancePayment.find({ employeeId: { $in: ids }, status: 'Approved', requiredDate: { $lt: end } }).lean(),
    ]);
    const logsByEmployee = new Map();
    for (const log of allLogs) {
      const key = String(log.employeeId);
      if (!logsByEmployee.has(key)) logsByEmployee.set(key, []);
      logsByEmployee.get(key).push(log);
    }
    const advancesByEmployee = new Map();
    for (const advance of allAdvances) {
      const key = String(advance.employeeId);
      if (!advancesByEmployee.has(key)) advancesByEmployee.set(key, []);
      advancesByEmployee.get(key).push(advance);
    }

    const rows = await Promise.all(
      employees.map(async (employee) => {
        const key = String(employee._id);
        const snapshot = await computePayroll(employee, month, {
          logs: logsByEmployee.get(key) || [],
          advanceRows: advancesByEmployee.get(key) || [],
        });
        return {
          employeeId: employee.employeeCode || employee.employeeId,
          name: employee.name,
          designation: employee.designation,
          branch: employee.branch,
          department: employee.department,
          biometricDevice: employee.biometricDevice,
          salaryTemplate: employee.salaryTemplate,
          presentDays: snapshot.presentDays,
          absentDays: snapshot.absentDays,
          halfDays: snapshot.halfDays,
          paidLeaves: snapshot.paidLeaves,
          overtimeHours: snapshot.overtimeHours,
          overtimePay: snapshot.overtimePay,
          monthlySalary: Number(employee.salary) || 0,
          grossPay: snapshot.grossPay,
          attendanceDeduction: snapshot.attendanceDeduction,
          advanceDeduction: snapshot.advanceDeduction,
          otherDeduction: snapshot.otherDeduction,
          actualSalary: snapshot.netPay,
          status: employee.status,
        };
      })
    );

    const totals = rows.reduce(
      (acc, row) => ({
        employees: acc.employees + 1,
        presentDays: acc.presentDays + row.presentDays,
        absentDays: acc.absentDays + row.absentDays,
        halfDays: acc.halfDays + row.halfDays,
        overtimeHours: Math.round((acc.overtimeHours + row.overtimeHours) * 10) / 10,
        monthlySalary: acc.monthlySalary + row.monthlySalary,
        actualSalary: acc.actualSalary + row.actualSalary,
      }),
      { employees: 0, presentDays: 0, absentDays: 0, halfDays: 0, overtimeHours: 0, monthlySalary: 0, actualSalary: 0 }
    );

    res.json({
      reportType: 'monthly-employee',
      month,
      monthLabel: monthLabel(month),
      totals,
      rows,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const reportType = String(req.query.reportType || 'employeewise-deduction');
    const filter = employeeScope(req.user, req.query.managerId);
    if (req.query.employeeId) filter._id = req.query.employeeId;
    if (req.query.branch) filter.branch = req.query.branch;
    if (req.query.department) filter.department = req.query.department;
    if (req.query.biometricDevice) filter.biometricDevice = req.query.biometricDevice;
    if (req.query.salaryTemplate) filter.salaryTemplate = req.query.salaryTemplate;
    const employees = await User.find(filter).sort({ employeeId: 1 }).select('-password').lean();
    const ids = employees.map((employee) => employee._id);

    if (reportType === 'attendance-summary') {
      const since = startOfDay(new Date());
      since.setDate(since.getDate() - 30);
      const logs = await Attendance.find({ employeeId: { $in: ids }, date: { $gte: since } }).lean();
      const rows = employees.map((employee) => {
        const mine = logs.filter((log) => String(log.employeeId) === String(employee._id));
        return {
          employeeId: employee.employeeId,
          name: employee.name,
          branch: employee.branch,
          department: employee.department,
          present: mine.filter((log) => log.status === 'Present').length,
          absent: mine.filter((log) => log.status === 'Absent').length,
          halfDay: mine.filter((log) => log.status === 'Half Day').length,
          late: mine.filter((log) => log.status === 'Late Commers').length,
          onLeave: mine.filter((log) => log.status === 'On Leave').length,
        };
      });
      return res.json({ reportType, rows });
    }

    if (reportType === 'leave-summary') {
      const leaves = await Leave.find({ employeeId: { $in: ids } }).sort({ createdAt: -1 }).lean();
      const rows = leaves.map((leave) => {
        const employee = employees.find((item) => String(item._id) === String(leave.employeeId));
        return {
          employeeId: employee?.employeeId,
          name: employee?.name,
          department: employee?.department,
          leaveType: leave.leaveType,
          startDate: leave.startDate,
          endDate: leave.endDate,
          status: leave.status,
          reason: leave.reason,
        };
      });
      return res.json({ reportType, rows });
    }

    if (reportType === 'expense-summary') {
      const expenses = await Expense.find({ employeeId: { $in: ids } }).sort({ createdAt: -1 }).lean();
      const rows = expenses.map((expense) => {
        const employee = employees.find((item) => String(item._id) === String(expense.employeeId));
        return {
          employeeId: employee?.employeeId,
          name: employee?.name,
          category: expense.category,
          expenseDate: expense.expenseDate,
          specialApproval: expense.specialApproval,
          amount: expense.amount,
          status: expense.status,
          description: expense.description,
        };
      });
      return res.json({ reportType, rows });
    }

    const rows = employees.map((employee) => ({
      employeeId: employee.employeeId,
      name: employee.name,
      designation: employee.designation,
      branch: employee.branch,
      department: employee.department,
      biometricDevice: employee.biometricDevice,
      salaryTemplate: employee.salaryTemplate,
      payable: employee.salary,
      oldBalance: employee.oldBalance,
      deduction: employee.deduction,
      loan: employee.loan,
      netPayable: employee.balance,
      status: employee.status,
    }));
    res.json({ reportType: 'employeewise-deduction', rows });
  } catch (error) {
    next(error);
  }
});

export default router;
