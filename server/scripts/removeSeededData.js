// Removes synthetic module records created by scripts/seedTestData.js.
// User profiles are NEVER touched — only attendance/expenses/leaves/
// advances/payroll/tasks/daily-work/chat rows matching the seed signatures.
//
// Usage (from the server/ directory):
//   node scripts/removeSeededData.js --dry-run
//   node scripts/removeSeededData.js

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
import ChatMemberState from '../models/ChatMemberState.js';

const DRY_RUN = process.argv.includes('--dry-run');

async function main() {
  await connectDB();

  // Demo/seeded accounts: test-pattern emails + the seed script's 9xxxx ids.
  const demoUsers = await User.find({
    $or: [
      { email: { $regex: 'test', $options: 'i' } },
      { employeeId: { $regex: '^9' } },
    ],
  }).select('_id email employeeId name').lean();
  const ids = demoUsers.map((user) => user._id);
  console.log(`Demo-pattern accounts in scope: ${demoUsers.length}`);
  demoUsers.forEach((user) => console.log(`  - ${user.employeeId} ${user.name} <${user.email || '-'}>`));

  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Attendance seeded by the script: fixed punch times, no webcam snapshot,
  // no punch-in timestamp, or empty-time absent/leave rows created today.
  const attendanceFilter = {
    employeeId: { $in: ids },
    snapshotUrl: '',
    punchInAt: null,
    $or: [
      { punchInTime: '09:45 AM', punchOutTime: '06:45 PM' },
      { punchInTime: '', createdAt: { $gte: todayStart } },
    ],
  };

  const expenseFilter = {
    employeeId: { $in: ids },
    description: { $in: ['Client site travel', 'Team lunch'] },
    amount: { $in: [850, 320] },
  };
  const leaveFilter = {
    employeeId: { $in: ids },
    reason: { $in: ['Family function', 'Fever'] },
  };
  const advanceFilter = {
    employeeId: { $in: ids },
    reason: 'Medical emergency',
    amount: 5000,
    installments: 5,
  };
  const taskFilter = {
    employeeId: { $in: ids },
    title: {
      $in: ['Service visit — client site A', 'Update stock register', 'Monthly maintenance checklist'],
    },
  };
  const dailyWorkFilter = {
    employeeId: { $in: ids },
    summary: { $regex: '^Completed assigned tasks and updated site logs' },
  };

  const payrollCandidates = await Payroll.find({
    employeeId: { $in: ids },
    month: monthKey,
    status: 'Pending',
    notes: '',
    receiptUrl: '',
  }).lean();
  const payrollFilter = {
    _id: {
      $in: payrollCandidates
        .filter((row) => row.basicPay === row.grossPay && Math.abs(row.netPay - (row.grossPay - 500)) < 1)
        .map((row) => row._id),
    },
  };

  const room = await Conversation.findOne({ roomKey: 'demo-team-chat' }).select('_id').lean();

  const plan = [
    ['attendance', Attendance, attendanceFilter],
    ['expenses', Expense, expenseFilter],
    ['leaves', Leave, leaveFilter],
    ['advances', AdvancePayment, advanceFilter],
    ['payroll', Payroll, payrollFilter],
    ['tasks', Task, taskFilter],
    ['dailyWorks', DailyWork, dailyWorkFilter],
  ];

  for (const [label, model, filter] of plan) {
    const count = await model.countDocuments(filter);
    console.log(`${label}: ${count} seeded record(s) ${DRY_RUN ? 'to remove' : 'removing'}`);
    if (!DRY_RUN && count) await model.deleteMany(filter);
  }

  if (room) {
    const msgCount = await Message.countDocuments({ roomId: room._id });
    const stateCount = await ChatMemberState.countDocuments({ roomId: room._id });
    console.log(`chat: room "demo-team-chat" — ${msgCount} message(s), ${stateCount} member state(s) ${DRY_RUN ? 'to remove' : 'removing'}`);
    if (!DRY_RUN) {
      await Message.deleteMany({ roomId: room._id });
      await ChatMemberState.deleteMany({ roomId: room._id });
      await Conversation.deleteOne({ _id: room._id });
    }
  } else {
    console.log('chat: no demo room found');
  }

  console.log(DRY_RUN ? 'Dry run complete — nothing deleted.' : 'Seeded module data removed. User profiles untouched.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
