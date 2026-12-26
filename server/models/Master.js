import mongoose from 'mongoose';

export const MASTER_TYPES = [
  'branch',
  'department',
  'biometric-device',
  'rules',
  'timings',
  'public-holiday',
  'exception-day',
  'salary-template',
  'leave-template',
  'designation',
  'role',
  'job-work-item',
  'project',
  'super-groups',
  'settings',
];

const masterSchema = new mongoose.Schema(
  {
    type: { type: String, enum: MASTER_TYPES, required: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    effectiveDate: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Master', masterSchema);
