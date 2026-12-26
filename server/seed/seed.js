import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import Expense from "../models/Expense.js";
import Task from "../models/Task.js";
import Master from "../models/Master.js";
import AdvancePayment from "../models/AdvancePayment.js";
import Payroll from "../models/Payroll.js";
import { computePayroll } from "../utils/payroll.js";
import { DEFAULT_PROJECTS } from "../utils/projects.js";
import { startOfDay } from "../utils/time.js";

export const DEFAULT_ACCOUNTS = [
  {
    employeeId: "10000",
    name: "KP Admin",
    email: "admin@kpindustries.com",
    password: "Admin@123",
    role: "admin",
    designation: "ADMIN",
    phone: "02240001000",
    balance: 0,
    salary: 0,
    oldBalance: 0,
    loan: 0,
    deduction: 0,
    branch: "Katraj HQ (Pune)",
    department: "Administration",
    salaryTemplate: "Standard Monthly",
    biometricDevice: "BIO-MUM-01",
    status: "Active",
  },
  {
    employeeId: "10001",
    name: "Tanushri Raut",
    email: "employee@kpindustries.com",
    password: "Employee@123",
    role: "employee",
    designation: "DESIGN ENGINEER",
    phone: "9876543210",
    salary: 72000,
    oldBalance: 4000,
    loan: 8000,
    deduction: 6000,
    balance: 62000,
    branch: "Katraj HQ (Pune)",
    department: "Engineering",
    salaryTemplate: "Engineering Monthly",
    biometricDevice: "BIO-MUM-01",
    status: "Active",
  },
  {
    employeeId: "10009",
    name: "Rajesh Kulkarni",
    email: "manager.a@kpindustries.com",
    password: "Manager@123",
    role: "manager",
    designation: "SERVICE MANAGER",
    phone: "9876501009",
    branch: "Katraj HQ (Pune)",
    department: "Field Service",
    biometricDevice: "BIO-MUM-01",
    status: "Active",
  },
  {
    employeeId: "10010",
    name: "Meera Nair",
    email: "manager.b@kpindustries.com",
    password: "Manager@123",
    role: "manager",
    designation: "ENGINEERING MANAGER",
    phone: "9876501010",
    branch: "Velu Branch (Pune–Satara Road)",
    department: "Engineering",
    biometricDevice: "BIO-PUN-01",
    status: "Active",
  },
];

// Portal demo logins requested for testing. These use dedicated 9xxxx codes
// because the legacy 10xxx ids now belong to real employee profiles — matching
// is by EMAIL ONLY so real users are never touched.
export const DEMO_PORTAL_ACCOUNTS = [
  {
    employeeId: "90010",
    name: "Manager A (Demo)",
    email: "manager.a@kpindustries.com",
    password: "Manager@123",
    role: "manager",
    designation: "Manager",
    phone: "9000000010",
    branch: "Katraj HQ",
    department: "Administration",
    status: "Active",
  },
  {
    employeeId: "90011",
    name: "Manager B (Demo)",
    email: "manager.b@kpindustries.com",
    password: "Manager@123",
    role: "manager",
    designation: "Service Manager",
    phone: "9000000011",
    branch: "Velu Branch",
    department: "Field Service",
    status: "Active",
  },
  {
    employeeId: "90012",
    name: "Employee Demo",
    email: "employee@kpindustries.com",
    password: "Employee@123",
    role: "employee",
    designation: "Service Engineer",
    phone: "9000000012",
    branch: "Katraj HQ",
    department: "Field Service",
    status: "Active",
  },
  {
    employeeId: "90013",
    name: "Rohan (Demo)",
    email: "rohan@kpindustries.com",
    password: "Employee@123",
    role: "employee",
    designation: "Helper",
    phone: "9000000013",
    branch: "Katraj HQ",
    department: "Field Service",
    status: "Active",
  },
];

// Idempotent upsert of the portal demo accounts by email only. Demo employees
// report to Manager A so the manager portal shows a team during testing.
// Never matches or modifies KP Admin or any real employee record.
export async function ensureDemoPortalAccounts() {
  for (const account of DEMO_PORTAL_ACCOUNTS) {
    const { password, ...rest } = account;
    const hashed = await bcrypt.hash(password, 10);
    const existing = await User.findOne({ email: account.email });
    const managerA =
      rest.role === "employee"
        ? await User.findOne({ email: "manager.a@kpindustries.com" }).select("_id")
        : null;
    const data = {
      ...rest,
      password: hashed,
      mustChangePassword: false,
      isDemo: true,
      isExEmployee: false,
      status: "Active",
    };
    if (!existing) {
      await User.create({
        ...data,
        managerId: rest.role === "employee" && managerA ? managerA._id : null,
      });
      continue;
    }
    Object.assign(existing, data, { isDemo: true });
    if (existing.role === "employee" && !existing.managerId && managerA) {
      existing.managerId = managerA._id;
    }
    await existing.save();
  }
}

