import { Router } from 'express';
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
  'signatoryName',
  'signatoryDesignation',
  'jurisdiction',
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
    res.json({ settings });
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
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});

export default router;
