import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { Alert, Avatar, Badge, PageHeader, Spinner, inputClass } from '../../components/ui';
import { inr } from '../../lib/format';

export default function ManagerTeam() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  async function load(query = search) {
    try {
      const data = await api(`/employees?search=${encodeURIComponent(query)}`);
      setEmployees(data.employees);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load('');
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="My Team"
        subtitle="Employees who report to you. Profile changes are handled by the admin."
      />
      <Alert>{error}</Alert>
      <input
        className={`${inputClass} max-w-md`}
        placeholder="Search name, email, ID, designation"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          load(event.target.value);
        }}
      />
      {!employees ? (
        <Spinner />
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {employees.map((employee) => (
            <article
              key={employee._id}
              onClick={() => navigate(`/manager/team/${employee._id}`)}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-300 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <Avatar name={employee.name} src={employee.profilePhoto} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{employee.name}</p>
                  <p className="text-xs text-slate-400">{employee.employeeId} · {employee.email}</p>
                </div>
                <Badge value={employee.status} />
              </div>
              <p className="mt-4 text-xs font-semibold tracking-wide text-teal-700">{employee.designation}</p>
              <p className="text-sm text-slate-500">{employee.department} · {employee.branch}</p>
              <p className="mt-1 text-sm text-slate-500">{employee.phone || 'No phone on file'}</p>
              <p className="mt-3 text-xl font-semibold">{inr(employee.balance)}</p>
              <p className="text-xs text-slate-400">Balance</p>
            </article>
          ))}
          {employees.length === 0 && (
            <p className="text-sm text-slate-400">No employees are assigned to you yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
