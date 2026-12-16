import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Landmark, Mail, Phone, Save } from 'lucide-react';
import { api } from '../../api';
import { Alert, PageHeader, Spinner, btnPrimary, inputClass } from '../../components/ui';

const SECTIONS = [
  {
    title: 'Company identity',
    icon: Building2,
    fields: [
      ['companyName', 'Company name'],
      ['brandName', 'Brand / division name'],
      ['addressLine', 'Street / premises address'],
      ['city', 'City'],
      ['state', 'State'],
      ['pinCode', 'PIN code'],
      ['country', 'Country'],
      ['phone', 'Mobile / contact number'],
      ['email', 'Official email'],
      ['website', 'Website'],
      ['workingHours', 'Standard working hours'],
      ['signatoryName', 'Authorized signatory name'],
      ['signatoryDesignation', 'Authorized signatory designation'],
      ['jurisdiction', 'Jurisdiction / legal venue'],
    ],
  },
  {
    title: 'Statutory & registrations',
    icon: Landmark,
    fields: [
      ['gstin', 'GSTIN'],
      ['pan', 'PAN'],
      ['tan', 'TAN'],
      ['cin', 'CIN'],
      ['pfCode', 'PF Code'],
      ['esicCode', 'ESIC Code'],
      ['ptRegistration', 'PT Registration'],
    ],
  },
  {
    title: 'Banking & payroll',
    icon: Landmark,
    fields: [
      ['bankName', 'Bank name'],
      ['accountHolderName', 'Account holder name'],
      ['accountNumber', 'Account number'],
      ['ifscCode', 'IFSC code'],
      ['upiId', 'UPI ID'],
      ['currency', 'Currency'],
      ['financialYear', 'Financial year'],
    ],
  },
];

const ALL_FIELDS = SECTIONS.flatMap((section) => section.fields.map(([key]) => key));

export default function AdminSettings() {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('/settings/company')
      .then((data) => {
        setSettings(data.settings);
        const next = {};
        ALL_FIELDS.forEach((key) => {
          next[key] = data.settings?.[key] ?? '';
        });
        setForm(next);
      })
      .catch((err) => setError(err.message));
  }, []);

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const data = await api('/settings/company', { method: 'PUT', body: form });
      setSettings(data.settings);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!settings && !error) return <Spinner />;

  const fullAddress = [settings?.addressLine, settings?.city, settings?.state, settings?.pinCode, settings?.country]
    .filter(Boolean)
    .join(', ');

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Settings"
        subtitle="Company details and organization settings — used across offer letters, documents and payroll."
      />

      {settings && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-700 text-lg font-bold text-white">
                {(settings.companyName || 'KP').slice(0, 2).toUpperCase()}
              </span>
              <div>
                <p className="text-lg font-semibold text-slate-900">{settings.companyName}</p>
                <p className="text-sm text-slate-500">{settings.brandName}</p>
                <p className="mt-1 text-sm text-slate-600">{fullAddress}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  {settings.phone && (
                    <span className="inline-flex items-center gap-1"><Phone size={12} /> {settings.phone}</span>
                  )}
                  {settings.email && (
                    <span className="inline-flex items-center gap-1"><Mail size={12} /> {settings.email}</span>
                  )}
                  {settings.website && <span>{settings.website}</span>}
                </div>
              </div>
            </div>
            <div className="text-right text-xs text-slate-400">
              <p>{settings.workingHours}</p>
              <p className="mt-1">
                Signatory: {settings.signatoryName}{settings.signatoryDesignation ? `, ${settings.signatoryDesignation}` : ''}
              </p>
              <p>{settings.jurisdiction}</p>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={save} className="space-y-4">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <section key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                <Icon size={17} className="text-teal-700" /> {section.title}
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {section.fields.map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
                    <input
                      value={form[key] ?? ''}
                      onChange={(event) => update(key, event.target.value)}
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>
            </section>
          );
        })}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving || !settings} className={btnPrimary}>
            <Save size={16} /> {saving ? 'Saving…' : 'Save settings'}
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 size={16} /> Settings saved
            </span>
          )}
        </div>
        <Alert>{error}</Alert>
      </form>
    </div>
  );
}