// Seeded employees are split across the two managers by employee ID.
const REPORTING_MANAGER = {
  10001: "manager.a@kpindustries.com",
  10002: "manager.a@kpindustries.com",
  10003: "manager.a@kpindustries.com",
  10007: "manager.a@kpindustries.com",
  10004: "manager.b@kpindustries.com",
  10005: "manager.b@kpindustries.com",
  10006: "manager.b@kpindustries.com",
  10008: "manager.b@kpindustries.com",
};

const STAFF = [
  {
    employeeId: "10002",
    name: "Priya Sharma",
    email: "priya.sharma@kpindustries.com",
    designation: "SERVICE ENGINEER",
    phone: "9876501002",
    salary: 48000,
    oldBalance: 2500,
    loan: 0,
    deduction: 4000,
    balance: 46500,
    branch: "Katraj HQ (Pune)",
    department: "Field Service",
    salaryTemplate: "Field Monthly",
    biometricDevice: "BIO-MUM-02",
    status: "Active",
  },
  {
    employeeId: "10003",
    name: "Amit Patel",
    email: "amit.patel@kpindustries.com",
    designation: "SERVICE ENGINEER",
    phone: "9876501003",
    salary: 45000,
    oldBalance: 1232,
    loan: 12000,
    deduction: 5000,
    balance: 29232,
    branch: "Velu Branch (Pune–Satara Road)",
    department: "Field Service",
    salaryTemplate: "Field Monthly",
    biometricDevice: "BIO-PUN-01",
    status: "Active",
  },
  {
    employeeId: "10004",
    name: "Neha Kapoor",
    email: "neha.kapoor@kpindustries.com",
    designation: "HR EXECUTIVE",
    phone: "9876501004",
    salary: 38000,
    oldBalance: 2000,
    loan: 0,
    deduction: 3500,
    balance: 36500,
    branch: "Katraj HQ (Pune)",
    department: "Human Resources",
    salaryTemplate: "Standard Monthly",
    biometricDevice: "BIO-MUM-01",
    status: "Active",
  },
  {
    employeeId: "10005",
    name: "Vikram Singh",
    email: "vikram.singh@kpindustries.com",
    designation: "ACCOUNTS EXECUTIVE",
    phone: "9876501005",
    salary: 52000,
    oldBalance: 1500,
    loan: 0,
    deduction: 3500,
    balance: 50000,
    branch: "Katraj HQ (Pune)",
    department: "Accounts",
    salaryTemplate: "Standard Monthly",
    biometricDevice: "BIO-MUM-01",
    status: "Active",
  },
  {
    employeeId: "10006",
    name: "Anjali Desai",
    email: "anjali.desai@kpindustries.com",
    designation: "DESIGN ENGINEER",
    phone: "9876501006",
    salary: 55000,
    oldBalance: 1500,
    loan: 0,
    deduction: 3000,
    balance: 53500,
    branch: "Velu Branch (Pune–Satara Road)",
    department: "Engineering",
    salaryTemplate: "Engineering Monthly",
    biometricDevice: "BIO-PUN-01",
    status: "Active",
  },
  {
    employeeId: "10007",
    name: "Karan Joshi",
    email: "karan.joshi@kpindustries.com",
    designation: "SERVICE ENGINEER",
    phone: "9876501007",
    salary: 0,
    oldBalance: 0,
    loan: 0,
    deduction: 0,
    balance: 0,
    branch: "Velu Branch (Pune–Satara Road)",
    department: "Field Service",
    salaryTemplate: "Trainee Stipend",
    biometricDevice: "BIO-AMD-01",
    status: "Pending",
  },
  {
    employeeId: "10008",
    name: "Sneha Iyer",
    email: "sneha.iyer@kpindustries.com",
    designation: "DESIGN ENGINEER",
    phone: "9876501008",
    salary: 0,
    oldBalance: 0,
    loan: 0,
    deduction: 0,
    balance: 0,
    branch: "Katraj HQ (Pune)",
    department: "Engineering",
    salaryTemplate: "Engineering Monthly",
    biometricDevice: "BIO-MUM-01",
    status: "Inactive",
  },
];

