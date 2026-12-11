import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ScrollText } from 'lucide-react';
import { api } from '../api';
import { Alert, PageHeader, Spinner } from '../components/ui';
import { prettyDate } from '../lib/format';

export default function RulesPage() {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/masters/rules/active')
      .then((data) => setRecords(data.records))
      .catch((err) => setError(err.message));
  }, []);

  const groups = useMemo(() => {
    const map = new Map();
    for (const rule of records || []) {
      const category = rule.category || 'General';
      if (!map.has(category)) map.set(category, []);
      map.get(category).push(rule);
    }
    return [...map.entries()];
  }, [records]);

  return (
    <div>
      <PageHeader
        eyebrow="Company"
        title="Rules & Policies"
        subtitle="Active company rules maintained by the admin. This view is read-only."
      />
      <Alert>{error}</Alert>
      {!records ? (
        <Spinner />
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <ScrollText size={24} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm text-slate-400">No active rules have been published yet.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([category, rules]) => (
            <section key={category}>
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">{category}</h2>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                {rules.map((rule) => (
                  <article key={rule._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
                        <ScrollText size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-slate-900">{rule.name}</h3>
                        {rule.code && <p className="mt-0.5 text-xs text-slate-400">{rule.code}</p>}
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{rule.description}</p>
                    {rule.effectiveDate && (
                      <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400">
                        <CalendarDays size={13} /> Effective {prettyDate(rule.effectiveDate)}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
