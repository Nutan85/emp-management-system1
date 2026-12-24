import CompanySettings from '../models/CompanySettings.js';

// Canonical module keys enforced across API routes and the client sidebar.
export const PERMISSION_MODULES = [
  'dashboard',
  'attendance',
  'employees',
  'reports',
  'leaves',
  'expenses',
  'advances',
  'payroll',
  'tasks',
  'dailyWork',
  'chat',
  'salaryTemplate',
  'settings',
];

const EMPLOYEE_DEFAULTS = {
  dashboard: true,
  attendance: true,
  employees: false,
  reports: false,
  leaves: true,
  expenses: true,
  advances: true,
  payroll: true,
  tasks: true,
  dailyWork: true,
  chat: true,
  salaryTemplate: false,
  settings: false,
};

export const DEFAULT_PERMISSIONS = {
  manager: Object.fromEntries(PERMISSION_MODULES.map((key) => [key, true])),
  employee: EMPLOYEE_DEFAULTS,
};

let cache = { at: 0, value: null };
const CACHE_MS = 30_000;

export async function getPermissions() {
  if (cache.value && Date.now() - cache.at < CACHE_MS) return cache.value;
  const settings = await CompanySettings.findOne().select('permissions').lean();
  const stored = settings?.permissions || {};
  const merged = {};
  for (const role of ['manager', 'employee']) {
    merged[role] = {};
    for (const key of PERMISSION_MODULES) {
      const saved = stored?.[role]?.[key];
      merged[role][key] = typeof saved === 'boolean' ? saved : DEFAULT_PERMISSIONS[role][key];
    }
  }
  cache = { at: Date.now(), value: merged };
  return merged;
}

export function invalidatePermissionsCache() {
  cache = { at: 0, value: null };
}

// Throws a 403-style error when the user lacks access to a module.
// Admins always pass; roles without an explicit grant fall back to defaults.
export async function assertModule(user, module) {
  if (!user || user.role === 'admin') return;
  if (!PERMISSION_MODULES.includes(module)) return;
  const permissions = await getPermissions();
  if (!permissions[user.role]?.[module]) {
    throw Object.assign(new Error('You do not have access to this module'), { status: 403 });
  }
}

export function requireModule(module) {
  return async (req, res, next) => {
    try {
      await assertModule(req.user, module);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function sanitizePermissionsMatrix(input) {
  const clean = {};
  for (const role of ['manager', 'employee']) {
    clean[role] = {};
    for (const key of PERMISSION_MODULES) {
      clean[role][key] = Boolean(input?.[role]?.[key]);
    }
  }
  return clean;
}
