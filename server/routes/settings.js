import { Router } from 'express';
import Branch, { DEFAULT_BRANCHES } from '../models/Branch.js';
import CompanySettings from '../models/CompanySettings.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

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
const SERIALIZED_KEYS = new Set([...EDITABLE_FIELDS, ...SYSTEM_KEYS]);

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
  const existing = await Branch.find({}, { name: 1 });
  const names = new Set(existing.map((branch) => branch.name));
  const missing = DEFAULT_BRANCHES.filter((branch) => !names.has(branch.name));
  if (missing.length) {
    await Branch.insertMany(missing.map((branch) => ({ ...branch })));
  }
}

router.get('/branches', async (_req, res, next) => {
  try {
    await ensureDefaultBranches();
    const branches = await Branch.find().sort({ createdAt: 1 });
    res.json({ branches });
  } catch (error) {
    next(error);
  }
});

router.post('/branches', requireAdmin, async (req, res, next) => {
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

export default router;
