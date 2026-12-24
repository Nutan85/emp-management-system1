import { Link, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { moduleForPath, usePermissions } from '../lib/permissions';

export default function ModuleGate({ children }) {
  const { can } = usePermissions();
  const location = useLocation();
  const module = moduleForPath(location.pathname);

  if (can(module)) return children;

  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
        <ShieldAlert size={22} />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">Access restricted</h2>
      <p className="mt-1 text-sm text-slate-500">
        Your administrator has not granted you access to this module. Contact them if you believe this is a mistake.
      </p>
      <Link
        to={location.pathname.split('/').slice(0, 2).join('/') || '/'}
        className="mt-5 inline-block rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
      >
        Back to overview
      </Link>
    </div>
  );
}
