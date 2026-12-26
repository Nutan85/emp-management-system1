import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    employeeCode: { type: String, trim: true, default: undefined },
    name: { type: String, default: '', trim: true },
    email: { type: String, lowercase: true, trim: true },
    password: { type: String },
    mustChangePassword: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    // Password-reset OTP (hashed, short-lived).
    otpHash: { type: String, default: '', select: false },
    otpExpires: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0 },
    role: { type: String, enum: ['employee', 'manager', 'admin'], default: 'employee' },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    designation: { type: String, default: 'SERVICE ENGINEER', trim: true },
    phone: { type: String, default: '', trim: true },
    altPhone: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    emergencyContactName: { type: String, default: '', trim: true },
    emergencyContactPhone: { type: String, default: '', trim: true },
    bankName: { type: String, default: '', trim: true },
    accountHolderName: { type: String, default: '', trim: true },
    accountNumber: { type: String, default: '', trim: true },
    ifscCode: { type: String, default: '', trim: true },
    upiId: { type: String, default: '', trim: true },
    panNumber: { type: String, default: '', trim: true },
    aadhaarNumber: { type: String, default: '', trim: true },
    // Field-staff spreadsheet fields (helpers/welders) — all optional.
    age: { type: String, default: '', trim: true },
    dateOfBirth: { type: String, default: '', trim: true },
    aadharNumber: { type: String, default: '', trim: true },
    wifeName: { type: String, default: '', trim: true },
    wifeDateOfBirth: { type: String, default: '', trim: true },
    month: { type: String, default: '', trim: true },
    year: { type: String, default: '', trim: true },
    totalDaysInMonth: { type: String, default: '', trim: true },
    allowedLeave: { type: String, default: '', trim: true },
    leaveTaken: { type: String, default: '', trim: true },
    workedDays: { type: String, default: '', trim: true },
    perDayRate: { type: String, default: '', trim: true },
    ctc: { type: String, default: '', trim: true },
    joiningDate: { type: Date, default: null },
    balance: { type: Number, default: 0 },
    salary: { type: Number, default: 0 },
    oldBalance: { type: Number, default: 0 },
    loan: { type: Number, default: 0 },
    deduction: { type: Number, default: 0 },
    branch: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    department: { type: String, default: 'Engineering', trim: true },
    salaryTemplate: { type: String, default: 'Standard Monthly', trim: true },
    biometricDevice: { type: String, default: 'BIO-MUM-01', trim: true },
    profilePhoto: { type: String, default: '', trim: true },
    status: { type: String, enum: ['Active', 'Pending', 'Inactive'], default: 'Active' },
    isExEmployee: { type: Boolean, default: false },
    deactivatedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        return ret;
      },
    },
  }
);

userSchema.index({ employeeCode: 1 }, { unique: true, sparse: true });
// Email is optional for directory-only records; uniqueness applies only when
// an email is actually stored (sparse index, blanks stored as undefined).
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ managerId: 1, status: 1 });
userSchema.index({ role: 1, status: 1 });

// employeeCode is the admin-facing human-readable code; employeeId remains the
// compatibility field used throughout existing records and seed data.
userSchema.pre('validate', function syncEmployeeCode() {
  if (!this.employeeCode && this.employeeId) this.employeeCode = this.employeeId;
  if (!this.employeeId && this.employeeCode) this.employeeId = this.employeeCode;
});

export function netBalance({ salary = 0, oldBalance = 0, loan = 0, deduction = 0 }) {
  return Number(salary) + Number(oldBalance) - Number(loan) - Number(deduction);
}

export default mongoose.model('User', userSchema);
