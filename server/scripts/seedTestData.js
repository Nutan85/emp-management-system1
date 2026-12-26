// Seedable TEST data: 2 managers + 4 employees with sample records across all
// modules. Strictly opt-in — run only when SEED_TEST_DATA=true is set (or pass
// --force). Safe to re-run: every record is upserted by a stable key.
//
// Usage (from the server/ directory):
//   SEED_TEST_DATA=true npm run seed:test
//   SEED_TEST_DATA=true npm run seed:test -- --wipe   # delete prior test records first
//
// Test accounts (password: Test@123 for all):
//   manager.test1@kpindustries.com / 90001  (role: manager)
//   manager.test2@kpindustries.com / 90002  (role: manager)
//   emp.test1@kpindustries.com      / 91001  (reporting to manager 1)
//   emp.test2@kpindustries.com      / 91002  (reporting to manager 1)
//   helper.test@kpindustries.com    / 91003  (Helper, reporting to manager 2)
//   welder.test@kpindustries.com    / 91004  (Welder, reporting to manager 2)

import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Attendance from '../models/Attendance.js';
import DailyWork from '../models/DailyWork.js';
import Leave from '../models/Leave.js';
import Expense from '../models/Expense.js';
import AdvancePayment from '../models/AdvancePayment.js';
import Payroll from '../models/Payroll.js';
import Task from '../models/Task.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';

const ENABLED = process.env.SEED_TEST_DATA === 'true' || process.argv.includes('--force');
const WIPE = process.argv.includes('--wipe');
const TEST_EMAILS = [
  'manager.test1@kpindustries.com',
  'manager.test2@kpindustries.com',
  'emp.test1@kpindustries.com',
  'emp.test2@kpindustries.com',
  'helper.test@kpindustries.com',
  'welder.test@kpindustries.com',
];

const TEST_PASSWORD = 'Test@123';

async function upsertUser(data) {
  const existing = await User.findOne({
    $or: [{ email: data.email }, { employeeId: data.employeeId }],
  });
  const hashed = await bcrypt.hash(TEST_PASSWORD, 10);
  if (existing) {
    Object.assign(existing, data, {
      password: hashed,
      mustChangePassword: false,
      status: 'Active',
      isExEmployee: false,
    });
    await existing.save();
    return existing;
  }
  return User.create({ ...data, password: hashed, mustChangePassword: false });
}

