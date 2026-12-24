import { Router } from 'express';
import Expense from '../models/Expense.js';
import Master from '../models/Master.js';
import User from '../models/User.js';
import { requireAuth, requireManagerOrAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { EXPENSE_OPEN_DAYS, SPECIAL_APPROVAL_CODE, expenseAgeDays } from '../utils/expensePolicy.js';
import { DEFAULT_PROJECTS } from '../utils/projects.js';
import { assertTeamEmployee, assertTeamRecord, recordFilter } from '../utils/team.js';
import { saveUpload } from '../utils/mediaStore.js';
import { requireModule } from '../utils/permissions.js';

const router = Router();
router.use(requireAuth);
router.use(requireModule('expenses'));

const CATEGORIES = ['Travel', 'Food', 'Supplies', 'Loan', 'Other'];

router.get('/projects', async (req, res, next) => {
  try {
    const masters = await Master.find({ type: 'project', isActive: true }).sort({ name: 1 });
    const projects = masters.map((master) => ({
      name: master.name,
      code: master.code,
      details: master.description,
    }));
    res.json({ projects: projects.length ? projects : DEFAULT_PROJECTS });
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const filter = await recordFilter(req.user, { managerField: 'managerId' });
    if (req.query.employeeId && req.user.role !== 'employee') {
      await assertTeamEmployee(req.user, req.query.employeeId);
      filter.employeeId = req.query.employeeId;
    }
    const expenses = await Expense.find(filter)
      .populate('employeeId', 'name employeeId designation department managerId')
      .populate('managerId', 'name employeeId role')
      .sort({ createdAt: -1 });
    res.json({ expenses });
  } catch (error) {
    next(error);
  }
});

router.post('/', upload.single('receipt'), async (req, res, next) => {
  try {
    if (req.user.role !== 'employee') return res.status(403).json({ message: 'Employees submit expense claims' });
    const category = req.body.category;
    const amount = Number(req.body.amount);
    const description = String(req.body.description || '').trim();
    const projectName = String(req.body.projectName || '').trim().slice(0, 120);
    const projectCode = String(req.body.projectCode || '').trim().slice(0, 40);
    const projectDetails = String(req.body.projectDetails || '').trim().slice(0, 400);
    if (!CATEGORIES.includes(category)) return res.status(400).json({ message: 'Choose a valid category' });
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: 'Enter a valid amount' });
    if (!description) return res.status(400).json({ message: 'Description is required' });
    if (!projectName) return res.status(400).json({ message: 'Choose or enter a project' });
    if (!req.file) return res.status(400).json({ message: 'Attach a receipt image or PDF' });
    if (!req.body.expenseDate) return res.status(400).json({ message: 'Bill date is required' });
    const age = expenseAgeDays(req.body.expenseDate);
    if (age < 0) return res.status(400).json({ message: 'Bill date cannot be in the future' });
    const needsApproval = age > EXPENSE_OPEN_DAYS;
    const approvalCode = String(req.body.approvalCode || '').trim();
    if (needsApproval && approvalCode !== SPECIAL_APPROVAL_CODE) {
      return res.status(400).json({
        message: 'Bills older than 2 days need an admin special approval code before they can be submitted.',
        needsApproval: true,
      });
    }
    const employee = await User.findById(req.user.id).select('managerId');
    const expense = await Expense.create({
      employeeId: req.user.id,
      managerId: employee?.managerId || null,
      projectName,
      projectCode,
      projectDetails,
      category,
      amount,
      description,
      expenseDate: req.body.expenseDate,
      specialApproval: needsApproval,
      receiptFileUrl: `/api/media/${await saveUpload(req.file, req.user.id)}`,
      status: 'Pending',
    });
    res.status(201).json({ expense });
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
    const expense = await Expense.findById(req.params.id).populate(
      'employeeId',
      'name employeeId designation department'
    );
    if (!expense) return res.status(404).json({ message: 'Expense claim not found' });
    if (expense.status !== 'Pending') {
      return res.status(409).json({ message: 'This expense claim is already finalized and cannot be changed' });
    }
    await assertTeamRecord(req.user, expense);
    const admin = await User.findById(req.user.id);
    expense.status = status;
    expense.remark = remark;
    expense.remarkBy = remark ? admin?.name || 'Admin' : '';
    expense.decidedAt = new Date();
    await expense.save();
    res.json({ expense });
  } catch (error) {
    next(error);
  }
});

export default router;