const MASTERS = [
  ["branch", "Mumbai HQ", "MUM", "Head office, Andheri East"],
  ["branch", "Pune Plant", "PUN", "Manufacturing and design floor"],
  ["branch", "Ahmedabad", "AMD", "Western region service desk"],
  ["department", "Engineering", "ENG", "Design and project engineering"],
  ["department", "Field Service", "FLD", "On-site commissioning"],
  ["department", "Human Resources", "HR", "People operations"],
  ["department", "Accounts", "ACC", "Payroll and expenses"],
  ["department", "Administration", "ADM", "Company administration"],
  ["biometric-device", "Andheri Gate", "BIO-MUM-01", "Main reception device"],
  [
    "biometric-device",
    "Andheri Shop Floor",
    "BIO-MUM-02",
    "Service bay device",
  ],
  ["biometric-device", "Pune Plant Gate", "BIO-PUN-01", "Plant entry device"],
  ["biometric-device", "Ahmedabad Desk", "BIO-AMD-01", "Branch device"],
  [
    "rules",
    "Grace Period",
    "GRACE-10",
    "Punch-ins after 10:00 AM are late; 09:30–10:00 AM is the grace window.",
  ],
  [
    "rules",
    "Half Day Threshold",
    "HALF-4",
    "Less than 5 worked hours is a half day.",
  ],
  ["rules", "Full Day", "FULL-8", "Standard shift is 09:30 AM to 06:30 PM."],
  ["timings", "General Shift", "GEN", "09:30 AM – 06:30 PM"],
  ["timings", "Shift A", "SH-A", "08:00 AM – 05:00 PM"],
  ["public-holiday", "Republic Day", "26-JAN", "26 January"],
  ["public-holiday", "Independence Day", "15-AUG", "15 August"],
  ["public-holiday", "Diwali", "DIWALI", "Company-wide holiday"],
  [
    "exception-day",
    "Inventory Saturday",
    "INV-SAT",
    "Working Saturday for stores",
  ],
  [
    "exception-day",
    "Quarterly Offsite",
    "OFFSITE",
    "All-hands offsite, attendance waived",
  ],
  [
    "salary-template",
    "Standard Monthly",
    "SAL-STD",
    "Monthly payroll with standard deductions",
  ],
  [
    "salary-template",
    "Engineering Monthly",
    "SAL-ENG",
    "Engineering band with project allowance",
  ],
  [
    "salary-template",
    "Field Monthly",
    "SAL-FLD",
    "Field band with travel allowance",
  ],
  [
    "salary-template",
    "Trainee Stipend",
    "SAL-TRN",
    "Stipend until confirmation",
  ],
  [
    "leave-template",
    "Standard Leave",
    "LV-STD",
    "Casual 12 · Sick 8 · Comp Off 4 · Earned 15",
  ],
  [
    "leave-template",
    "Shop Floor Leave",
    "LV-SHOP",
    "Casual 8 · Sick 8 · Earned 12",
  ],
  ["job-work-item", "Panel Assembly", "JW-PAN", "Control panel assembly"],
  [
    "job-work-item",
    "Site Commissioning",
    "JW-COM",
    "On-site commissioning and handover",
  ],
  ["job-work-item", "CAD Drafting", "JW-CAD", "Fabrication drawings"],
  [
    "super-groups",
    "Engineering Group",
    "SG-ENG",
    "Design, CAD, and project engineers",
  ],
  [
    "super-groups",
    "Services Group",
    "SG-SVC",
    "Field service and commissioning",
  ],
  ["settings", "Company Name", "ORG-NAME", "KP Industries"],
  ["settings", "Legal Entity", "ORG-LEGAL", "KP Technologies Pvt. Ltd."],
  ["settings", "Payroll Cycle", "PAY-CYCLE", "Monthly"],
  ["settings", "HR Desk", "HR-MAIL", "hr@kpindustries.com"],
];

const DEFAULT_RULES = [
  {
    code: "GRACE-10",
    name: "Grace Period",
    category: "Attendance",
    description: "Punch-ins after 10:00 AM are late; 09:30–10:00 AM is the grace window.",
  },
  {
    code: "HALF-4",
    name: "Half Day Threshold",
    category: "Attendance",
    description: "Less than 5 worked hours is a half day.",
  },
  {
    code: "FULL-8",
    name: "Full Day",
    category: "Attendance",
    description: "Standard shift is 09:30 AM to 06:30 PM.",
  },
  {
    code: "PUNCH-1",
    name: "Single Punch",
    category: "Attendance",
    description: "Only one punch-in and one punch-out are allowed per employee per day.",
  },
  {
    code: "LATE-PEN",
    name: "Late Mark Penalty",
    category: "Payroll",
    description: "Every 2 late marks in a month equal 0.5 absent day for payroll deduction.",
  },
  {
    code: "OT-60",
    name: "Overtime Eligibility",
    category: "Payroll",
    description: "Overtime requires at least 60 full minutes after 06:30 PM and a reason.",
  },
];

function dayOffset(offset) {
  const date = startOfDay(new Date());
  date.setDate(date.getDate() + offset);
  return date;
}

