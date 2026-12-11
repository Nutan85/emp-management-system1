import { Router } from 'express';
import Master, { MASTER_TYPES } from '../models/Master.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function parseEffectiveDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Read-only active rules for employees and managers.
router.get('/rules/active', async (_req, res, next) => {
  try {
    const records = await Master.find({ type: 'rules', isActive: true }).sort({
      effectiveDate: -1,
      name: 1,
    });
    res.json({ records });
  } catch (error) {
    next(error);
  }
});

router.use(requireAdmin);

router.get('/:type', async (req, res, next) => {
  try {
    if (!MASTER_TYPES.includes(req.params.type)) return res.status(404).json({ message: 'Unknown master' });
    const records = await Master.find({ type: req.params.type }).sort({ name: 1 });
    res.json({ records });
  } catch (error) {
    next(error);
  }
});

router.post('/:type', async (req, res, next) => {
  try {
    if (!MASTER_TYPES.includes(req.params.type)) return res.status(404).json({ message: 'Unknown master' });
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Name is required' });
    const record = await Master.create({
      type: req.params.type,
      name,
      code: String(req.body.code || '').trim(),
      category: String(req.body.category || '').trim(),
      description: String(req.body.description || '').trim(),
      effectiveDate: parseEffectiveDate(req.body.effectiveDate) ?? null,
      isActive: req.body.isActive !== false,
    });
    res.status(201).json({ record });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const record = await Master.findById(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });
    if (req.body.name !== undefined) record.name = String(req.body.name).trim();
    if (req.body.code !== undefined) record.code = String(req.body.code).trim();
    if (req.body.category !== undefined) record.category = String(req.body.category).trim();
    if (req.body.description !== undefined) record.description = String(req.body.description).trim();
    const effectiveDate = parseEffectiveDate(req.body.effectiveDate);
    if (effectiveDate !== undefined) record.effectiveDate = effectiveDate;
    if (req.body.isActive !== undefined) record.isActive = Boolean(req.body.isActive);
    if (!record.name) return res.status(400).json({ message: 'Name is required' });
    await record.save();
    res.json({ record });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const record = await Master.findByIdAndDelete(req.params.id);
    if (!record) return res.status(404).json({ message: 'Record not found' });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
