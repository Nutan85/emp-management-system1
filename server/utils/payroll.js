import Attendance from '../models/Attendance.js';
import AdvancePayment from '../models/AdvancePayment.js';
import {
  latePenaltyDays,
  overtimeMinutesForLog,
  toDateKey,
} from './time.js';

export function normalizeMonth(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  if (!match) return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return text;
}

export function monthBounds(month) {
  const [year, monthIndex] = normalizeMonth(month).split('-').map(Number);
  return {
    start: new Date(year, monthIndex - 1, 1),
    end: new Date(year, monthIndex, 1),
  };
}

export function monthLabel(month) {
  const { start } = monthBounds(month);
  return start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function workingDaysInMonth(month) {
  const { start, end } = monthBounds(month);
  const cursor = new Date(start);
  let count = 0;
  while (cursor < end) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export async function computePayroll(employee, monthValue, prefetched = {}) {
  const month = normalizeMonth(monthValue);
  const { start, end } = monthBounds(month);
  const logs =
    prefetched.logs ||
    (await Attendance.find({ employeeId: employee._id, date: { $gte: start, $lt: end } }));

  const presentDays = logs.filter((log) => ['Present', 'Late Commers'].includes(log.status)).length;
  const absentDays = logs.filter((log) => log.status === 'Absent').length;
  const halfDays = logs.filter((log) => log.status === 'Half Day').length;
  const paidLeaves = logs.filter((log) => log.status === 'On Leave').length;
  const lateCount = logs.filter((log) => log.isLate || log.status === 'Late Commers').length;
  const latePenaltyAbsentDays = latePenaltyDays(lateCount);
  const overtimeMinutes = logs.reduce((sum, log) => sum + overtimeMinutesForLog(log, log.date), 0);
  const overtimeHours = Math.round((overtimeMinutes / 60) * 10) / 10;

  const totalWorkingDays = workingDaysInMonth(month);
  const totalDaysInMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const salary = Number(employee.salary) || 0;
  const basicPay = Math.round(salary * 0.5);
  const hra = Math.round(salary * 0.2);
  const allowances = Math.max(0, salary - basicPay - hra);
  const perDay = totalWorkingDays ? salary / totalWorkingDays : 0;
  const attendanceDeduction = Math.round(
    (absentDays + latePenaltyAbsentDays) * perDay + halfDays * perDay * 0.5,
  );

  const advanceRows =
    prefetched.advanceRows ||
    (await AdvancePayment.find({
      employeeId: employee._id,
      status: 'Approved',
      requiredDate: { $lt: end },
    }));
  const advanceDeduction = advanceRows.reduce((sum, row) => sum + (Number(row.installmentAmount) || 0), 0);
  const otherDeduction = Number(employee.deduction) || 0;

  const hourlyRate = totalWorkingDays ? salary / (totalWorkingDays * 9) : 0;
  const overtimePay = Math.round(overtimeHours * hourlyRate);
  const grossPay = basicPay + hra + allowances + overtimePay;
  const totalDeductions = attendanceDeduction + advanceDeduction + otherDeduction;
  const netPay = Math.max(0, grossPay - totalDeductions);

  return {
    month,
    monthLabel: monthLabel(month),
    totalDaysInMonth,
    totalWorkingDays,
    presentDays,
    absentDays,
    halfDays,
    paidLeaves,
    lateCount,
    latePenaltyAbsentDays,
    overtimeMinutes,
    overtimeHours,
    overtimePay,
    basicPay,
    hra,
    allowances,
    grossPay,
    attendanceDeduction,
    advanceDeduction,
    otherDeduction,
    totalDeductions,
    netPay,
    perDayRate: Math.round(perDay),
    perHourRate: Math.round(hourlyRate),
  };
}

// Full month salary slip: payroll snapshot plus a day-by-day attendance & payable breakdown.
export async function buildSalarySlip(employee, monthValue) {
  const month = normalizeMonth(monthValue);
  const { start, end } = monthBounds(month);
  const snapshot = await computePayroll(employee, month);
  const logs = await Attendance.find({ employeeId: employee._id, date: { $gte: start, $lt: end } });
  const byDay = new Map(logs.map((log) => [toDateKey(log.date), log]));
  const perDay = snapshot.perDayRate;
  const perHour = snapshot.perHourRate;
  const totalDays = snapshot.totalDaysInMonth;

  const days = [];
  for (let day = 1; day <= totalDays; day += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), day);
    const key = toDateKey(date);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const log = byDay.get(key) || null;
    const overtimeHours = log
      ? Math.round((overtimeMinutesForLog(log, date) / 60) * 10) / 10
      : 0;
    let payable = 0;
    if (log) {
      if (['Present', 'Late Commers'].includes(log.status)) payable = perDay;
      else if (log.status === 'Half Day') payable = perDay * 0.5;
      else if (log.status === 'On Leave') payable = perDay;
    }
    days.push({
      date: key,
      weekday: date.toLocaleDateString('en-IN', { weekday: 'short' }),
      status: log?.status || (weekend ? 'Week Off' : 'No record'),
      punchIn: log?.punchInTime || '—',
      punchOut: log?.punchOutTime || '—',
      workHours: log?.totalHours || '00h 00m',
      overtimeHours,
      overtimePay: Math.round(overtimeHours * perHour),
      payable: Math.round(payable),
    });
  }

  return { ...snapshot, days };
}
