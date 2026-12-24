import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

// Maps an app path (any role prefix) to the permission module that guards it.
export function moduleForPath(pathname = '') {
  const path = pathname.replace(/^\/(admin|manager|employee)/, '') || '/';
  if (path === '/' || path === '') return 'dashboard';
  if (path.startsWith('/attendance')) return 'attendance';
  if (path.startsWith('/employees') || path.startsWith('/team')) return 'employees';
  if (path.startsWith('/reports')) return 'reports';
  if (path.startsWith('/leaves') || path.startsWith('/leave')) return 'leaves';
  if (path.startsWith('/expenses') || path.startsWith('/expense')) return 'expenses';
  if (path.startsWith('/advances') || path.startsWith('/advance-payment')) return 'advances';
  if (path.startsWith('/payroll') || path.startsWith('/payment')) return 'payroll';
  if (path.startsWith('/tasks')) return 'tasks';
  if (path.startsWith('/daily-work')) return 'dailyWork';
  if (path.startsWith('/chat')) return 'chat';
  if (path.startsWith('/salary-template')) return 'salaryTemplate';
  if (path.startsWith('/settings') || path.startsWith('/manage')) return 'settings';
  return 'dashboard';
}

let cached = null;

// Fetches the admin-managed permission matrix once per session.
// Admins implicitly have every module; until the matrix loads we allow
// access so pages don't flash "denied" for permitted users.
export function usePermissions() {
  const { user } = useAuth();
  const [matrix, setMatrix] = useState(cached);

  useEffect(() => {
    if (!user || user.role === 'admin' || matrix) return undefined;
    let alive = true;
    api('/settings/permissions')
      .then((data) => {
        cached = data.permissions;
        if (alive) setMatrix(data.permissions);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user, matrix]);

  function can(module) {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (!matrix) return true;
    return Boolean(matrix[user.role]?.[module]);
  }

  return { can, ready: user?.role === 'admin' || Boolean(matrix) };
}

// Invalidate the session cache after the admin saves a new matrix.
export function resetPermissionsCache() {
  cached = null;
}
