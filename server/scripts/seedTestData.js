// Seedable TEST data for flagged demo accounts ONLY (isDemo: true).
// Strictly opt-in — run only when SEED_TEST_DATA=true is set (or pass
// --force). Real employees and KP Admin are never touched. Every seeded row
// carries seedTag: 'demo-all-modules' and upserts are idempotent.
//
// Usage (from the server/ directory):
//   SEED_TEST_DATA=true npm run seed:test
//   SEED_TEST_DATA=true npm run seed:test -- --wipe   # delete prior seeded rows first
//
// Demo logins (passwords):
//   manager.a@kpindustries.com / Manager@123   (Manager A)
//   manager.b@kpindustries.com / Manager@123   (Manager B)
//   employee@kpindustries.com      / Employee@123
//   rohan@kpindustries.com         / Employee@123

import 'dotenv/config';
import mongoose from 'mongoose';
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
import { ensureDemoPortalAccounts } from '../seed/seed.js';

const ENABLED = process.env.SEED_TEST_DATA === 'true' || process.argv.includes('--force');
const WIPE = process.argv.includes('--wipe');
const SEED_TAG = 'demo-all-modules';

const PUNE = { lat: 18.5018, lng: 73.8636 };

function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthStart(offsetMonths = 0) {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - offsetMonths);
  return date;
}

