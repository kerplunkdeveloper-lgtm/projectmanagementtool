import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import OrganizationLogo from "../../components/common/OrganizationLogo";
import { Button, Field, Message, Panel, StatusPill, inputClass } from "./ui";
import { ROLES, formatDate, formatNumber, userState } from "./format";

const DETAILS = [
  ["name", "Company name"],
  ["ownerName", "Admin name"],
  ["phone", "Phone"],
  ["city", "City"],
];

const DetailsForm = ({ company, onSaved }) => {
  const [form, setForm] = useState(() => Object.fromEntries(DETAILS.map(([key]) => [key, company[key] || ""])));
  const [saving, setSaving] = useState(false);
  const changed = DETAILS.some(([key]) => form[key] !== (company[key] || ""));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await axiosInstance.put(`/superadmin/organizations/${company._id}`, form);
      toast.success("Company details saved");
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save the details");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {DETAILS.map(([key, label]) => (
          <Field key={key} label={label}>
            <input
              value={form[key]}
              required={key === "name"}
              maxLength={100}
              onChange={(e) => setForm((old) => ({ ...old, [key]: e.target.value }))}
              className={inputClass}
            />
          </Field>
        ))}
      </div>
      {changed && (
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </Button>
      )}
    </form>
  );
};

// Suspend or re-activate, asking once before suspending
const StatusAction = ({ company, onChanged }) => {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const suspended = company.status === "suspended";

  if (company.isDefault) {
    return <p className="text-xs text-slate-500">This is the platform owner's own company, so it cannot be suspended.</p>;
  }

  const change = async (status) => {
    setBusy(true);
    try {
      await axiosInstance.put(`/superadmin/organizations/${company._id}/status`, { status });
      toast.success(status === "active" ? "Company activated" : "Company suspended");
      setAsking(false);
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update the company");
    } finally {
      setBusy(false);
    }
  };

  if (suspended) {
    return (
      <Button onClick={() => change("active")} disabled={busy}>
        Activate company
      </Button>
    );
  }
  if (!asking) {
    return (
      <Button variant="dangerOutline" onClick={() => setAsking(true)}>
        Suspend company
      </Button>
    );
  }
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3">
      <p className="text-sm text-red-700">
        Suspend {company.name}? Its users are signed out and cannot sign in until you activate it again.
      </p>
      <div className="flex gap-2 mt-3">
        <Button variant="danger" onClick={() => change("suspended")} disabled={busy}>
          Yes, suspend
        </Button>
        <Button variant="secondary" onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

const CompanyDrawer = ({ id, onClose, onChanged }) => {
  const [company, setCompany] = useState(null);

  const load = useCallback(
    () =>
      axiosInstance
        .get(`/superadmin/organizations/${id}`)
        .then((res) => setCompany(res.data.data))
        .catch((err) => toast.error(err.response?.data?.message || "Could not load the company")),
    [id],
  );

  useEffect(() => {
    load();
  }, [load]);

  const refresh = () => {
    load();
    onChanged();
  };

  return (
    <Panel title="Company details" variant="drawer" onClose={onClose}>
      {!company ? (
        <Message>Loading...</Message>
      ) : (
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3">
            <OrganizationLogo url={company.logoUrl} name={company.name} className="w-14 h-14 text-base" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold text-slate-900 truncate">{company.name}</p>
              <p className="text-xs text-slate-500 truncate">{company.ownerEmail || "Platform owner"}</p>
              <p className="text-xs text-slate-500">Registered {formatDate(company.createdAt)}</p>
            </div>
            <StatusPill status={company.status} />
          </div>

          <dl className="grid grid-cols-4 gap-2 text-center">
            {[["Users", company.users], ["Projects", company.projects], ["Tasks", company.tasks], ["Clients", company.clients]].map(
              ([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 py-2.5">
                  <dd className="text-lg font-semibold text-slate-900">{formatNumber(value)}</dd>
                  <dt className="text-xs text-slate-500">{label}</dt>
                </div>
              ),
            )}
          </dl>
          <p className="text-xs text-slate-500 -mt-3">
            Last task update: {company.lastTaskAt ? formatDate(company.lastTaskAt) : "no tasks yet"}
          </p>

          <DetailsForm key={JSON.stringify(DETAILS.map(([key]) => company[key]))} company={company} onSaved={refresh} />

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">People ({company.people.length})</h3>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 max-h-72 overflow-y-auto">
              {company.people.map((person) => (
                <li key={person._id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900 truncate">{person.name}</span>
                    <span className="block text-xs text-slate-500 truncate">
                      {ROLES[person.role] || person.role} · {person.email}
                    </span>
                  </span>
                  {userState(person) !== "Active" && <StatusPill status={userState(person)} />}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <StatusAction company={company} onChanged={refresh} />
          </div>
        </div>
      )}
    </Panel>
  );
};

export default CompanyDrawer;