function punchFor(status) {
  if (status === "Present")
    return {
      in: "09:02 AM",
      out: "06:05 PM",
      total: "09h 03m",
      brk: "00h 30m",
    };
  if (status === "Late Commers")
    return {
      in: "09:46 AM",
      out: "06:18 PM",
      total: "08h 32m",
      brk: "00h 30m",
    };
  if (status === "Half Day")
    return {
      in: "09:12 AM",
      out: "01:42 PM",
      total: "04h 30m",
      brk: "00h 00m",
    };
  return { in: "", out: "", total: "00h 00m", brk: "00h 00m" };
}

// Keeps legacy seeded accounts compatible with the admin-facing employeeCode.
async function ensureEmployeeCodes() {
  const users = await User.find({
    $or: [{ employeeCode: { $exists: false } }, { employeeCode: null }, { employeeCode: "" }],
  }).select("_id employeeId");
  for (const user of users) {
    await User.updateOne({ _id: user._id }, { $set: { employeeCode: user.employeeId } });
  }
}

// Demo staff, sample attendance/payroll/tasks are only created when
// ALLOW_DEMO_SEED=true. Production go-live leaves this unset/false.
export function isDemoSeedEnabled() {
  return process.env.ALLOW_DEMO_SEED === "true";
}

// Production-safe account reconciliation: guarantees the admin portal login
// exists without seeding demo employees. Never overwrites an existing admin
// password — only creates the account (with a forced password change) when
// it is genuinely missing.
export async function ensureAdminAccounts() {
  const admins = DEFAULT_ACCOUNTS.filter((account) => account.role === "admin");
  await Promise.all(
    admins.map(async (account) => {
      const { password, ...rest } = account;
      const existing = await User.findOne({
        $or: [{ email: account.email }, { employeeId: account.employeeId }],
      });
      if (existing) {
        existing.email = account.email;
        existing.role = "admin";
        existing.employeeId = account.employeeId;
        existing.employeeCode = account.employeeId;
        if (existing.status === "Inactive" || existing.isExEmployee) {
          existing.status = "Active";
          existing.isExEmployee = false;
          existing.deactivatedAt = null;
        }
        if (!existing.name) existing.name = account.name;
        await existing.save();
        return;
      }
      await User.create({
        ...rest,
        password: await bcrypt.hash(password, 10),
        mustChangePassword: true,
      });
    }),
  );
}

export async function ensureDefaultAccounts() {
  await Promise.all(
    DEFAULT_ACCOUNTS.map(async (account) => {
      const { password, ...rest } = account;
      const hashed = await bcrypt.hash(password, 10);
      const existing = await User.findOne({
        $or: [{ email: account.email }, { employeeId: account.employeeId }],
      });
      if (!existing) {
        await User.create({ ...rest, password: hashed });
        return;
      }
      existing.email = account.email;
      existing.password = hashed;
      existing.role = account.role;
      existing.employeeId = account.employeeId;
      existing.employeeCode = account.employeeId;
      existing.status = "Active";
      if (!existing.name) existing.name = account.name;
      await existing.save();
    }),
  );
}

// Bulk-inserts the demo staff in one round-trip group; bcrypt hashes run in
// parallel so cold starts on serverless stay well under the function timeout.
async function seedStaff() {
  const existing = await User.find({
    $or: [
      { employeeId: { $in: STAFF.map((p) => p.employeeId) } },
      { email: { $in: STAFF.map((p) => p.email) } },
    ],
  }).select("employeeId email");
  const have = new Set(existing.flatMap((u) => [u.employeeId, u.email]));
  const missing = STAFF.filter((p) => !have.has(p.employeeId) && !have.has(p.email));
  if (!missing.length) return;

  const managers = await User.find({ role: "manager" }).select("_id email");
  const managerByEmail = Object.fromEntries(managers.map((m) => [m.email, m._id]));
  const docs = await Promise.all(
    missing.map(async (person) => ({
      ...person,
      employeeCode: person.employeeId,
      role: "employee",
      managerId: managerByEmail[REPORTING_MANAGER[person.employeeId]] || null,
      mustChangePassword: false,
      password: await bcrypt.hash("Employee@123", 10),
    })),
  );
  await User.insertMany(docs);
}

// One-time backfill so employees created before managers existed get a reporting manager.
// The marker keeps a later admin choice (including "unassigned") from being overwritten.
async function assignReportingManagers() {
  if (await Master.exists({ type: "settings", code: "MGR-MAP-SEED" })) return;
  for (const [code, email] of Object.entries(REPORTING_MANAGER)) {
    const manager = await User.findOne({ email, role: "manager" }).select("_id");
    if (!manager) continue;
    await User.updateOne(
      { employeeId: code, role: "employee", managerId: null },
      { $set: { managerId: manager._id } },
    );
  }
  await Master.create({
    type: "settings",
    name: "Reporting Manager Mapping",
    code: "MGR-MAP-SEED",
    description: "Seeded reporting manager assignments",
    isActive: true,
  });
}

