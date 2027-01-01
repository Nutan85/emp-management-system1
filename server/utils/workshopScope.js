import User from '../models/User.js';

// Firoz Ahmad (Workshop Incharge, employee code 10007) only oversees field
// staff — his attendance view is limited to Helper / Labour / Welder records.
export const SCOPED_ATTENDANCE_DESIGNATIONS = ['Helper', 'Labour', 'Labor', 'Welder'];
export const SCOPED_ATTENDANCE_REGEX = SCOPED_ATTENDANCE_DESIGNATIONS.map(
  (designation) => new RegExp(`^${designation}$`, 'i'),
);

export function isScopedDesignations(designation) {
  return SCOPED_ATTENDANCE_REGEX.some((regex) => regex.test(String(designation || '')));
}

// req.user is only the JWT payload ({ id, role }) — fall back to the user
// document so the check works regardless of token contents.
export async function isScopedSupervisor(user) {
  if (
    String(user?.employeeId || '') === '10007' ||
    /fir[ozj]+\s*ahmad/i.test(String(user?.name || ''))
  ) {
    return true;
  }
  if (!user?.id) return false;
  const doc = await User.findById(user.id).select('employeeId name').lean();
  return (
    String(doc?.employeeId || '') === '10007' ||
    /fir[ozj]+\s*ahmad/i.test(String(doc?.name || ''))
  );
}
