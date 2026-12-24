import { Router } from 'express';
import AdvancePayment from '../models/AdvancePayment.js';
import User from '../models/User.js';
import { requireAuth, requireManagerOrAdmin } from '../middleware/auth.js';
import { parseDateInput } from '../utils/time.js';
import { assertTeamEmployee, recordFilter } from '../utils/team.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('advances'));

function summarize(advances) {
  const summary = {
    approvedTotal: 0,
    pendingTotal: 0,
    approvedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
    monthlyInstallment: 0,
  };
  for (const advance of advances) {
    if (advance.status === 'Approved') {
      summary.approvedCount += 1;
      summary.approvedTotal += Number(advance.amount) || 0;
      summary.monthlyInstallment += Number(advance.installmentAmount) || 0;
    } else if (advance.status === 'Pending') {
      summary.pendingCount += 1;
      summary.pendingTotal += Number(advance.amount) || 0;
    } else {
      summary.rejectedCount += 1;
    }
  }
  summary.approvedTotal = Math.round(summary.approvedTotal);
  summary.pendingTotal = Math.round(summary.pendingTotal);
  summary.monthlyInstallment = Math.round(summary.monthlyInstallment);
  summary.outstanding = summary.approvedTotal;
  return summary;
}

router.get('/', async (req, res, next) => {
  try {
    const filter = await recordFilter(req.user);
    if (req.query.employeeId && req.user.role !== 'employee') {
      await assertTeamEmployee(req.user, req.query.employeeId);
      filter.employeeId = req.query.employeeId;
    }
    const advances = await AdvancePayment.find(filter)
      .populate('employeeId', 'name employeeId designation department')
      .populate('reviewedBy', 'name role')
      .sort({ createdAt: -1 });
    const profile = req.user.role === 'employee' ? await User.findById(req.user.id).select('loan deduction salary') : null;
    res.json({
      advances,
      summary: summarize(advances),
      profile: profile
        ? { loan: profile.loan || 0, deduction: profile.deduction || 0, salary: profile.salary || 0 }
        : null,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Employees submit advance requests' });
    }
    const amount = Number(req.body.amount);
    const reason = String(req.body.reason || '').trim();
    const installments = Number(req.body.installments);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Enter a valid advance amount' });
    }
    if (!reason) return res.status(400).json({ message: 'Reason is required' });
    if (!Number.isInteger(installments) || installments < 1 || installments > 36) {
      return res.status(400).json({ message: 'Repayment installments must be between 1 and 36' });
    }
    if (!req.body.requiredDate) return res.status(400).json({ message: 'Required date is required' });
    const requiredDate = parseDateInput(req.body.requiredDate);

    const advance = await AdvancePayment.create({
      employeeId: req.user.id,
      amount,
      reason,
      installments,
      installmentAmount: Math.ceil(amount / installments),
      requiredDate,
      status: 'Pending',
    });
    res.status(201).json({ advance });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', requireManagerOrAdmin, async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    const remark = String(req.body.remark || '').trim();
    if (status === 'Rejected' && !remark) {
      return res.status(400).json({ message: 'Add a remark explaining the rejection' });
    }
    const advance = await AdvancePayment.findById(req.params.id);
    if (!advance) return res.status(404).json({ message: 'Advance request not found' });
    if (advance.status !== 'Pending') {
      return res.status(409).json({ message: 'This advance request is already finalized and cannot be changed' });
    }
    await assertTeamEmployee(req.user, advance.employeeId);
    const reviewer = await User.findById(req.user.id).select('name role');
    advance.status = status;
    advance.remark = remark;
    advance.remarkBy = reviewer?.name || 'Admin';
    if (status === 'Pending') {
      advance.reviewedBy = null;
      advance.reviewedByName = '';
      advance.reviewedByRole = '';
      advance.decidedAt = null;
    } else {
      advance.reviewedBy = req.user.id;
      advance.reviewedByName = reviewer?.name || 'Admin';
      advance.reviewedByRole = reviewer?.role === 'manager' ? 'Manager' : 'Admin';
      advance.decidedAt = new Date();
    }
    await advance.save();
    const populated = await advance.populate([
      { path: 'employeeId', select: 'name employeeId designation department' },
      { path: 'reviewedBy', select: 'name role' },
    ]);
    res.json({ advance: populated });
  } catch (error) {
    next(error);
  }
});

// Employee edits their own advance request while it is still pending.
router.patch('/:id', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Employees edit their own advance requests' });
    }
    const advance = await AdvancePayment.findById(req.params.id);
    if (!advance) return res.status(404).json({ message: 'Advance request not found' });
    if (String(advance.employeeId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'You can edit only your advance requests' });
    }
    if (advance.status !== 'Pending') {
      return res.status(409).json({ message: 'This request is already decided and can no longer be edited' });
    }
    const amount = Number(req.body.amount ?? advance.amount);
    const installments = Number(req.body.installments ?? advance.installments);
    const reason = String(req.body.reason ?? advance.reason).trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Enter a valid advance amount' });
    }
    if (!Number.isInteger(installments) || installments < 1 || installments > 36) {
      return res.status(400).json({ message: 'Repayment installments must be between 1 and 36' });
    }
    if (!reason) return res.status(400).json({ message: 'Reason is required' });
    const requiredDate = parseDateInput(req.body.requiredDate || advance.requiredDate);
    advance.amount = amount;
    advance.installments = installments;
    advance.installmentAmount = Math.ceil(amount / installments);
    advance.reason = reason;
    advance.requiredDate = requiredDate;
    await advance.save();
    res.json({ advance });
  } catch (error) {
    next(error);
  }
});

// Employee cancels (removes) their own pending advance request.
router.delete('/:id', async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') {
      return res.status(403).json({ message: 'Employees cancel their own advance requests' });
    }
    const advance = await AdvancePayment.findById(req.params.id);
    if (!advance) return res.status(404).json({ message: 'Advance request not found' });
    if (String(advance.employeeId) !== String(req.user.id)) {
      return res.status(403).json({ message: 'You can cancel only your advance requests' });
    }
    if (advance.status !== 'Pending') {
      return res.status(409).json({ message: 'Only pending requests can be cancelled' });
    }
    await advance.deleteOne();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
