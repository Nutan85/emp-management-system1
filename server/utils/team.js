import mongoose from 'mongoose';
import User from '../models/User.js';

// Admin sees every active employee (optionally narrowed to one manager); a
// manager only their own team. Deactivated/ex-employees stay archived.
export function employeeScope(user, managerId) {
  const active = { isExEmployee: { $ne: true } };
  if (user.role === 'manager') return { role: 'employee', managerId: user.id, ...active };
  const filter = { role: 'employee', ...active };
  if (managerId) filter.managerId = managerId;
  return filter;
}

// Works with raw ObjectIds, id strings, and populated documents.
export function refId(value) {
  if (!value) return '';
  return String(value._id || value);
}

export function managesEmployee(user, employee) {
  if (user.role === 'admin') return true;
  return user.role === 'manager' && refId(employee?.managerId) === String(user.id);
}

export function forbidden(message = 'This record is not in your team') {
  return Object.assign(new Error(message), { status: 403 });
}

// Employee ids a manager is responsible for; null means unrestricted (admin).
export async function teamEmployeeIds(user) {
  if (user.role !== 'manager') return null;
  const team = await User.find({ role: 'employee', managerId: user.id, isExEmployee: { $ne: true } }).select('_id');
  return team.map((member) => member._id);
}

// Filter for employee-owned records: everything for admin, own team for manager, self for employee.
// When managerField is given, records already routed to the manager are included even if the
// employee has since moved teams, so submissions never disappear from the manager who owns them.
export async function recordFilter(user, { managerField } = {}) {
  if (user.role === 'admin') return {};
  if (user.role === 'manager') {
    const teamIds = await teamEmployeeIds(user);
    if (!managerField) return { employeeId: { $in: teamIds } };
    return {
      $or: [
        { employeeId: { $in: teamIds } },
        { [managerField]: user.id },
      ],
    };
  }
  return { employeeId: user.id };
}

// Throws 403 when the caller may not act on records owned by this employee.
export async function assertTeamEmployee(user, employeeId) {
  if (user.role === 'admin') return;
  const id = refId(employeeId);
  if (user.role !== 'manager' || !mongoose.isValidObjectId(id)) throw forbidden();
  const employee = await User.findById(id).select('role managerId');
  if (!employee || employee.role !== 'employee' || refId(employee.managerId) !== String(user.id)) {
    throw forbidden();
  }
}

// Allows a manager to decide records routed to them at submission time as well as records
// belonging to their current team.
export async function assertTeamRecord(user, record, managerField = 'managerId') {
  if (user.role === 'admin') return;
  if (user.role !== 'manager') throw forbidden();
  if (refId(record?.[managerField]) === String(user.id)) return;
  await assertTeamEmployee(user, record?.employeeId);
}