async function seed() {
  if (!ENABLED) {
    console.log('Test-data seeding is disabled. Set SEED_TEST_DATA=true (or pass --force) to run.');
    return;
  }

  await connectDB();
  await ensureDemoPortalAccounts();

  const demoUsers = await User.find({ isDemo: true }).lean();
  const employees = demoUsers.filter((user) => user.role === 'employee');
  const managers = demoUsers.filter((user) => user.role === 'manager');
  if (!demoUsers.length) {
    console.log('No isDemo accounts found — nothing to seed.');
    return;
  }
  console.log(`Seeding for ${demoUsers.length} demo account(s): ${employees.length} employee(s), ${managers.length} manager(s).`);

  const employeeIds = employees.map((user) => user._id);

  if (WIPE) {
    const results = await Promise.all([
      Attendance.deleteMany({ seedTag: SEED_TAG }),
      DailyWork.deleteMany({ seedTag: SEED_TAG }),
      Leave.deleteMany({ seedTag: SEED_TAG }),
      Expense.deleteMany({ seedTag: SEED_TAG }),
      AdvancePayment.deleteMany({ seedTag: SEED_TAG }),
      Payroll.deleteMany({ seedTag: SEED_TAG }),
      Task.deleteMany({ seedTag: SEED_TAG }),
    ]);
    const demoRooms = await Conversation.find({ roomKey: { $regex: '^demo-' } }).select('_id').lean();
    const roomIds = demoRooms.map((room) => room._id);
    await Message.deleteMany({ roomId: { $in: roomIds } });
    await Conversation.deleteMany({ _id: { $in: roomIds } });
    console.log('Wiped prior seeded rows:', results.map((r) => r.deletedCount), '+ demo chat rooms');
  }

  const now = new Date();

  // ---- Attendance: last 12 weekdays with IST-style times + Pune coordinates ----
  const statusCycle = ['Present', 'Present', 'Present', 'Late Commers', 'Present', 'Half Day', 'On Leave', 'Present', 'Absent', 'Present', 'Present', 'Late Commers'];
  for (const [empIndex, employee] of employees.entries()) {
    for (let i = 0; i < 12; i += 1) {
      const day = new Date(now);
      day.setDate(day.getDate() - i);
      if (day.getDay() === 0) continue;
      const status = statusCycle[(i + empIndex) % statusCycle.length];
      const date = new Date(day.getFullYear(), day.getMonth(), day.getDate());
      const late = status === 'Late Commers';
      const worked = !['Absent', 'On Leave'].includes(status);
      const punchIn = worked ? `${String(9 + ((i + empIndex) % 3)).padStart(2, '0')}:${String(10 + ((i * 7 + empIndex) % 50)).padStart(2, '0')} ${late ? 'AM' : 'AM'}` : '';
      const punchOut = worked ? `06:${String(30 + ((i + empIndex) % 30)).padStart(2, '0')} PM` : '';
      const hours = worked ? (status === 'Half Day' ? '04h 30m' : '09h 00m') : '00h 00m';
      const jitter = ((empIndex * 13 + i * 7) % 100) / 1000;
      await Attendance.findOneAndUpdate(
        { employeeId: employee._id, date },
        {
          $set: {
            managerId: employee.managerId || managers[0]?._id || null,
            status,
            punchInTime: punchIn,
            punchOutTime: punchOut,
            punchInAt: worked ? new Date(date.getTime() + 9.5 * 3600000 + jitter * 3600000) : null,
            punchOutAt: worked ? new Date(date.getTime() + 18.5 * 3600000) : null,
            punchInLat: worked ? PUNE.lat + jitter : undefined,
            punchInLng: worked ? PUNE.lng + jitter : undefined,
            punchInAccuracy: worked ? 12 + (i % 5) * 4 : undefined,
            punchOutLat: worked ? PUNE.lat + jitter : undefined,
            punchOutLng: worked ? PUNE.lng + jitter : undefined,
            punchOutAccuracy: worked ? 15 + (i % 4) * 5 : undefined,
            punchInLocation: worked ? `${PUNE.lat.toFixed(5)}, ${PUNE.lng.toFixed(5)}` : '',
            punchOutLocation: worked ? `${PUNE.lat.toFixed(5)}, ${PUNE.lng.toFixed(5)}` : '',
            totalHours: hours,
            isLate: late,
            lateMinutes: late ? 25 + (i % 3) * 10 : 0,
            overtimeMinutes: status === 'Present' && i % 4 === 0 ? 75 : 0,
            overtimeReason: status === 'Present' && i % 4 === 0 ? 'Client site handover after shift' : '',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Leaves: Pending / Approved / Rejected per employee ----
  const leaveSeeds = [
    { leaveType: 'Casual Leave', reason: 'Family function at native place', status: 'Pending', offset: -2 },
    { leaveType: 'Sick Leave', reason: 'Viral fever, doctor advised rest', status: 'Approved', offset: -9 },
    { leaveType: 'Earned Leave', reason: 'Personal work — bank work', status: 'Rejected', offset: -16 },
  ];
  for (const employee of employees) {
    for (const seed of leaveSeeds) {
      const start = new Date(now);
      start.setDate(start.getDate() + seed.offset);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      await Leave.findOneAndUpdate(
        { employeeId: employee._id, reason: seed.reason },
        {
          $set: {
            managerId: employee.managerId || managers[0]?._id || null,
            leaveType: seed.leaveType,
            startDate: start,
            endDate: end,
            reason: seed.reason,
            status: seed.status,
            remark: seed.status === 'Rejected' ? 'Project deadline this week — please reschedule' : '',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Expenses: Pending / Approved / Rejected per employee ----
  const expenseSeeds = [
    { category: 'Travel', amount: 1250, description: 'Client site travel — Hinjawadi', status: 'Pending', offset: -1 },
    { category: 'Food', amount: 640, description: 'Team lunch during site inspection', status: 'Approved', offset: -6 },
    { category: 'Supplies', amount: 2899, description: 'Welding rods and consumables', status: 'Rejected', offset: -12 },
  ];
  for (const employee of employees) {
    for (const seed of expenseSeeds) {
      const expenseDate = new Date(now);
      expenseDate.setDate(expenseDate.getDate() + seed.offset);
      await Expense.findOneAndUpdate(
        { employeeId: employee._id, description: seed.description },
        {
          $set: {
            managerId: employee.managerId || managers[0]?._id || null,
            category: seed.category,
            amount: seed.amount,
            description: seed.description,
            expenseDate,
            status: seed.status,
            remark: seed.status === 'Rejected' ? 'Receipt image unclear — please re-upload' : '',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Advances: one Pending + one Approved (3 installments) per employee ----
  const advanceSeeds = [
    { amount: 8000, reason: 'Medical emergency — hospital admission', installments: 4, status: 'Pending', offset: -3 },
    { amount: 5000, reason: 'Family function travel advance', installments: 3, status: 'Approved', offset: -20 },
  ];
  for (const employee of employees) {
    for (const seed of advanceSeeds) {
      const requiredDate = new Date(now);
      requiredDate.setDate(requiredDate.getDate() + seed.offset);
      await AdvancePayment.findOneAndUpdate(
        { employeeId: employee._id, reason: seed.reason },
        {
          $set: {
            amount: seed.amount,
            reason: seed.reason,
            installments: seed.installments,
            installmentAmount: Math.round(seed.amount / seed.installments),
            requiredDate,
            status: seed.status,
            remark: seed.status === 'Approved' ? 'Approved — deduct from next 3 payrolls' : '',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Payroll: current + previous month per employee ----
  for (const [empIndex, employee] of employees.entries()) {
    const salary = Number(employee.salary) || 20000 + empIndex * 2000;
    for (const offset of [0, 1]) {
      const start = monthStart(offset);
      await Payroll.findOneAndUpdate(
        { employeeId: employee._id, month: monthKey(start) },
        {
          $set: {
            totalWorkingDays: 26,
            presentDays: 21 - offset,
            absentDays: 2,
            halfDays: 1,
            paidLeaves: 1,
            lateCount: 2,
            latePenaltyAbsentDays: 0.5,
            overtimeHours: 3.5,
            basicPay: salary,
            hra: Math.round(salary * 0.2),
            allowances: 1500,
            overtimePay: 700,
            attendanceDeduction: 800,
            advanceDeduction: 1667,
            otherDeduction: 0,
            grossPay: salary + Math.round(salary * 0.2) + 1500 + 700,
            totalDeductions: 800 + 1667,
            netPay: salary + Math.round(salary * 0.2) + 1500 + 700 - 2467,
            status: offset === 0 ? 'Pending' : 'Paid',
            notes: '',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Tasks: Pending / In-progress / Completed (+ one Urgent) per employee ----
  const taskSeeds = [
    { title: 'Service visit — client site A', priority: 'Urgent', status: 'Pending', dueInDays: 1 },
    { title: 'Update stock register', priority: 'Normal', status: 'In-progress', dueInDays: 3 },
    { title: 'Monthly maintenance checklist', priority: 'Low', status: 'Completed', dueInDays: -2 },
    { title: 'Prepare weekly site report', priority: 'Normal', status: 'Pending', dueInDays: 5 },
  ];
  for (const employee of employees) {
    for (const seed of taskSeeds) {
      const dueDate = new Date(now);
      dueDate.setDate(dueDate.getDate() + seed.dueInDays);
      const manager = employee.managerId ? await User.findById(employee.managerId).select('name').lean() : null;
      await Task.findOneAndUpdate(
        { employeeId: employee._id, title: seed.title },
        {
          $set: {
            title: seed.title,
            detail: 'Demo task seeded for portal testing',
            priority: seed.priority,
            status: seed.status,
            dueDate,
            assignedByName: manager?.name || managers[0]?.name || 'Manager A (Demo)',
            assignedByRole: 'manager',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Daily work: last 5 weekdays per employee ----
  const workSummaries = [
    'Completed client site inspection and updated service logs.',
    'Worked on welding repairs; parts ordered for next visit.',
    'Attended team briefing and planned tomorrow\'s route.',
    'Submitted stock count and reported low consumables.',
    'Resolved pending complaints and closed 3 tickets.',
  ];
  for (const [empIndex, employee] of employees.entries()) {
    for (let i = 0; i < 5; i += 1) {
      const day = new Date(now);
      day.setDate(day.getDate() - i);
      if (day.getDay() === 0) continue;
      const date = dayKey(day);
      await DailyWork.findOneAndUpdate(
        { employeeId: employee._id, date },
        {
          $set: {
            managerId: employee.managerId || managers[0]?._id || null,
            date,
            summary: workSummaries[(i + empIndex) % workSummaries.length],
            tasksWorkedOn: 'Assigned site tasks',
            hoursSpent: 8,
            nextPlan: 'Continue pending site visits',
            status: 'submitted',
            seedTag: SEED_TAG,
          },
        },
        { upsert: true },
      );
    }
  }

  // ---- Chat: direct thread between Manager A and the first demo employee ----
  const chatManager = managers[0] || null;
  const chatEmployee = employees[0] || null;
  if (chatManager && chatEmployee) {
    const pair = [String(chatManager._id), String(chatEmployee._id)].sort();
    const roomKey = `demo-direct:${pair.join(':')}`;
    let room = await Conversation.findOne({ roomKey });
    if (!room) {
      room = await Conversation.create({
        type: 'direct',
        name: '',
        roomKey,
        createdBy: chatManager._id,
        members: pair,
        lastMessageAt: now,
      });
      const chatSeeds = [
        { sender: chatManager, text: 'Hi! Please confirm today\'s site visit schedule.' },
        { sender: chatEmployee, text: 'Sure — I will be at the Katraj site by 10 AM.' },
        { sender: chatManager, text: 'Great. Carry the updated checklist and the welding rods.' },
        { sender: chatEmployee, text: 'Got it. I will update you after the inspection.' },
        { sender: chatManager, text: 'Thanks! Ping me if you need anything.' },
      ];
      const messages = chatSeeds.map((seed, index) => ({
        roomId: room._id,
        senderId: seed.sender._id,
        type: 'text',
        text: seed.text,
        seedTag: SEED_TAG,
        createdAt: new Date(now.getTime() - (chatSeeds.length - index) * 1800000),
      }));
      await Message.insertMany(messages);
      room.lastMessageAt = messages[messages.length - 1].createdAt;
      await room.save();
    } else {
      const count = await Message.countDocuments({ roomId: room._id });
      if (!count) {
        await Message.create({
          roomId: room._id,
          senderId: chatManager._id,
          type: 'text',
          text: 'Demo chat seeded for portal testing.',
          seedTag: SEED_TAG,
        });
      }
    }
  }

  console.log(`Seeded demo data (${SEED_TAG}) for ${employees.length} demo employee(s) across attendance, leaves, expenses, advances, payroll, tasks, daily work and chat.`);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
