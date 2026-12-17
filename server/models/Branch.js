import mongoose from 'mongoose';

const VELU_BRANCH = {
  name: 'Velu Branch (Pune–Satara Road)',
  address: 'Shop No. 1, nr. Pune – Satara Road, Velu, Maharashtra 412205',
  phone: '+91 91126 70700',
  email: 'info@kpindustry.in',
  overview:
    'Design, manufacturing and turnkey execution of water, waste water, waste management and air pollution control plants. Serving industries across Maharashtra since 2020.',
  solutions: [
    'Waste Water Treatment Plants',
    'Zero Liquid Discharge',
    'Biogas & Composting',
    'Air Pollution Control',
    'Engineering & Design',
    'Automation & Monitoring',
  ],
};

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    overview: { type: String, default: '', trim: true },
    solutions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const DEFAULT_BRANCHES = [VELU_BRANCH];

export default mongoose.model('Branch', branchSchema);
