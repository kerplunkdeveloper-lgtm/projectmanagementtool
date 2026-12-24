import React, { useState } from "react";
import toast from "react-hot-toast";
import { LuUsers } from "react-icons/lu";
import { Card, Field, inputCls, PrimaryBtn, GhostBtn, Empty, Badge, tableWrap, th, td } from "../seo/seoUi";
import { invoiceApi, apiError, useLoad } from "./invoiceApi";
import { Modal, selectCls } from "./InvoiceUi";

// Business settings > Team: staff logins that work inside this invoicing account with a limited role
const Team = () => {
  const { data, reload } = useLoad(() => invoiceApi.staff(), []);
  const { data: rolesRes } = useLoad(() => invoiceApi.staffRoles(), []);
  const roles = rolesRes?.data || [];
  const [dlg, setDlg] = useState(null); // { mode: "add" | "edit" | "password", row? }
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const list = data?.data || [];
  const aboutOf = (k) => roles.find((r) => r.key === k)?.about || "";

  const open = (mode, row) => { setDlg({ mode, row }); setForm(mode === "add" ? { name: "", email: "", password: "", invoiceRole: "sales" } : mode === "edit" ? { name: row.name, invoiceRole: row.invoiceRole } : { password: "" }); };
  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); toast.success(ok); setDlg(null); reload(); } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  };
  const remove = (row) => { if (window.confirm(`Remove ${row.name}? They will not be able to sign in. Documents they created stay.`)) run(() => invoiceApi.removeStaff(row._id), "Staff member removed"); };

  const submit = () => {
    if (dlg.mode === "add") return run(() => invoiceApi.addStaff(form), "Staff member added");
    if (dlg.mode === "edit") return run(() => invoiceApi.updateStaff(dlg.row._id, form), "Saved");
    return run(() => invoiceApi.staffPassword(dlg.row._id, form.password), "Password changed");
  };

  return (
    <div className="space-y-4">
      <Card title="Team" subtitle="Give your accountant, sales team or manager their own sign-in. They see this account's data, with limited rights." icon={LuUsers}
        action={<PrimaryBtn type="button" onClick={() => open("add")}>Add staff</PrimaryBtn>} padded={false}>
        {list.length === 0 ? <div className="p-4"><Empty compact>No staff yet. You are the only person who can sign in to this account.</Empty></div> : (
          <div className={tableWrap}><table className="w-full"><thead><tr><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Role</th><th className={th}>Status</th><th className={th} /></tr></thead>
            <tbody>{list.map((s) => (
              <tr key={s._id}>
                <td className={`${td} font-semibold`}>{s.name}</td><td className={td}>{s.email}</td>
                <td className={td}>{roles.find((r) => r.key === s.invoiceRole)?.label || s.invoiceRole}</td>
                <td className={td}><Badge value={s.active ? "Active" : "Disabled"} tone={s.active ? "green" : "slate"} /></td>
                <td className={`${td} text-right whitespace-nowrap space-x-1`}>
                  <GhostBtn type="button" onClick={() => open("edit", s)}>Edit</GhostBtn>
                  <GhostBtn type="button" onClick={() => open("password", s)}>Password</GhostBtn>
                  <GhostBtn type="button" disabled={busy} onClick={() => run(() => invoiceApi.updateStaff(s._id, { active: !s.active }), s.active ? "Sign-in disabled" : "Sign-in enabled")}>{s.active ? "Disable" : "Enable"}</GhostBtn>
                  <GhostBtn type="button" onClick={() => remove(s)}>Remove</GhostBtn>
                </td>
              </tr>))}</tbody></table></div>
        )}
      </Card>

      <Card title="What each role can do">
        <dl className="grid md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div><dt className="font-semibold">Owner (you)</dt><dd className="text-slate-500">Everything, including team, settings and connections.</dd></div>
          {roles.map((r) => <div key={r.key}><dt className="font-semibold">{r.label}</dt><dd className="text-slate-500">{r.about}</dd></div>)}
        </dl>
        <p className="text-xs text-slate-500 mt-3">Staff sign in on the normal login page with their own email and password. Their name is recorded in the activity of every document they touch.</p>
      </Card>

      <Modal open={!!dlg} onClose={() => setDlg(null)} title={dlg?.mode === "add" ? "Add staff" : dlg?.mode === "edit" ? `Edit ${dlg?.row?.name}` : `New password for ${dlg?.row?.name}`}
        footer={<><GhostBtn type="button" onClick={() => setDlg(null)}>Cancel</GhostBtn><PrimaryBtn type="button" disabled={busy} onClick={submit}>{dlg?.mode === "add" ? "Add" : "Save"}</PrimaryBtn></>}>
        {dlg && dlg.mode !== "password" && (
          <div className="space-y-3">
            <Field label="Name" required><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {dlg.mode === "add" && <Field label="Email" required><input type="email" autoComplete="off" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>}
            <Field label="Role" required hint={aboutOf(form.invoiceRole)}><select className={selectCls} value={form.invoiceRole} onChange={(e) => setForm({ ...form, invoiceRole: e.target.value })}>{roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
            {dlg.mode === "add" && <Field label="Password" required hint="At least 8 characters. Share it with them safely."><input type="password" autoComplete="new-password" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
          </div>
        )}
        {dlg?.mode === "password" && <Field label="New password" required hint="At least 8 characters."><input type="password" autoComplete="new-password" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
      </Modal>
    </div>
  );
};

export default Team;