async function seedMasters() {
  if ((await Master.countDocuments()) > 0) return;
  await Master.insertMany(
    MASTERS.map(([type, name, code, description]) => ({
      type,
      name,
      code,
      description,
      isActive: true,
    })),
  );
}

// Keeps the built-in rules aligned with the shift policy without overwriting admin edits.
async function ensureDefaultRules() {
  const effectiveDate = new Date("2026-01-01T00:00:00.000Z");
  for (const rule of DEFAULT_RULES) {
    const existing = await Master.findOne({ type: "rules", code: rule.code });
    if (!existing) {
      await Master.create({
        type: "rules",
        ...rule,
        effectiveDate,
        isActive: true,
      });
      continue;
    }
    const patch = {};
    if (!existing.category) patch.category = rule.category;
    if (!existing.effectiveDate) patch.effectiveDate = effectiveDate;
    if (
      !existing.description ||
      /09:00 AM|06:00 PM|10 minutes after/i.test(existing.description)
    ) {
      patch.description = rule.description;
    }
    if (Object.keys(patch).length) {
      await Master.updateOne({ _id: existing._id }, { $set: patch });
    }
  }
}

// Projects back existing expense claims; upserted so older databases pick them up too.
async function ensureProjectMasters() {
  for (const project of DEFAULT_PROJECTS) {
    await Master.updateOne(
      { type: "project", code: project.code },
      {
        $setOnInsert: {
          type: "project",
          name: project.name,
          code: project.code,
          description: project.details,
          isActive: true,
        },
      },
      { upsert: true },
    );
  }
}

async function seedAttendance() {
  if ((await Attendance.countDocuments()) > 0) return;
  const people = await User.find({ role: "employee", status: "Active" });
  const byCode = Object.fromEntries(
    people.map((person) => [person.employeeId, person]),
  );
  const today = {
    10001: {
      status: "Present",
      in: "09:05 AM",
      out: "06:12 PM",
      total: "09h 07m",
      brk: "00h 30m",
    },
    10002: {
      status: "Late Commers",
      in: "09:48 AM",
      out: "06:20 PM",
      total: "08h 32m",
      brk: "00h 30m",
    },
    10003: {
      status: "Half Day",
      in: "09:10 AM",
      out: "01:40 PM",
      total: "04h 30m",
      brk: "00h 00m",
    },
    10004: {
      status: "On Leave",
      in: "",
      out: "",
      total: "00h 00m",
      brk: "00h 00m",
    },
    10005: {
      status: "Present",
      in: "08:55 AM",
      out: "06:05 PM",
      total: "09h 10m",
      brk: "00h 30m",
    },
    10006: {
      status: "Absent",
      in: "",
      out: "",
      total: "00h 00m",
      brk: "00h 00m",
    },
  };
  const history = {
    10001: [
      "Present",
      "Present",
      "Late Commers",
      "Present",
      "Present",
      "On Leave",
    ],
    10002: ["Present", "Present", "Present", "Half Day", "Present", "Present"],
    10003: [
      "Late Commers",
      "Present",
      "Absent",
      "Present",
      "Present",
      "Present",
    ],
    10004: [
      "Present",
      "Present",
      "Present",
      "Present",
      "Sick Leave",
      "Present",
    ],
    10005: [
      "Present",
      "On Leave",
      "Present",
      "Present",
      "Late Commers",
      "Present",
    ],
    10006: ["Present", "Half Day", "Present", "Present", "Present", "Absent"],
  };

  const docs = [];
  for (const [code, row] of Object.entries(today)) {
    const employee = byCode[code];
    if (!employee) continue;
    docs.push({
      employeeId: employee._id,
      managerId: employee.managerId || null,
      date: dayOffset(-7),
      punchInTime: row.in,
      punchOutTime: row.out,
      totalHours: row.total,
      breakHours: row.brk,
      status: row.status,
      remarks:
        code === "10001"
          ? [
              {
                text: "On site at the Andheri panel room.",
                authorName: "KP Admin",
              },
            ]
          : [],
    });
  }

  for (let offset = 6; offset >= 1; offset -= 1) {
    for (const [code, pattern] of Object.entries(history)) {
      const employee = byCode[code];
      if (!employee) continue;
      const raw = pattern[6 - offset];
      const status = raw === "Sick Leave" ? "On Leave" : raw;
      const times = punchFor(status);
      docs.push({
        employeeId: employee._id,
        managerId: employee.managerId || null,
        date: dayOffset(-offset),
        punchInTime: times.in,
        punchOutTime: times.out,
        totalHours: times.total,
        breakHours: times.brk,
        status,
      });
    }
  }
  await Attendance.insertMany(docs);
}

