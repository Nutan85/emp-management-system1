import { Router } from 'express';
import Branch, { DEFAULT_BRANCHES } from '../models/Branch.js';
import CompanySettings from '../models/CompanySettings.js';
import Master from '../models/Master.js';
import { requireAuth, requireAdmin, requireManagerOrAdmin } from '../middleware/auth.js';
import { getPermissions, invalidatePermissionsCache, sanitizePermissionsMatrix } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);

const EDITABLE_FIELDS = [
  'companyName',
  'brandName',
  'addressLine',
  'city',
  'state',
  'pinCode',
  'country',
  'phone',
  'email',
  'website',
  'workingHours',
  'gstin',
  'pan',
  'tan',
  'cin',
  'pfCode',
  'esicCode',
  'ptRegistration',
  'bankName',
  'accountHolderName',
  'accountNumber',
  'ifscCode',
  'upiId',
  'currency',
  'financialYear',
];

const SYSTEM_KEYS = ['_id', 'updatedBy', 'createdAt', 'updatedAt', '__v'];
const SERIALIZED_KEYS = new Set([...EDITABLE_FIELDS, 'permissions', ...SYSTEM_KEYS]);

function serializeSettings(settings) {
  const obj = typeof settings.toObject === 'function' ? settings.toObject() : { ...settings };
  const clean = {};
  for (const key of Object.keys(obj)) {
    if (SERIALIZED_KEYS.has(key)) clean[key] = obj[key];
  }
  return clean;
}

async function getOrCreateSettings() {
  let settings = await CompanySettings.findOne();
  if (!settings) {
    settings = await CompanySettings.create({});
  }
  return settings;
}

