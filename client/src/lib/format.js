export function inr(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function prettyDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function todayInput() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function currentMonthInput() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function prettyMonth(value) {
  if (!value) return '—';
  const [year, month] = String(value).split('-').map(Number);
  if (!year || !month) return String(value);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

const AVATAR_COLORS = ['bg-teal-700', 'bg-indigo-700', 'bg-amber-700', 'bg-rose-700', 'bg-sky-700', 'bg-violet-700'];

export function avatarColor(name = '') {
  const index = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
}

export const STATUS_STYLES = {
  Active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  Inactive: 'bg-slate-100 text-slate-600 ring-slate-200',
  Present: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Absent: 'bg-rose-50 text-rose-700 ring-rose-200',
  'Half Day': 'bg-amber-50 text-amber-800 ring-amber-200',
  'Late Commers': 'bg-orange-50 text-orange-700 ring-orange-200',
  'On Leave': 'bg-sky-50 text-sky-700 ring-sky-200',
  Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  Urgent: 'bg-rose-50 text-rose-700 ring-rose-200',
  Normal: 'bg-slate-100 text-slate-700 ring-slate-200',
  Low: 'bg-violet-50 text-violet-700 ring-violet-200',
  Completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'In-progress': 'bg-amber-50 text-amber-800 ring-amber-200',
  InProgress: 'bg-amber-50 text-amber-800 ring-amber-200',
  Paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Processing: 'bg-sky-50 text-sky-700 ring-sky-200',
};

const WORDS_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const WORDS_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function underHundred(value) {
  if (value < 20) return WORDS_ONES[value];
  return `${WORDS_TENS[Math.floor(value / 10)]}${value % 10 ? ` ${WORDS_ONES[value % 10]}` : ''}`;
}

function underThousand(value) {
  const hundred = Math.floor(value / 100);
  const rest = value % 100;
  return [hundred ? `${WORDS_ONES[hundred]} Hundred` : '', rest ? underHundred(rest) : '']
    .filter(Boolean)
    .join(' ');
}

export function amountInWords(value) {
  let amount = Math.round(Math.abs(Number(value) || 0));
  if (amount === 0) return 'Zero Rupees Only';
  const parts = [];
  for (const [divisor, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]) {
    if (amount >= divisor) {
      parts.push(`${underThousand(Math.floor(amount / divisor))} ${label}`);
      amount %= divisor;
    }
  }
  if (amount) parts.push(underThousand(amount));
  return `${parts.join(' ')} Rupees Only`;
}

export function homePath(role) {
  if (role === 'admin') return '/admin';
  if (role === 'manager') return '/manager';
  return '/employee';
}

export function maskAadhaar(value = '') {
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length !== 12) return `XXXX XXXX ${String(value).slice(-4)}`;
  return `XXXX XXXX ${digits.slice(-4)}`;
}

export function maskPan(value = '') {
  const text = String(value).trim();
  if (!text) return '';
  if (text.length < 6) return 'XXXXX';
  return `${text.slice(0, 2)}XXX${text.slice(-3)}`;
}

export function maskAccount(value = '') {
  const text = String(value).replace(/\s/g, '');
  if (!text) return '';
  if (text.length <= 4) return text;
  return `${'•'.repeat(Math.min(8, text.length - 4))}${text.slice(-4)}`;
}

export const MASTER_LINKS = [
  ['branch', 'Branch'],
  ['department', 'Department'],
  ['biometric-device', 'Biometric Device'],
  ['rules', 'Rules'],
  ['timings', 'Timings'],
  ['public-holiday', 'Public Holiday'],
  ['exception-day', 'Exception Day'],
  ['salary-template', 'Salary Template'],
  ['leave-template', 'Leave Template'],
  ['job-work-item', 'Job Work Item'],
  ['project', 'Project'],
  ['super-groups', 'Super Groups'],
  ['settings', 'Settings'],
];