async function seedLeaves() {
  if ((await Leave.countDocuments()) > 0) return;
  const users = await User.find({ role: "employee" });
  const id = (code) => users.find((user) => user.employeeId === code)?._id;
  await Leave.insertMany([
    {
      employeeId: id("10001"),
      leaveType: "Casual Leave",
      startDate: dayOffset(7),
      endDate: dayOffset(8),
      reason: "Family function in Jaipur.",
      status: "Pending",
    },
    {
      employeeId: id("10004"),
      leaveType: "Sick Leave",
      startDate: dayOffset(0),
      endDate: dayOffset(1),
      reason: "Fever and advised rest.",
      status: "Approved",
    },
    {
      employeeId: id("10002"),
      leaveType: "Comp Off",
      startDate: dayOffset(-10),
      endDate: dayOffset(-10),
      reason: "Worked inventory Saturday.",
      status: "Approved",
    },
    {
      employeeId: id("10003"),
      leaveType: "Earned Leave",
      startDate: dayOffset(3),
      endDate: dayOffset(6),
      reason: "Travel overlap with a site shutdown.",
      status: "Rejected",
      remark: "The site shutdown needs coverage that week. Reapply for a later week.",
      remarkBy: "KP Admin",
      decidedAt: new Date(),
    },
    {
      employeeId: id("10005"),
      leaveType: "Earned Leave",
      startDate: dayOffset(14),
      endDate: dayOffset(16),
      reason: "Planned annual leave.",
      status: "Pending",
    },
  ]);
}

async function seedExpenses() {
  if ((await Expense.countDocuments()) > 0) return;
  const users = await User.find({ role: "employee" });
  const id = (code) => users.find((user) => user.employeeId === code)?._id;
  await Expense.insertMany([
    {
      employeeId: id("10001"),
      projectName: "Andheri Plant LT Panel",
      projectCode: "PRJ-ANDH",
      projectDetails: "LT panel rebuild · Andheri East plant",
      category: "Travel",
      amount: 2450,
      description: "Cab to Andheri site and return.",
      expenseDate: dayOffset(0),
      status: "Pending",
    },
    {
      employeeId: id("10001"),
      projectName: "Andheri Plant LT Panel",
      projectCode: "PRJ-ANDH",
      projectDetails: "LT panel rebuild · Andheri East plant",
      category: "Food",
      amount: 640,
      description: "Client working lunch.",
      expenseDate: dayOffset(-1),
      status: "Pending",
    },
    {
      employeeId: id("10002"),
      projectName: "Pune Line 2",
      projectCode: "PRJ-PUN2",
      projectDetails: "Line 2 control panel upgrade · Pune unit",
      category: "Food",
      amount: 860,
      description: "Site team meals.",
      expenseDate: dayOffset(-2),
      status: "Approved",
    },
    {
      employeeId: id("10003"),
      projectName: "Pune Line 2",
      projectCode: "PRJ-PUN2",
      projectDetails: "Line 2 control panel upgrade · Pune unit",
      category: "Supplies",
      amount: 5320,
      description: "Replacement connectors and cable ties.",
      expenseDate: dayOffset(-5),
      specialApproval: true,
      status: "Approved",
    },
    {
      employeeId: id("10006"),
      projectName: "Ahmedabad Order",
      projectCode: "PRJ-AMDB",
      projectDetails: "Service order execution · Ahmedabad branch",
      category: "Travel",
      amount: 7800,
      description: "Pune to Mumbai overnight review.",
      expenseDate: dayOffset(-1),
      status: "Approved",
    },
    {
      employeeId: id("10005"),
      projectName: "Nashik Substation",
      projectCode: "PRJ-NSK",
      projectDetails: "Substation retrofit and testing · Nashik site",
      category: "Loan",
      amount: 1200,
      description: "Courier of signed payroll packs.",
      expenseDate: dayOffset(-8),
      specialApproval: true,
      status: "Rejected",
      remark: "Courier charges above ₹1,000 need a prior purchase approval.",
      remarkBy: "KP Admin",
      decidedAt: new Date(),
    },
  ]);
}

async function seedAdvances() {
  if ((await AdvancePayment.countDocuments()) > 0) return;
  const users = await User.find({ role: "employee" });
  const id = (code) => users.find((user) => user.employeeId === code)?._id;
  await AdvancePayment.insertMany([
    {
      employeeId: id("10001"),
      amount: 15000,
      reason: "Medical treatment for a family member.",
      installments: 3,
      installmentAmount: 5000,
      requiredDate: dayOffset(-20),
      status: "Approved",
      remark: "Approved. Recovery starts with this payroll cycle.",
      remarkBy: "KP Admin",
      decidedAt: new Date(),
    },
    {
      employeeId: id("10002"),
      amount: 10000,
      reason: "House rent deposit for a new flat.",
      installments: 4,
      installmentAmount: 2500,
      requiredDate: dayOffset(3),
      status: "Pending",
    },
    {
      employeeId: id("10003"),
      amount: 20000,
      reason: "Two-wheeler purchase.",
      installments: 5,
      installmentAmount: 4000,
      requiredDate: dayOffset(-2),
      status: "Rejected",
      remark: "An existing salary loan is still active. Clear it before applying again.",
      remarkBy: "KP Admin",
      decidedAt: new Date(),
    },
  ]);
}

