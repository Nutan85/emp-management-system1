// One-time go-live cleanup: removes (or archives) demo/non-admin employees
// while preserving admin accounts and CompanySettings (branches, departments,
// permissions, salary templates).
//
// Usage (from the server/ directory):
//   node scripts/resetToRealEmployees.js --dry-run
//   node scripts/resetToRealEmployees.js                 # archive non-admin users
//   node scripts/resetToRealEmployees.js --delete        # permanently delete users
//   node scripts/resetToRealEmployees.js --wipe-transactions
//   node scripts/resetToRealEmployees.js --wipe-chat     # delete all rooms/messages/state
//   node scripts/resetToRealEmployees.js --keep=admin@kpindustries.com,hr@company.com
//
// ALWAYS take a backup first, e.g.:
//   mongodump --uri="$MONGO_URI" --out=./backup-$(date +%F)

import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Attendance from '../models/Attendance.js';
import AttendanceRegularization from '../models/AttendanceRegularization.js';
import DailyWork from '../models/DailyWork.js';
import Leave from '../models/Leave.js';
import Expense from '../models/Expense.js';
import AdvancePayment from '../models/AdvancePayment.js';
import Payroll from '../models/Payroll.js';
import Task from '../models/Task.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import ChatMemberState from '../models/ChatMemberState.js';
import ScreenShareRequest from '../models/ScreenShareRequest.js';
import ScreenShareSignal from '../models/ScreenShareSignal.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const wipeTransactions = args.includes('--wipe-transactions');
const wipeChat = args.includes('--wipe-chat');
const hardDelete = args.includes('--delete');
const keepArg = args.find((arg) => arg.startsWith('--keep='));
const keepEmails = new Set(
  (keepArg ? keepArg.slice('--keep='.length) : '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

const CHAT_MODELS = [
  ['chat messages', Message],
  ['chat member states', ChatMemberState],
  ['chat rooms/conversations', Conversation],
  ['screen-share requests', ScreenShareRequest],
  ['screen-share signals', ScreenShareSignal],
];

const TRANSACTION_MODELS = [
  ['attendance', Attendance],
  ['attendance regularizations', AttendanceRegularization],
  ['daily work logs', DailyWork],
  ['leaves', Leave],
  ['expenses', Expense],
  ['advances', AdvancePayment],
  ['payroll records', Payroll],
  ['tasks', Task],
];

async function main() {
  console.log('');
  console.log('============================================================');
  console.log(' KP Industries EMS — reset to real employees');
  console.log('============================================================');
  console.log('');
  console.log('REMINDER: take a MongoDB backup before continuing!');
  console.log('  mongodump --uri="$MONGO_URI" --out=./backup-$(date +%F)');
  console.log('');

  if (dryRun) console.log('MODE: DRY RUN — no changes will be written.\n');
  if (wipeTransactions) console.log('FLAG: --wipe-transactions will DELETE attendance, daily work, leave, expense, advance, payroll and task records for removed users.\n');
  if (wipeChat) console.log('FLAG: --wipe-chat will DELETE all chat rooms, messages, member states and screen-share data.\n');
  if (hardDelete) console.log('FLAG: --delete will permanently DELETE user accounts (default is archive to Ex-Employees).\n');

  await connectDB();

  const admins = await User.find({ role: 'admin' }).select('name email employeeId').lean();
  const filter = { role: { $ne: 'admin' } };
  if (keepEmails.size) filter.email = { $nin: [...keepEmails] };
  const targets = await User.find(filter).select('name email employeeId role status isExEmployee').sort({ employeeId: 1 }).lean();
  const skipped = keepEmails.size
    ? await User.find({ role: { $ne: 'admin' }, email: { $in: [...keepEmails] } }).select('name email').lean()
    : [];

  console.log(`Admin accounts kept (${admins.length}):`);
  for (const admin of admins) console.log(`  - ${admin.name} <${admin.email}> (${admin.employeeId})`);
  if (skipped.length) {
    console.log(`\nSkipped via --keep (${skipped.length}):`);
    for (const user of skipped) console.log(`  - ${user.name} <${user.email}>`);
  }
  console.log(`\nNon-admin accounts ${dryRun ? 'to archive/remove' : hardDelete ? 'to DELETE' : 'to archive'} (${targets.length}):`);
  for (const user of targets) {
    console.log(`  - ${user.employeeId}  ${user.name} <${user.email}>  [${user.role}/${user.status}${user.isExEmployee ? '/ex' : ''}]`);
  }

  if (!targets.length) {
    console.log('\nNothing to do — no non-admin accounts found.');
    await mongoose.disconnect();
    return;
  }

  const ids = targets.map((user) => user._id);

  if (dryRun) {
    console.log('\nDry run complete. Re-run without --dry-run to apply.');
    await mongoose.disconnect();
    return;
  }

  if (wipeTransactions) {
    for (const [label, model] of TRANSACTION_MODELS) {
      const result = await model.deleteMany({ employeeId: { $in: ids } });
      console.log(`Wiped ${result.deletedCount} ${label} record(s).`);
    }
  }

  if (wipeChat) {
    // Order matters: messages reference rooms.
    for (const [label, model] of CHAT_MODELS) {
      const result = await model.deleteMany({});
      console.log(`Wiped ${result.deletedCount} ${label} record(s).`);
    }
  }

  if (hardDelete) {
    await User.updateMany({ managerId: { $in: ids } }, { $set: { managerId: null } });
    const result = await User.deleteMany({ _id: { $in: ids } });
    console.log(`\nDeleted ${result.deletedCount} user account(s).`);
  } else {
    const result = await User.updateMany(
      { _id: { $in: ids } },
      { $set: { status: 'Inactive', isExEmployee: true, deactivatedAt: new Date() } },
    );
    console.log(`\nArchived ${result.modifiedCount} user account(s) to Ex-Employees (login disabled, history preserved).`);
  }

  const remaining = await User.countDocuments({ role: { $ne: 'admin' }, isExEmployee: { $ne: true } });
  console.log(`Active non-admin accounts remaining: ${remaining}`);
  console.log('\nDone. CompanySettings (branches, departments, permissions, salary templates) were not modified.');
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error('Reset failed:', error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