async function seed() {
  if (!ENABLED) {
    console.log('Test-data seeding is disabled. Set SEED_TEST_DATA=true (or pass --force) to run.');
    return;
  }

  await connectDB();

  if (WIPE) {
    const users = await User.find({ email: { $in: TEST_EMAILS } }).select('_id');
    const ids = users.map((user) => user._id);
    const results = await Promise.all([
      User.deleteMany({ email: { $in: TEST_EMAILS } }),
      Attendance.deleteMany({ employeeId: { $in: ids } }),
      DailyWork.deleteMany({ employeeId: { $in: ids } }),
      Leave.deleteMany({ employeeId: { $in: ids } }),
      Expense.deleteMany({ employeeId: { $in: ids } }),
      AdvancePayment.deleteMany({ employeeId: { $in: ids } }),
      Payroll.deleteMany({ employeeId: { $in: ids } }),
      Task.deleteMany({ employeeId: { $in: ids } }),
    ]);
    console.log('Wiped prior test records:', results.map((r) => r.deletedCount));
  }

  const base = {
    branch: 'Katraj HQ',
    department: 'Field Service',
    address: 'Pune',
    phone: '9876500000',
  };

  const m1 = await upsertUser({
    ...base, employeeId: '90001', employeeCode: '90001', name: 'Test Manager One',
    email: 'manager.test1@kpindustries.com', role: 'manager', designation: 'Manager',
    salary: 45000,
  });
  const m2 = await upsertUser({
    ...base, employeeId: '90002', employeeCode: '90002', name: 'Test Manager Two',
    email: 'manager.test2@kpindustries.com', role: 'manager', designation: 'Service Manager',
    salary: 48000,
  });
  const e1 = await upsertUser({
    ...base, employeeId: '91001', employeeCode: '91001', name: 'Test Employee One',
    email: 'emp.test1@kpindustries.com', role: 'employee', designation: 'Service Engineer',
    managerId: m1._id, salary: 28000,
  });
  const e2 = await upsertUser({
    ...base, employeeId: '91002', employeeCode: '91002', name: 'Test Employee Two',
    email: 'emp.test2@kpindustries.com', role: 'employee', designation: 'Store Assistant',
    managerId: m1._id, salary: 24000,
  });
  const e3 = await upsertUser({
    ...base, employeeId: '91003', employeeCode: '91003', name: 'Test Helper',
    email: 'helper.test@kpindustries.com', role: 'employee', designation: 'Helper',
    managerId: m2._id, salary: 14000,
  });
  const e4 = await upsertUser({
    ...base, employeeId: '91004', employeeCode: '91004', name: 'Test Welder',
    email: 'welder.test@kpindustries.com', role: 'employee', designation: 'Welder',
    managerId: m2._id, salary: 16000,
  });

  // Include any pre-existing demo/test profiles (test*@… emails) so every
  // module has data for the people testers actually log in as.
  const DEMO_EMAIL = /(^|[._-])test\d*(@|[._-]|$)/i;
  const seededIds = [e1, e2, e3, e4].map((user) => user._id);
  const extraDemo = await User.find({
    email: { $regex: 'test', $options: 'i' },
    _id: { $nin: seededIds },
    role: { $in: ['employee', 'manager'] },
  }).limit(8).lean();
  const employees = [...[e1, e2, e3, e4], ...extraDemo];
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Attendance: last 10 weekdays, mixed statuses.
  const statuses = ['Present', 'Present', 'Present', 'Late Commers', 'Present', 'Half Day', 'Absent', 'Present', 'On Leave', 'Present'];
  for (const employee of employees) {
    for (let i = 0; i < 10; i += 1) {
      const day = new Date(now);
      day.setDate(day.getDate() - i);
      if (day.getDay() === 0) continue;
      const status = statuses[(i + employees.indexOf(employee)) % statuses.length];
      const date = new Date(day.getFullYear(), day.getMonth(), day.getDate());
      await Attendance.findOneAndUpdate(
        { employeeId: employee._id, date },
        {
          $set: {
            managerId: employee.managerId || null,
            status,
            punchInTime: status === 'Absent' || status === 'On Leave' ? '' : '09:45 AM',
            punchOutTime: status === 'Absent' || status === 'On Leave' ? '' : '06:45 PM',
            totalHours: status === 'Absent' || status === 'On Leave' ? '00h 00m' : '09h 00m',
            isLate: status === 'Late Commers',
            lateMinutes: status === 'Late Commers' ? 20 : 0,
          },
        },
        { upsert: true },
      );
    }
  }

  // Expenses.
  const expenseSeeds = [
    { category: 'Travel', amount: 850, description: 'Client site travel' },
    { category: 'Food', amount: 320, description: 'Team lunch' },
    { category: 'Supplies', amount: 1450, description: 'Welding rods' },
  ];
  for (const [index, employee] of employees.entries()) {
    for (const seed of expenseSeeds.slice(0, 2)) {
      const date = new Date(now);
      date.setDate(date.getDate() - index);
      await Expense.findOneAndUpdate(
        { employeeId: employee._id, description: seed.description, amount: seed.amount },
        { $set: { ...seed, expenseDate: date, status: index % 2 ? 'Approved' : 'Pending' } },
        { upsert: true },
      );
    }
  }

  // Leaves.
  await Leave.findOneAndUpdate(
    { employeeId: e1._id, reason: 'Family function' },
    { $set: { leaveType: 'Casual Leave', startDate: now, endDate: now, reason: 'Family function', status: 'Approved' } },
    { upsert: true },
  );
  await Leave.findOneAndUpdate(
    { employeeId: e3._id, reason: 'Fever' },
    { $set: { leaveType: 'Sick Leave', startDate: now, endDate: now, reason: 'Fever', status: 'Pending' } },
    { upsert: true },
  );

  // Advances.
  await AdvancePayment.findOneAndUpdate(
    { employeeId: e2._id, reason: 'Medical emergency' },
    { $set: { amount: 5000, installments: 5, requiredDate: now, status: 'Approved' } },
    { upsert: true },
  );

  // Payroll for the current month.
  for (const [index, employee] of employees.entries()) {
    await Payroll.findOneAndUpdate(
      { employeeId: employee._id, month: monthKey },
      {
        $set: {
          totalWorkingDays: 26, presentDays: 20 + index, absentDays: 2, halfDays: 1,
          basicPay: employee.salary, grossPay: employee.salary, netPay: employee.salary - 500,
          status: 'Pending',
        },
      },
      { upsert: true },
    );
  }

  // Tasks.
  const taskSeeds = [
    { title: 'Service visit — client site A', priority: 'Urgent', status: 'Pending', dueInDays: 1 },
    { title: 'Update stock register', priority: 'Normal', status: 'In-progress', dueInDays: 3 },
    { title: 'Monthly maintenance checklist', priority: 'Low', status: 'Completed', dueInDays: -2 },
  ];
  for (const [index, employee] of employees.entries()) {
    for (const seed of taskSeeds) {
      const dueDate = new Date(now);
      dueDate.setDate(dueDate.getDate() + seed.dueInDays);
      await Task.findOneAndUpdate(
        { employeeId: employee._id, title: seed.title },
        { $set: { ...seed, dueDate } },
        { upsert: true },
      );
    }
  }

  // Daily work for today.
  for (const [index, employee] of employees.entries()) {
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    await DailyWork.findOneAndUpdate(
      { employeeId: employee._id, date },
      { $set: { summary: `Completed assigned tasks and updated site logs (${index + 1}).`, status: 'submitted' } },
      { upsert: true },
    );
  }

  // Chat: a demo group thread so the Chat module isn't empty during testing.
  const memberIds = employees.map((user) => user._id);
  let room = await Conversation.findOne({ roomKey: 'demo-team-chat' });
  if (!room) {
    room = await Conversation.create({
      type: 'group',
      name: 'Demo Team',
      description: 'Seeded demo group for testing',
      roomKey: 'demo-team-chat',
      createdBy: memberIds[0] || null,
      members: memberIds,
    });
    const chatSeeds = [
      'Good morning team — please confirm today\'s site visits.',
      'Confirmed. I will be at the Katraj site by 10 AM.',
      'Materials for the welding job have arrived.',
      'Thanks everyone, have a productive day!',
    ];
    const senderIds = [...memberIds, ...memberIds.slice(0, 2)];
    const messages = chatSeeds.map((text, index) => ({
      roomId: room._id,
      senderId: senderIds[index % senderIds.length],
      type: 'text',
      text,
      createdAt: new Date(now.getTime() - (chatSeeds.length - index) * 3600000),
    }));
    await Message.insertMany(messages);
    room.lastMessageAt = messages[messages.length - 1].createdAt;
    await room.save();
  } else {
    // Keep membership in sync without touching existing messages.
    const merged = new Set([...(room.members || []).map(String), ...memberIds.map(String)]);
    room.members = [...merged].map((id) => new mongoose.Types.ObjectId(id));
    await room.save();
  }

  console.log(`Test data seeded: 2 managers, 4 employees (+${extraDemo.length} existing demo profiles), attendance/expenses/leaves/advances/payroll/tasks/daily-work/chat for ${monthKey}.`);
  console.log('Passwords for all test accounts: Test@123');
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
