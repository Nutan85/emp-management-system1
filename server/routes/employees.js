import { Router } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { promises as fs } from 'fs';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User, { netBalance } from '../models/User.js';
import Task from '../models/Task.js';
import Leave from '../models/Leave.js';
import AdvancePayment from '../models/AdvancePayment.js';
import Expense from '../models/Expense.js';
import Attendance from '../models/Attendance.js';
import Payroll from '../models/Payroll.js';
import Master from '../models/Master.js';
import { requireAuth, requireAdmin, requireManagerOrAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { managesEmployee } from '../utils/team.js';
import { summarizeLeaves } from '../utils/leaveBalance.js';
import { computePayroll, normalizeMonth } from '../utils/payroll.js';
import { deleteMedia, saveUpload } from '../utils/mediaStore.js';
import { startOfDay, toDateKey } from '../utils/time.js';
import { assertModule, requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);

const UPLOAD_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');

async function removeUploadedPhoto(url) {
  const mediaMatch = String(url || '').match(/^\/api\/media\/([a-fA-F0-9]{24})$/);
  if (mediaMatch) return deleteMedia(mediaMatch[1]);
  if (!String(url || '').startsWith('/uploads/')) return;
  const filename = path.basename(url);
  await fs.unlink(path.join(UPLOAD_DIR, filename)).catch(() => {});
}

const STAFF_ROLES = ['employee', 'manager', 'admin'];
// Helper/Welder are stored as employees with a matching designation so they
// use the employee portal, permissions and self-service flows unchanged.
const FIELD_WORKER_DESIGNATION = /helper|welder/i;
const SHEET_FIELDS = [
  'age',
  'dateOfBirth',
  'aadharNumber',
  'wifeName',
  'wifeDateOfBirth',
  'month',
  'year',
  'totalDaysInMonth',
  'allowedLeave',
  'leaveTaken',
  'workedDays',
  'perDayRate',
  'ctc',
];
const digitsOnly = (value) => String(value || '').replace(/\D/g, '');
const EMPLOYEE_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/;

// Fields an employee (or manager) may maintain on their own profile.
const SELF_FIELDS = [
  'phone',
  'altPhone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'bankName',
  'accountHolderName',
  'accountNumber',
  'ifscCode',
  'upiId',
  'panNumber',
  'aadhaarNumber',
];

function parseJoiningDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeEmployeeCode(value) {
  const code = String(value || '').trim();
  if (!EMPLOYEE_CODE_PATTERN.test(code)) {
    throw Object.assign(
      new Error('Employee code must be 2–40 characters using letters, numbers, dots, dashes or underscores'),
      { status: 400 },
    );
  }
  return code;
}

async function assertEmployeeCodeAvailable(code, excludeId) {
  const filter = { $or: [{ employeeId: code }, { employeeCode: code }] };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await User.findOne(filter).select('_id');
  if (existing) {
    throw Object.assign(new Error(`Employee code "${code}" is already in use`), { status: 409 });
  }
}

function duplicateUserMessage(error) {
  const field = Object.keys(error?.keyPattern || error?.keyValue || {})[0];
  if (field === 'employeeCode' || field === 'employeeId') {
    return 'This employee code is already in use';
  }
  if (field === 'email') return 'This email is already linked to another account';
  return 'Email or employee code already exists';
}

// Departments are managed in Settings (Master type "department"); employee
// records must reference an active department from that list.
async function assertActiveDepartment(name) {
  const department = await Master.findOne({
    type: 'department',
    name: String(name || '').trim(),
    isActive: { $ne: false },
  }).select('_id');
  if (!department) {
    throw Object.assign(
      new Error('Select a valid department from Settings'),
      { status: 400 },
    );
  }
}

async function resolveManagerId(value) {
  const id = String(value || '').trim();
  if (!id) return null;
  const manager = mongoose.isValidObjectId(id)
    ? await User.findOne({ _id: id, role: 'manager' }).select('_id')
    : null;
  if (!manager) {
    throw Object.assign(new Error('Selected reporting manager does not exist'), { status: 400 });
  }
  return manager._id;
}

const NUMERIC_LABELS = {
  salary: 'Payable salary',
  oldBalance: 'Old balance',
  loan: 'Loan',
  deduction: 'Deduction',
};

function money(body, current = {}) {
  const read = (field) => {
    if (body[field] === undefined || body[field] === null || body[field] === '') {
      return Number(current[field]) || 0;
    }
    const value = Number(body[field]);
    if (!Number.isFinite(value)) {
      throw Object.assign(new Error(`${NUMERIC_LABELS[field] || field} must be a valid number`), { status: 400 });
    }
    return value;
  };
  const salary = read('salary');
  const oldBalance = read('oldBalance');
  const loan = read('loan');
  const deduction = read('deduction');
  return { salary, oldBalance, loan, deduction, balance: netBalance({ salary, oldBalance, loan, deduction }) };
}

async function nextEmployeeId() {
  const rows = await User.find({}, 'employeeId');
  const max = rows.reduce((highest, row) => Math.max(highest, Number(row.employeeId) || 0), 10000);
  return String(max + 1);
}

function isActiveAdmin(user) {
  return user.role === 'admin' && user.status === 'Active' && !user.isExEmployee;
}

// Go-live safety: the system must always retain at least one active admin
// who can sign in and manage accounts.
async function countOtherActiveAdmins(employeeId) {
  return User.countDocuments({
    _id: { $ne: employeeId },
    role: 'admin',
    status: 'Active',
    isExEmployee: { $ne: true },
  });
}

router.get('/', requireManagerOrAdmin, requireModule('employees'), async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const role = String(req.query.role || '').trim();
    const filter =
      req.user.role === 'manager'
        ? { role: 'employee', managerId: req.user.id, isExEmployee: { $ne: true } }
        : { role: { $in: STAFF_ROLES } };
    if (req.user.role !== 'manager' && STAFF_ROLES.includes(role)) filter.role = role;
    if (req.query.scope === 'ex') {
      filter.isExEmployee = true;
    } else {
      filter.isExEmployee = { $ne: true };
    }
    if (search) {
      filter.$or = [
        { name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { employeeId: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { employeeCode: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
        { designation: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      ];
    }
    const employees = await User.find(filter).sort({ employeeId: 1 }).select('-password').lean();
    // Flag seeded/test profiles so the directory can badge them as demo data.
    const DEMO_EMAIL = /(^|[._-])test\d*(@|[._-]|$)/i;
    res.json({
      employees: employees.map((employee) => ({
        ...employee,
        isDemo: employee.isDemo || DEMO_EMAIL.test(String(employee.email || '')),
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    // Directory onboarding: phone is the only universally required field.
    // Helper/Welder quick-add needs just name + phone; sheet fields optional.
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').toLowerCase().trim();
    const password = String(req.body.password || '');
    const roleValue = String(req.body.role || '').trim();
    const isSystemRole = STAFF_ROLES.includes(roleValue);
    // Helper/Welder and any admin-added custom role are pseudo-roles: the
    // account is stored as 'employee' and the label falls back to designation.
    const pseudoRole = Boolean(roleValue) && !isSystemRole;
    const designation =
      String(req.body.designation || '').trim() ||
      (pseudoRole
        ? (roleValue.toLowerCase() === 'helper'
            ? 'Helper'
            : roleValue.toLowerCase() === 'welder'
              ? 'Welder'
              : roleValue)
        : '');
    const fieldWorker =
      ['helper', 'welder'].includes(roleValue.toLowerCase()) || FIELD_WORKER_DESIGNATION.test(designation);
    const role = isSystemRole ? roleValue : 'employee';
    const phone = digitsOnly(req.body.phone);
    if (!phone) return res.status(400).json({ message: 'Phone number is required' });
    if (fieldWorker && !name) return res.status(400).json({ message: 'Name is required' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address' });
    }
    const requestedCode = String(req.body.employeeCode ?? req.body.employeeId ?? '').trim();
    const employeeCode = normalizeEmployeeCode(requestedCode || (await nextEmployeeId()));
    await assertEmployeeCodeAvailable(employeeCode);
    if (String(req.body.department || '').trim()) await assertActiveDepartment(req.body.department);
    const employee = await User.create({
      employeeId: employeeCode,
      employeeCode,
      name,
      email: email || undefined,
      password: password ? await bcrypt.hash(password, 10) : undefined,
      mustChangePassword: Boolean(password),
      role,
      managerId: role === 'employee' ? await resolveManagerId(req.body.managerId) : null,
      designation: designation || 'SERVICE ENGINEER',
      phone,
      altPhone: digitsOnly(req.body.altPhone),
      address: String(req.body.address || '').trim(),
      emergencyContactName: String(req.body.emergencyContactName || '').trim(),
      emergencyContactPhone: String(req.body.emergencyContactPhone || '').trim(),
      bankName: String(req.body.bankName || '').trim(),
      accountHolderName: String(req.body.accountHolderName || '').trim(),
      accountNumber: String(req.body.accountNumber || '').trim(),
      ifscCode: String(req.body.ifscCode || '').trim(),
      upiId: String(req.body.upiId || '').trim(),
      panNumber: String(req.body.panNumber || '').trim(),
      aadhaarNumber: String(req.body.aadhaarNumber || '').trim(),
      joiningDate: parseJoiningDate(req.body.joiningDate) ?? undefined,
      branch: String(req.body.branch || '').trim(),
      location: String(req.body.location || '').trim(),
      department: String(req.body.department || 'Engineering').trim(),
      salaryTemplate: String(req.body.salaryTemplate || 'Standard Monthly').trim(),
      biometricDevice: String(req.body.biometricDevice || 'BIO-MUM-01').trim(),
      status: ['Active', 'Pending', 'Inactive'].includes(req.body.status) ? req.body.status : 'Active',
      ...Object.fromEntries(SHEET_FIELDS.map((field) => [field, String(req.body[field] ?? '').trim()])),
      ...money(req.body),
    });
    res.status(201).json({ employee });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: duplicateUserMessage(error) });
    next(error);
  }
});

router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const employee = await User.findOne({ _id: req.params.id, role: { $in: STAFF_ROLES } });
    if (!employee) return res.status(404).json({ message: 'User not found' });
    const wasActiveAdmin = isActiveAdmin(employee);
    const editable = [
      'name',
      'designation',
      'phone',
      'altPhone',
      'address',
      'emergencyContactName',
      'emergencyContactPhone',
      'bankName',
      'accountHolderName',
      'accountNumber',
      'ifscCode',
      'upiId',
      'panNumber',
      'aadhaarNumber',
      'branch',
      'location',
      'department',
      'salaryTemplate',
      'biometricDevice',
      ...SHEET_FIELDS,
    ];
    if (req.body.department !== undefined) {
      const department = String(req.body.department || '').trim();
      if (department) await assertActiveDepartment(department);
    }
    for (const field of editable) {
      if (req.body[field] !== undefined) employee[field] = String(req.body[field]).trim();
    }
    if (req.body.phone !== undefined) employee.phone = digitsOnly(req.body.phone);
    if (req.body.altPhone !== undefined) employee.altPhone = digitsOnly(req.body.altPhone);
    const joiningDate = parseJoiningDate(req.body.joiningDate);
    if (joiningDate !== undefined) employee.joiningDate = joiningDate;
    const requestedCode = String(req.body.employeeCode ?? req.body.employeeId ?? '').trim();
    if (
      requestedCode &&
      requestedCode !== employee.employeeCode &&
      requestedCode !== employee.employeeId
    ) {
      const employeeCode = normalizeEmployeeCode(requestedCode);
      await assertEmployeeCodeAvailable(employeeCode, employee._id);
      employee.employeeId = employeeCode;
      employee.employeeCode = employeeCode;
    }
    if (req.body.email !== undefined) {
      const email = String(req.body.email).toLowerCase().trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Enter a valid email address' });
      }
      if (email) {
        const clash = await User.findOne({ email, _id: { $ne: employee._id } }).select('_id');
        if (clash) return res.status(409).json({ message: 'This email is already linked to another account' });
      }
      employee.email = email || undefined;
    }
    if (['Active', 'Pending', 'Inactive'].includes(req.body.status)) employee.status = req.body.status;
    if (STAFF_ROLES.includes(req.body.role)) employee.role = req.body.role;
    if (req.body.managerId !== undefined || req.body.role !== undefined) {
      employee.managerId =
        employee.role === 'employee' ? await resolveManagerId(req.body.managerId) : null;
    }
    if (wasActiveAdmin && !isActiveAdmin(employee)) {
      if ((await countOtherActiveAdmins(employee._id)) === 0) {
        return res.status(400).json({ message: 'Cannot remove the last active admin account' });
      }
    }
    Object.assign(employee, money(req.body, employee));
    if (req.body.password) {
      employee.password = await bcrypt.hash(String(req.body.password), 10);
      employee.mustChangePassword = true;
    }
    await employee.save();
    res.json({ employee });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: duplicateUserMessage(error) });
    next(error);
  }
});

// Deactivate moves an employee to the Ex-Employees archive: status becomes
// Inactive (login blocked), isExEmployee flags them out of active lists while
// all historical attendance/payroll/report data stays intact.
router.post('/:id/deactivate', requireAdmin, async (req, res, next) => {
  try {
    const employee = await User.findOne({ _id: req.params.id, role: { $in: STAFF_ROLES } });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    if (isActiveAdmin(employee) && (await countOtherActiveAdmins(employee._id)) === 0) {
      return res.status(400).json({ message: 'Cannot deactivate the last active admin account' });
    }
    employee.status = 'Inactive';
    employee.isExEmployee = true;
    employee.deactivatedAt = new Date();
    await employee.save();
    res.json({ employee });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/reactivate', requireAdmin, async (req, res, next) => {
  try {
    const employee = await User.findOne({ _id: req.params.id, role: { $in: STAFF_ROLES } });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    employee.status = 'Active';
    employee.isExEmployee = false;
    employee.deactivatedAt = null;
    await employee.save();
    res.json({ employee });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const employee = await User.findOne({ _id: req.params.id, role: { $in: STAFF_ROLES } });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    if (isActiveAdmin(employee) && (await countOtherActiveAdmins(employee._id)) === 0) {
      return res.status(400).json({ message: 'Cannot delete the last active admin account' });
    }
    await User.updateMany({ managerId: employee._id }, { $set: { managerId: null } });
    await employee.deleteOne();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

// Self-service profile update: personal, contact and bank details.
router.patch('/me', async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (req.body.email !== undefined) {
      const email = String(req.body.email).toLowerCase().trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Enter a valid email address' });
      }
      const clash = await User.findOne({ email, _id: { $ne: user._id } }).select('_id');
      if (clash) return res.status(409).json({ message: 'This email is already linked to another account' });
      user.email = email;
    }
    for (const field of SELF_FIELDS) {
      if (req.body[field] !== undefined) user[field] = String(req.body[field]).trim();
    }
    await user.save();
    res.json({ user });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Email already exists' });
    next(error);
  }
});

// Self-service profile photo. The uploaded path is stored on the user document.
router.post('/me/photo', upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Attach a profile photo' });
    if (!req.file.mimetype.startsWith('image/')) {
      return res.status(400).json({ message: 'Profile photo must be an image' });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    const previous = user.profilePhoto;
    user.profilePhoto = `/api/media/${await saveUpload(req.file, req.user.id)}`;
    await user.save();
    await removeUploadedPhoto(previous);
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

router.delete('/me/photo', async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    const previous = user.profilePhoto;
    user.profilePhoto = '';
    await user.save();
    await removeUploadedPhoto(previous);
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

// Back-office employee detail page (admin: anyone, manager: their team, employee: self).
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid employee id' });
    }
    const employee = await User.findOne({ _id: req.params.id, role: { $in: STAFF_ROLES } })
      .select('-password')
      .lean();
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    const isSelf = String(employee._id) === String(req.user.id);
    if (!isSelf) await assertModule(req.user, 'employees');
    if (req.user.role === 'employee' && !isSelf) {
      return res.status(403).json({ message: 'You can view only your own profile' });
    }
    if (req.user.role === 'manager' && !isSelf && !managesEmployee(req.user, employee)) {
      return res.status(403).json({ message: 'This employee is not in your team' });
    }

    const month = normalizeMonth();
    const today = startOfDay();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [manager, tasks, leaves, advances, expenses, todayLog, recentAttendance, monthDoc] = await Promise.all([
      employee.managerId
        ? User.findById(employee.managerId).select('name employeeId employeeCode email designation role')
        : null,
      Task.find({ employeeId: employee._id }),
      Leave.find({ employeeId: employee._id }),
      AdvancePayment.find({ employeeId: employee._id }),
      Expense.find({ employeeId: employee._id }),
      Attendance.findOne({ employeeId: employee._id, date: { $gte: today, $lt: tomorrow } }),
      Attendance.find({ employeeId: employee._id }).sort({ date: -1 }).limit(10),
      Payroll.findOne({ employeeId: employee._id, month }),
    ]);
    const payroll = await computePayroll(employee, month);
    const approvedAdvances = advances.filter((advance) => advance.status === 'Approved');

    res.json({
      employee,
      manager: manager || null,
      summary: {
        tasks: {
          total: tasks.length,
          pending: tasks.filter((task) => task.status === 'Pending').length,
          inProgress: tasks.filter((task) => task.status === 'In-progress').length,
          completed: tasks.filter((task) => task.status === 'Completed').length,
        },
        leaves: summarizeLeaves(leaves),
        advances: {
          approvedCount: approvedAdvances.length,
          approvedTotal: Math.round(approvedAdvances.reduce((sum, advance) => sum + (Number(advance.amount) || 0), 0)),
          pendingCount: advances.filter((advance) => advance.status === 'Pending').length,
          monthlyInstallment: Math.round(
            approvedAdvances.reduce((sum, advance) => sum + (Number(advance.installmentAmount) || 0), 0),
          ),
        },
        expenses: {
          count: expenses.length,
          pending: expenses.filter((expense) => expense.status === 'Pending').length,
          approvedTotal: Math.round(
            expenses
              .filter((expense) => expense.status === 'Approved')
              .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
          ),
        },
        today: todayLog
          ? { status: todayLog.status, punchInTime: todayLog.punchInTime, punchOutTime: todayLog.punchOutTime }
          : null,
        recentAttendance,
        payroll: {
          month,
          monthLabel: payroll.monthLabel,
          netPay: payroll.netPay,
          grossPay: payroll.grossPay,
          totalDeductions: payroll.totalDeductions,
          status: monthDoc?.status || 'Pending',
          dateKey: toDateKey(today),
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