async function seedPayroll() {
  if ((await Payroll.countDocuments()) > 0) return;
  const now = new Date();
  const people = await User.find({ role: "employee", status: "Active", salary: { $gt: 0 } });
  const docs = await Promise.all(
    people.flatMap((person) =>
      [2, 1].map(async (offset) => {
        const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const snapshot = await computePayroll(person, month);
        const { monthLabel, ...fields } = snapshot;
        return { employeeId: person._id, month, ...fields, status: "Paid" };
      }),
    ),
  );
  if (docs.length) await Payroll.insertMany(docs);
}

async function seedTasks() {
  if ((await Task.countDocuments()) > 0) return;
  const users = await User.find({ role: "employee" });
  const id = (code) => users.find((user) => user.employeeId === code)?._id;
  const managers = await User.find({ role: "manager" }).select("_id name");
  const managerById = Object.fromEntries(managers.map((m) => [String(m._id), m]));
  const assignerFor = (employeeCode) => {
    const employee = users.find((user) => user.employeeId === employeeCode);
    const manager = employee?.managerId ? managerById[String(employee.managerId)] : null;
    return manager
      ? { assignedBy: manager._id, assignedByName: manager.name, assignedByRole: "Manager" }
      : { assignedBy: null, assignedByName: "KP Admin", assignedByRole: "Admin" };
  };
  const taskSeed = [
    {
      employeeId: id("10001"),
      title: "Site drawing review — Andheri plant",
      detail:
        "Check revision C of the LT panel layout before fabrication release.",
      priority: "Urgent",
      status: "In-progress",
      dueDate: dayOffset(1),
    },
    {
      employeeId: id("10001"),
      title: "Update BOM for panel A12",
      detail: "Replace obsolete MCB part numbers and send to stores.",
      priority: "Normal",
      status: "Pending",
      dueDate: dayOffset(4),
    },
    {
      employeeId: id("10002"),
      title: "Commission conveyor VFD",
      detail: "Complete no-load and load trials with the client engineer.",
      priority: "Urgent",
      status: "Pending",
      dueDate: dayOffset(2),
    },
    {
      employeeId: id("10003"),
      title: "Close punch list — Pune line 2",
      detail: "Six open items from yesterday’s walkdown.",
      priority: "Normal",
      status: "In-progress",
      dueDate: dayOffset(3),
    },
    {
      employeeId: id("10006"),
      title: "Issue fabrication drawings",
      detail: "GA and wiring diagrams for the Ahmedabad order.",
      priority: "Low",
      status: "Completed",
      dueDate: dayOffset(-1),
    },
    {
      employeeId: id("10005"),
      title: "Reconcile November expense batch",
      detail: "Match approved claims against the payroll loan ledger.",
      priority: "Normal",
      status: "Pending",
      dueDate: dayOffset(5),
    },
    {
      employeeId: id("10004"),
      title: "Confirm new joiner documents",
      detail: "Karan Joshi is pending ID and bank proof.",
      priority: "Urgent",
      status: "Pending",
      dueDate: dayOffset(1),
    },
  ];
  const docs = taskSeed.map((task) => {
    const code = users.find((user) => String(user._id) === String(task.employeeId))?.employeeId;
    return { ...task, ...assignerFor(code) };
  });
  await Task.insertMany(docs);
}

function parseJoinDate() {
  return new Date(new Date().getFullYear(), 0, 15);
}

// Idempotent backfills so existing databases pick up the new profile fields.
async function backfillProfiles() {
  const missingJoining = await User.find({ joiningDate: null });
  for (const person of missingJoining) {
    person.joiningDate = person.createdAt || parseJoinDate();
    await person.save();
  }
  const seedEmployee = await User.findOne({ employeeId: "10001" });
  if (seedEmployee && !seedEmployee.bankName) {
    seedEmployee.altPhone = seedEmployee.altPhone || "9820010001";
    seedEmployee.address =
      seedEmployee.address || "B-402, Sai Residency, Andheri East, Mumbai 400069";
    seedEmployee.emergencyContactName =
      seedEmployee.emergencyContactName || "Sunita Raut (Mother)";
    seedEmployee.emergencyContactPhone =
      seedEmployee.emergencyContactPhone || "9820010002";
    seedEmployee.bankName = "HDFC Bank";
    seedEmployee.accountHolderName = seedEmployee.name;
    seedEmployee.accountNumber = "50100234567890";
    seedEmployee.ifscCode = "HDFC0000123";
    seedEmployee.upiId = "tanushri.raut@okhdfcbank";
    seedEmployee.panNumber = "ABCPR1234D";
    seedEmployee.aadhaarNumber = "4123 5678 9012";
    await seedEmployee.save();
  }
}

