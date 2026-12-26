// Mirrors isScopedSupervisor() in server/routes/attendance.js — the
// Workshop Incharge (Firoz Ahmad, code 10007) sees Helper/Labour/Labor/Welder
// team attendance in the employee portal.
export function isWorkshopLead(user) {
  return (
    String(user?.employeeId || '') === '10007' ||
    /firoz\s*ahmad/i.test(String(user?.name || ''))
  );
}
