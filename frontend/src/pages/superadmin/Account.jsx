import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiEye, FiEyeOff } from "react-icons/fi";
import axiosInstance from "../../services/axiosInstance";
import { Button, Card, Field, Message, PageHeader, inputClass } from "./ui";
import { formatUptime } from "./format";

const empty = { currentPassword: "", newPassword: "", confirm: "" };

const PasswordForm = ({ email }) => {
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));
  const mismatch = form.confirm && form.confirm !== form.newPassword;

  const submit = async (event) => {
    event.preventDefault();
    if (mismatch) return;
    setSaving(true);
    try {
      await axiosInstance.put("/superadmin/password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      toast.success("Password changed");
      setForm(empty);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not change the password");
    } finally {
      setSaving(false);
    }
  };

  const type = show ? "text" : "password";
  return (
    <form onSubmit={submit} className="px-5 pb-5 space-y-3">
      {/* Lets the browser's password manager save the new password against the right account */}
      <input type="email" autoComplete="username" value={email} readOnly className="hidden" />
      <Field label="Current password">
        <input type={type} autoComplete="current-password" required value={form.currentPassword} onChange={set("currentPassword")} className={inputClass} />
      </Field>
      <Field label="New password" hint="At least 10 characters. Your browser can suggest a strong one.">
        <input type={type} autoComplete="new-password" required minLength={10} value={form.newPassword} onChange={set("newPassword")} className={inputClass} />
      </Field>
      <Field label="Repeat new password" hint={mismatch ? <span className="text-red-600">The two passwords do not match</span> : null}>
        <input type={type} autoComplete="new-password" required value={form.confirm} onChange={set("confirm")} className={inputClass} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShow((value) => !value)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 cursor-pointer"
        >
          {show ? <FiEyeOff size={14} /> : <FiEye size={14} />} {show ? "Hide" : "Show"} passwords
        </button>
        <Button type="submit" disabled={saving || Boolean(mismatch)}>
          {saving ? "Saving..." : "Change password"}
        </Button>
      </div>
    </form>
  );
};

const PlatformStatus = () => {
  const [system, setSystem] = useState(null);

  useEffect(() => {
    axiosInstance
      .get("/superadmin/system")
      .then((res) => setSystem(res.data.data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load the server status"));
  }, []);

  if (!system) return <Message>Loading...</Message>;

  const health = (ok, good, bad) => (
    <span className={`font-semibold ${ok ? "text-emerald-700" : "text-red-600"}`}>{ok ? good : bad}</span>
  );
  const rows = [
    ["Database", health(system.database, "Connected", "Not connected")],
    ["File storage", health(system.fileStorage, "Configured", "Not configured")],
    ["Server running for", formatUptime(system.uptimeSeconds)],
    ["Environment", system.environment],
    ["Node.js", system.node],
    ["Server time", new Date(system.serverTime).toLocaleString("en-IN")],
  ];

  return (
    <dl className="px-5 pb-5 divide-y divide-slate-100 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 py-2.5">
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-slate-900 text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

const Account = ({ email }) => (
  <>
    <PageHeader title="Settings" subtitle="Your sign-in and the health of the platform" />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Card title="Change password" subtitle={email}>
        <PasswordForm email={email} />
      </Card>
      <Card title="Platform status">
        <PlatformStatus />
      </Card>
    </div>
  </>
);

export default Account;
