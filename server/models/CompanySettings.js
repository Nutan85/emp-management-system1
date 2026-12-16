import mongoose from 'mongoose';

const companySettingsSchema = new mongoose.Schema(
  {
    companyName: { type: String, default: 'KP Industries', trim: true },
    brandName: { type: String, default: 'KP Technologies', trim: true },
    addressLine: { type: String, default: 'Sr. No 27/2, Prishram Niwas, Near Ram Temple, Katraj', trim: true },
    city: { type: String, default: 'Pune', trim: true },
    state: { type: String, default: 'Maharashtra', trim: true },
    pinCode: { type: String, default: '411046', trim: true },
    country: { type: String, default: 'India', trim: true },
    phone: { type: String, default: '+91 7770092724', trim: true },
    email: { type: String, default: 'info@kpindustry.in', trim: true },
    website: { type: String, default: 'https://www.kpindustry.in', trim: true },
    workingHours: { type: String, default: '9:30 AM – 6:30 PM, Monday to Friday', trim: true },
    signatoryName: { type: String, default: 'Kishor Phadatare', trim: true },
    signatoryDesignation: { type: String, default: 'Director', trim: true },
    jurisdiction: { type: String, default: 'Pune, Maharashtra, India', trim: true },
    gstin: { type: String, default: '', trim: true },
    pan: { type: String, default: '', trim: true },
    tan: { type: String, default: '', trim: true },
    cin: { type: String, default: '', trim: true },
    pfCode: { type: String, default: '', trim: true },
    esicCode: { type: String, default: '', trim: true },
    ptRegistration: { type: String, default: '', trim: true },
    bankName: { type: String, default: '', trim: true },
    accountHolderName: { type: String, default: '', trim: true },
    accountNumber: { type: String, default: '', trim: true },
    ifscCode: { type: String, default: '', trim: true },
    upiId: { type: String, default: '', trim: true },
    currency: { type: String, default: 'INR', trim: true },
    financialYear: { type: String, default: 'April - March', trim: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export default mongoose.model('CompanySettings', companySettingsSchema);