// Any authenticated user can read company details (used on documents/slips).
router.get('/company', async (_req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    res.json({ settings: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
});

router.put('/company', requireAdmin, async (req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    for (const field of EDITABLE_FIELDS) {
      if (req.body[field] !== undefined) {
        settings[field] = String(req.body[field] ?? '').trim();
      }
    }
    settings.updatedBy = req.user.id;
    await settings.save();
    res.json({ settings: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
});

// ---- Branches ----

function parseSolutions(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return undefined;
}

async function ensureDefaultBranches() {
  const branches = await Branch.find().sort({ createdAt: 1 }).lean();
  const names = new Set(branches.map((branch) => branch.name));
  const missing = DEFAULT_BRANCHES.filter((branch) => !names.has(branch.name));
  if (missing.length) {
    await Branch.insertMany(missing.map((branch) => ({ ...branch })));
    return Branch.find().sort({ createdAt: 1 }).lean();
  }
  return branches;
}

router.get('/branches', async (_req, res, next) => {
  try {
    const branches = await ensureDefaultBranches();
    res.json({ branches });
  } catch (error) {
    next(error);
  }
});

router.post('/branches', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Branch name is required' });
    const branch = await Branch.create({
      name,
      address: String(req.body.address || '').trim(),
      phone: String(req.body.phone || '').trim(),
      email: String(req.body.email || '').trim(),
      overview: String(req.body.overview || '').trim(),
      solutions: parseSolutions(req.body.solutions) ?? [],
      isActive: req.body.isActive !== false,
    });
    res.status(201).json({ branch });
  } catch (error) {
    next(error);
  }
});

router.put('/branches/:id', requireAdmin, async (req, res, next) => {
  try {
    const branch = await Branch.findById(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (!name) return res.status(400).json({ message: 'Branch name is required' });
      branch.name = name;
    }
    if (req.body.address !== undefined) branch.address = String(req.body.address).trim();
    if (req.body.phone !== undefined) branch.phone = String(req.body.phone).trim();
    if (req.body.email !== undefined) branch.email = String(req.body.email).trim();
    if (req.body.overview !== undefined) branch.overview = String(req.body.overview).trim();
    if (req.body.solutions !== undefined) branch.solutions = parseSolutions(req.body.solutions) ?? [];
    if (req.body.isActive !== undefined) branch.isActive = Boolean(req.body.isActive);
    await branch.save();
    res.json({ branch });
  } catch (error) {
    next(error);
  }
});

router.delete('/branches/:id', requireAdmin, async (req, res, next) => {
  try {
    const branch = await Branch.findByIdAndDelete(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

// ---- Permissions matrix (module access for manager & employee roles) ----

router.get('/permissions', async (_req, res, next) => {
  try {
    res.json({ permissions: await getPermissions() });
  } catch (error) {
    next(error);
  }
});

router.put('/permissions', requireAdmin, async (req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    settings.permissions = sanitizePermissionsMatrix(req.body);
    settings.updatedBy = req.user.id;
    await settings.save();
    invalidatePermissionsCache();
    res.json({ permissions: await getPermissions() });
  } catch (error) {
    next(error);
  }
});

// ---- Departments (stored as Master records of type "department") ----

const DEFAULT_DEPARTMENTS = [
  'Engineering',
  'Field Service',
  'Human Resources',
  'Accounts',
  'Administration',
];

async function ensureDefaultDepartments() {
  const existing = await Master.find({ type: 'department' }, { name: 1 }).lean();
  const names = new Set(existing.map((item) => item.name));
  const missing = DEFAULT_DEPARTMENTS.filter((name) => !names.has(name));
  if (missing.length) {
    await Master.insertMany(
      missing.map((name) => ({ type: 'department', name, isActive: true })),
    );
  }
}

router.get('/departments', async (_req, res, next) => {
  try {
    await ensureDefaultDepartments();
    const departments = await Master.find({ type: 'department' }).sort({ name: 1 }).lean();
    res.json({ departments });
  } catch (error) {
    next(error);
  }
});

router.post('/departments', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Department name is required' });
    const department = await Master.create({
      type: 'department',
      name,
      code: String(req.body.code || '').trim(),
      description: String(req.body.description || '').trim(),
      isActive: req.body.isActive !== false,
    });
    res.status(201).json({ department });
  } catch (error) {
    next(error);
  }
});

router.put('/departments/:id', requireAdmin, async (req, res, next) => {
  try {
    const department = await Master.findOne({ _id: req.params.id, type: 'department' });
    if (!department) return res.status(404).json({ message: 'Department not found' });
    if (req.body.name !== undefined) {
      const name = String(req.body.name || '').trim();
      if (!name) return res.status(400).json({ message: 'Department name is required' });
      department.name = name;
    }
    if (req.body.code !== undefined) department.code = String(req.body.code).trim();
    if (req.body.description !== undefined) department.description = String(req.body.description).trim();
    if (req.body.isActive !== undefined) department.isActive = Boolean(req.body.isActive);
    await department.save();
    res.json({ department });
  } catch (error) {
    next(error);
  }
});

router.delete('/departments/:id', requireAdmin, async (req, res, next) => {
  try {
    const department = await Master.findOneAndDelete({ _id: req.params.id, type: 'department' });
    if (!department) return res.status(404).json({ message: 'Department not found' });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

// ---- Quick-add dropdown options (designation / salary-template / biometric-device) ----
// Persisted as Master records so every dropdown stays in sync. Admin & manager only.
const DROPDOWN_OPTION_TYPES = {
  designation: 'designation',
  role: 'role',
  'salary-template': 'salary-template',
  'biometric-device': 'biometric-device',
};

function dropdownOptionType(kind) {
  return DROPDOWN_OPTION_TYPES[String(kind || '')];
}

router.get('/dropdown-options', async (req, res, next) => {
  try {
    const type = dropdownOptionType(req.query.kind);
    if (!type) return res.status(400).json({ message: 'Unknown option kind' });
    const records = await Master.find({ type, isActive: { $ne: false } }).sort({ name: 1 }).select('name code').lean();
    res.json({ options: records.map((record) => record.name) });
  } catch (error) {
    next(error);
  }
});

router.post('/dropdown-options', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const type = dropdownOptionType(req.body.kind);
    if (!type) return res.status(400).json({ message: 'Unknown option kind' });
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Name is required' });
    const existing = await Master.findOne({ type, name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
    if (existing) return res.json({ option: existing.name, existing: true });
    const record = await Master.create({
      type,
      name,
      code: type === 'biometric-device' ? name : '',
      isActive: true,
    });
    res.status(201).json({ option: record.name });
  } catch (error) {
    next(error);
  }
});

export default router;
