import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { cardCls, PrimaryBtn, GhostBtn } from "../seo/seoUi";
import { inputCls, btnCls } from "./resourceUi";
import { TableSkeleton } from "./Skeleton";
import { resourceApi, apiError } from "./resourceApi";

// Admin only: who approves each department's requests, and extra categories
const ResourceSettings = ({ onSaved }) => {
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    resourceApi.settings()
      .then((r) => setData({ ...r.data, categoryText: r.data.customCategories.join("\n") }))
      .catch((e) => toast.error(apiError(e)));
  }, []);

  if (!data) return <TableSkeleton rows={4} />;

  const rows = data.departmentManagers;
  const setRows = (next) => { setDirty(true); setData((d) => ({ ...d, departmentManagers: next })); };
  const setRow = (i, key, value) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  const approvers = data.financeApprovers;
  const setApprovers = (next) => { setDirty(true); setData((d) => ({ ...d, financeApprovers: next })); };
  const setApprover = (i, key, value) => setApprovers(approvers.map((a, j) => (j === i ? { ...a, [key]: value } : a)));

  const save = async () => {
    setSaving(true);
    try {
      await resourceApi.saveSettings({
        departmentManagers: rows,
        allowSelfApproval: data.allowSelfApproval,
        monthlyBudget: data.monthlyBudget,
        financeApprovers: data.financeApprovers,
        customCategories: data.categoryText.split("\n"),
      });
      toast.success("Settings saved");
      setDirty(false);
      onSaved();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 max-w-4xl">
      <section className={`${cardCls} p-3 space-y-2`}>
        <h2 className="font-bold text-slate-900 dark:text-white">Department managers</h2>
        <p className="text-sm text-slate-500">Requests from a department go to its manager. Departments without one go to the admins.</p>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2">
            <select className={inputCls} value={r.department} onChange={(e) => setRow(i, "department", e.target.value)}>
              <option value="">Department</option>
              {data.departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select className={inputCls} value={r.location} onChange={(e) => setRow(i, "location", e.target.value)}>
              <option value="">All locations</option>
              {data.locations.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <select className={inputCls} value={r.manager} onChange={(e) => setRow(i, "manager", e.target.value)}>
              <option value="">Manager</option>
              {data.users.map((u) => <option key={u._id} value={u._id}>{u.name}{u.department ? ` (${u.department})` : ""}</option>)}
            </select>
            <GhostBtn className={btnCls} type="button" aria-label="Remove row" onClick={() => setRows(rows.filter((_, j) => j !== i))}><FiTrash2 /></GhostBtn>
          </div>
        ))}
        <GhostBtn className={btnCls} type="button" onClick={() => setRows([...rows, { department: "", location: "", manager: "" }])}>
          <FiPlus className="inline mr-1" />Add manager
        </GhostBtn>
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <input type="checkbox" checked={data.allowSelfApproval} onChange={(e) => { setDirty(true); setData((d) => ({ ...d, allowSelfApproval: e.target.checked })); }} />
          Allow managers to approve their own requests
        </label>
        {dirty && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 p-2">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 mr-auto">Changes are not saved yet.</span>
            <PrimaryBtn className={btnCls} type="button" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</PrimaryBtn>
          </div>
        )}
      </section>

      <section className={`${cardCls} p-3 space-y-2`}>
        <h2 className="font-bold text-slate-900 dark:text-white">Finance approvers</h2>
        <p className="text-sm text-slate-500">Admins can approve any amount. Add others here with the most they may approve; leave the limit blank for no limit.</p>
        {approvers.map((a, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
            <select aria-label="Approver" className={inputCls} value={a.user} onChange={(e) => setApprover(i, "user", e.target.value)}>
              <option value="">Person</option>
              {data.users.map((u) => <option key={u._id} value={u._id}>{u.name}{u.department ? ` (${u.department})` : ""}</option>)}
            </select>
            <input aria-label="Limit in rupees" className={inputCls} type="number" min="0" placeholder="Limit (₹)" value={a.limit} onChange={(e) => setApprover(i, "limit", e.target.value)} />
            <GhostBtn className={btnCls} type="button" aria-label="Remove approver" onClick={() => setApprovers(approvers.filter((_, j) => j !== i))}><FiTrash2 /></GhostBtn>
          </div>
        ))}
        <GhostBtn className={btnCls} type="button" onClick={() => setApprovers([...approvers, { user: "", limit: "" }])}><FiPlus className="inline mr-1" />Add approver</GhostBtn>
      </section>

      <section className={`${cardCls} p-3 space-y-2`}>
        <h2 className="font-bold text-slate-900 dark:text-white">Extra categories</h2>
        <p className="text-sm text-slate-500">One per line, added after the built-in categories.</p>
        <textarea className={inputCls} rows={4} value={data.categoryText} onChange={(e) => setData((d) => ({ ...d, categoryText: e.target.value }))} />
      </section>

      <section className={`${cardCls} p-3 space-y-2`}>
        <h2 className="font-bold text-slate-900 dark:text-white">Monthly budget (₹)</h2>
        <p className="text-sm text-slate-500">Company-wide. All Requests compares each month&apos;s fund need with it. Leave blank if not decided.</p>
        <input className={inputCls} type="number" min="0" value={data.monthlyBudget} onChange={(e) => setData((d) => ({ ...d, monthlyBudget: e.target.value }))} />
      </section>

      <PrimaryBtn className={btnCls} type="button" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save settings"}</PrimaryBtn>
    </div>
  );
};

export default ResourceSettings;