async function backfillTaskAssigners() {
  const pending = await Task.find({ $or: [{ assignedByName: "" }, { assignedByName: null }] });
  for (const task of pending) {
    const employee = await User.findById(task.employeeId).select("managerId");
    const manager = employee?.managerId
      ? await User.findById(employee.managerId).select("name role")
      : null;
    task.assignedBy = manager?._id || null;
    task.assignedByName = manager?.name || "KP Admin";
    task.assignedByRole = manager ? "Manager" : "Admin";
    await task.save();
  }
}

async function backfillAdvanceReviewers() {
  const decided = await AdvancePayment.find({
    status: { $in: ["Approved", "Rejected"] },
    reviewedByName: "",
  });
  for (const advance of decided) {
    const name = advance.remarkBy || "KP Admin";
    const reviewer = await User.findOne({ name }).select("_id role");
    advance.reviewedBy = reviewer?._id || null;
    advance.reviewedByName = name;
    advance.reviewedByRole = reviewer?.role === "manager" ? "Manager" : "Admin";
    await advance.save();
  }
}

// Leaves and expenses store the reporting manager they were routed to. Existing rows created
// before that field existed fall back to the employee's current manager.
async function backfillRecordManagers() {
  for (const Model of [Leave, Expense]) {
    const pending = await Model.find({ managerId: null }).select("_id employeeId");
    for (const record of pending) {
      const employee = await User.findById(record.employeeId).select("managerId");
      if (!employee?.managerId) continue;
      await Model.updateOne(
        { _id: record._id, managerId: null },
        { $set: { managerId: employee.managerId } },
      );
    }
  }
}

const LEGACY_BRANCH_MAP = {
  "Mumbai HQ": "Katraj HQ (Pune)",
  "Pune Plant": "Velu Branch (Pune–Satara Road)",
  Ahmedabad: "Velu Branch (Pune–Satara Road)",
};

async function normalizeLegacyBranches() {
  await Promise.all(
    Object.entries(LEGACY_BRANCH_MAP).map(([from, to]) =>
      User.updateMany({ branch: from }, { $set: { branch: to } }),
    ),
  );
}

export async function seed() {
  if (!isDemoSeedEnabled()) {
    // Go-live mode: guarantee the admin login plus configuration masters
    // (departments, salary templates, rules) employees need at onboarding.
    // No demo staff or sample transactions are created.
    await ensureAdminAccounts();
    await ensureDemoPortalAccounts();
    await Promise.all([
      ensureEmployeeCodes(),
      seedMasters(),
      ensureDefaultRules(),
      ensureProjectMasters(),
    ]);
    console.log("Demo seed disabled. Admin + portal demo accounts ensured; no sample data created.");
    return;
  }

  // Demo data (staff, attendance history, payroll, tasks, …) is created only
  // once, when the User collection is completely empty. On serverless cold
  // starts against an already-seeded database this skips the expensive work.
  const hasUsers = Boolean(await User.exists({ _id: { $exists: true } }));

  // Default portal accounts are always reconciled so built-in logins keep working.
  await ensureDefaultAccounts();
  if (!hasUsers) await seedStaff();

  // Independent, self-guarded seeders run concurrently — each still checks its
  // own collection count, so warm starts degenerate to a few cheap queries.
  // Payroll waits for advances so seeded deductions are accurate.
  await Promise.all([
    ensureEmployeeCodes(),
    assignReportingManagers(),
    seedMasters(),
    ensureDefaultRules(),
    ensureProjectMasters(),
    seedAttendance(),
    seedLeaves(),
    seedExpenses(),
    seedAdvances(),
    seedTasks(),
  ]);
  await seedPayroll();

  await Promise.all([
    backfillProfiles(),
    backfillTaskAssigners(),
    backfillAdvanceReviewers(),
    backfillRecordManagers(),
    normalizeLegacyBranches(),
  ]);
  console.log("Seed ready.");
  console.log("Admin portal     admin@kpindustries.com / Admin@123");
  console.log("Employee portal  employee@kpindustries.com / Employee@123");
  console.log("Employee alias   rohan@kpindustries.com / Employee@123");
  console.log("Manager portal   manager.a@kpindustries.com / Manager@123");
  console.log("Manager portal   manager.b@kpindustries.com / Manager@123");
}
