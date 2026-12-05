import React, { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiX,
  FiPhone,
  FiBell,
  FiCheck,
  FiCheckCircle,
  FiTrash2,
} from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import CustomSelect from "./CustomSelect";
import { getLeads } from "../../../services/leadService";
import {
  createFollowUp,
  updateFollowUp,
  completeFollowUp,
  deleteFollowUp,
} from "../../../services/followUpService";
import {
  TYPES,
  OUTCOMES,
  REMINDERS,
  inputCls,
  avatarGradient,
  initials,
  toLocalInput,
  defaultSchedule,
  fmtDate,
  fmtTime,
  leadCompany,
  leadPhone,
  digits,
  errMsg,
  Field,
  Modal,
  Btn,
} from "../followUpShared";

const EMPTY_FORM = {
  lead: "",
  type: "Call",
  scheduledAt: "",
  assignedTo: "",
  purpose: "",
  notes: "",
  reminder: "",
  nextFollowUpAt: "",
};

/* ───────────── Add / Edit drawer ───────────── */

export const FollowUpDrawer = ({ mode, item, userOptions, defaultAssignee, onClose, onSaved }) => {
  const isEdit = mode === "edit";
  const [form, setForm] = useState(() =>
    isEdit
      ? {
          lead: item.lead?._id || "",
          type: item.type,
          scheduledAt: toLocalInput(item.scheduledAt),
          assignedTo: item.assignedTo?._id || "",
          purpose: item.purpose || "",
          notes: item.notes || "",
          reminder:
            item.reminderMinutes === null || item.reminderMinutes === undefined
              ? ""
              : String(item.reminderMinutes),
          nextFollowUpAt: toLocalInput(item.nextFollowUpAt),
        }
      : { ...EMPTY_FORM, scheduledAt: defaultSchedule(), assignedTo: defaultAssignee || "" }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [selectedLead, setSelectedLead] = useState(isEdit ? item.lead : null);
  const [leadResults, setLeadResults] = useState([]);
  const [leadLoading, setLeadLoading] = useState(false);
  const timerRef = useRef(null);
  const reqRef = useRef(0);

  const searchLeads = (q) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      const id = ++reqRef.current;
      setLeadLoading(true);
      try {
        const res = await getLeads({ search: q || "", limit: 20, page: 1 });
        if (id === reqRef.current) setLeadResults(res.data || []);
      } catch {
        if (id === reqRef.current) setLeadResults([]);
      } finally {
        if (id === reqRef.current) setLeadLoading(false);
      }
    }, 250);
  };

  useEffect(() => {
    searchLeads("");
    return () => clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !saving && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const leadOptions = useMemo(() => {
    const map = new Map();
    if (selectedLead?._id) map.set(selectedLead._id, selectedLead);
    leadResults.forEach((l) => map.set(l._id, l));
    return [...map.values()].map((l) => ({
      value: l._id,
      label: l.name,
      sub: [leadPhone(l), leadCompany(l)].filter(Boolean).join(" · "),
    }));
  }, [leadResults, selectedLead]);

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const pickLead = (id) => {
    const found =
      leadResults.find((l) => l._id === id) || (selectedLead?._id === id ? selectedLead : null);
    setSelectedLead(found);
    set("lead", id);
  };

  const validate = () => {
    const e = {};
    if (!form.lead) e.lead = "Select a lead";
    if (!form.type) e.type = "Choose a type";
    if (!form.scheduledAt) e.scheduledAt = "Pick a date and time";
    if (!form.assignedTo) e.assignedTo = "Assign to a team member";
    if (!form.purpose.trim()) e.purpose = "Add a short purpose";
    if (
      form.nextFollowUpAt &&
      form.scheduledAt &&
      new Date(form.nextFollowUpAt) <= new Date(form.scheduledAt)
    ) {
      e.nextFollowUpAt = "Must be after the scheduled time";
    }
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error("Please fill in the required fields");
      return;
    }
    const payload = {
      lead: form.lead,
      type: form.type,
      scheduledAt: new Date(form.scheduledAt).toISOString(),
      assignedTo: form.assignedTo,
      purpose: form.purpose.trim(),
      notes: form.notes.trim(),
      reminderMinutes: form.reminder === "" ? null : Number(form.reminder),
      nextFollowUpAt: form.nextFollowUpAt ? new Date(form.nextFollowUpAt).toISOString() : null,
    };
    setSaving(true);
    try {
      if (isEdit) {
        await updateFollowUp(item._id, payload);
        toast.success("Follow-up updated");
      } else {
        await createFollowUp(payload);
        toast.success("Follow-up scheduled");
      }
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, "Failed to save follow-up"));
    } finally {
      setSaving(false);
    }
  };

  const lead = selectedLead;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <form
        onSubmit={submit}
        noValidate
        className="w-full max-w-md h-full flex flex-col bg-white dark:bg-[#181818] border-l border-slate-200 dark:border-white/10 shadow-2xl"
      >
        <div className="flex items-start justify-between px-5 py-4 border-b border-slate-100 dark:border-white/10 bg-gradient-to-r from-emerald-50/70 to-transparent dark:from-emerald-500/[0.07]">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isEdit ? "Edit Follow-up" : "Add Follow-up"}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Linked to an existing lead — no duplicate leads are created.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <Field label="Lead" required error={errors.lead}>
            <CustomSelect
              searchable
              onSearch={searchLeads}
              invalid={!!errors.lead}
              value={form.lead}
              onChange={pickLead}
              placeholder="Search and select a lead"
              emptyText={leadLoading ? "Searching…" : "No leads found"}
              options={leadOptions}
            />
          </Field>

          {lead && (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-full bg-gradient-to-br ${avatarGradient(
                    lead.name
                  )} text-white text-xs font-bold flex items-center justify-center`}
                >
                  {initials(lead.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {lead.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {[leadCompany(lead), lead.status && `Status: ${lead.status}`]
                      .filter(Boolean)
                      .join(" · ") || "No company"}
                  </p>
                </div>
                <div className="flex gap-1">
                  <a
                    href={`tel:+${digits(lead)}`}
                    title="Call"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white dark:hover:bg-white/10"
                  >
                    <FiPhone className="w-4 h-4" />
                  </a>
                  <a
                    href={`https://wa.me/${digits(lead)}`}
                    target="_blank"
                    rel="noreferrer"
                    title="WhatsApp"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-white dark:hover:bg-white/10"
                  >
                    <FaWhatsapp className="w-4 h-4" />
                  </a>
                </div>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-white dark:bg-white/5 px-2.5 py-1.5">
                  <p className="text-slate-400">Phone</p>
                  <p className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {leadPhone(lead) || "—"}
                  </p>
                </div>
                <div className="rounded-lg bg-white dark:bg-white/5 px-2.5 py-1.5 min-w-0">
                  <p className="text-slate-400">Location</p>
                  <p className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {lead.location || "—"}
                  </p>
                </div>
                {lead.interest && (
                  <div className="col-span-2 rounded-lg bg-white dark:bg-white/5 px-2.5 py-1.5">
                    <p className="text-slate-400">Requirements</p>
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {lead.interest}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <Field label="Follow-up type" required error={errors.type}>
            <div className="grid grid-cols-5 gap-1.5">
              {TYPES.map((t) => {
                const Icon = t.icon;
                const on = form.type === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => set("type", t.value)}
                    className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                      on
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-4 ring-emerald-500/10 dark:bg-emerald-500/10 dark:text-emerald-300"
                        : "border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {t.value}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Scheduled date & time" required error={errors.scheduledAt}>
              <input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => set("scheduledAt", e.target.value)}
                className={`${inputCls} ${errors.scheduledAt ? "!border-rose-400" : ""}`}
              />
            </Field>
            <Field label="Assigned to" required error={errors.assignedTo}>
              <CustomSelect
                searchable
                invalid={!!errors.assignedTo}
                value={form.assignedTo}
                onChange={(v) => set("assignedTo", v)}
                placeholder="Select member"
                options={userOptions}
              />
            </Field>
          </div>

          <Field label="Purpose" required error={errors.purpose}>
            <input
              value={form.purpose}
              onChange={(e) => set("purpose", e.target.value)}
              placeholder="e.g. Share proposal and pricing"
              maxLength={300}
              className={`${inputCls} ${errors.purpose ? "!border-rose-400" : ""}`}
            />
          </Field>

          <Field label="Notes">
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Talking points, context… (optional)"
              className={`${inputCls} resize-none`}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Reminder">
              <CustomSelect
                icon={FiBell}
                value={form.reminder}
                onChange={(v) => set("reminder", v)}
                options={REMINDERS}
              />
            </Field>
            <Field
              label="Next follow-up"
              error={errors.nextFollowUpAt}
              hint="Optional — scheduled when you complete this one"
            >
              <input
                type="datetime-local"
                value={form.nextFollowUpAt}
                onChange={(e) => set("nextFollowUpAt", e.target.value)}
                className={`${inputCls} ${errors.nextFollowUpAt ? "!border-rose-400" : ""}`}
              />
            </Field>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-100 dark:border-white/10">
          <Btn variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Btn>
          <Btn type="submit" disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Follow-up"}
          </Btn>
        </div>
      </form>
    </div>
  );
};

/* ───────────── Complete modal ───────────── */

export const CompleteModal = ({ item, onClose, onDone }) => {
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState(item.outcomeNotes || "");
  const [next, setNext] = useState(toLocalInput(item.nextFollowUpAt));
  const [syncLead, setSyncLead] = useState(true);
  const [saving, setSaving] = useState(false);
  const [outcomeErr, setOutcomeErr] = useState("");
  const [nextErr, setNextErr] = useState("");

  // Lead status this outcome moves the lead to (pipeline stage follows on the server)
  const leadImpact =
    { Converted: "Won", "Not interested": "Not required", "No response": "No Response" }[outcome] || "";

  const submit = async () => {
    let bad = false;
    if (!outcome) {
      setOutcomeErr("Please choose an outcome");
      bad = true;
    }
    if (next && new Date(next) <= new Date()) {
      setNextErr("Next follow-up must be in the future");
      bad = true;
    }
    if (bad) {
      toast.error("Please fix the highlighted fields");
      return;
    }
    setSaving(true);
    try {
      const res = await completeFollowUp(item._id, {
        outcome,
        outcomeNotes: notes.trim(),
        nextFollowUpAt: next ? new Date(next).toISOString() : null,
        updateLeadStatus: !!leadImpact && syncLead,
      });
      toast.success(
        res.nextFollowUp ? "Completed — next follow-up scheduled" : "Follow-up completed"
      );
      onDone();
    } catch (e) {
      toast.error(errMsg(e, "Failed to complete follow-up"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Complete follow-up"
      subtitle={`${item.lead?.name || "Lead"} · ${item.type} · ${item.purpose}`}
      onClose={() => !saving && onClose()}
      maxW="max-w-lg"
    >
      <div className="p-5 space-y-4">
        <Field label="Outcome" required error={outcomeErr}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {OUTCOMES.map((o) => {
              const on = outcome === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    setOutcome(o.value);
                    setOutcomeErr("");
                  }}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition-all cursor-pointer ${
                    on
                      ? `${o.cls} ring-4 ring-emerald-500/10`
                      : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${o.dot}`} />
                  <span className="flex-1">{o.value}</span>
                  {on && <FiCheck className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Outcome notes">
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What was discussed? (optional)"
            className={`${inputCls} resize-none`}
          />
        </Field>

        <Field
          label="Next follow-up date"
          error={nextErr}
          hint="Optional — schedules a new follow-up for the same lead and assignee"
        >
          <input
            type="datetime-local"
            value={next}
            onChange={(e) => {
              setNext(e.target.value);
              setNextErr("");
            }}
            className={`${inputCls} ${nextErr ? "!border-rose-400" : ""}`}
          />
        </Field>

        {leadImpact && (
          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={syncLead}
              onChange={(e) => setSyncLead(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              Also mark the lead as <b className="text-slate-800 dark:text-white">{leadImpact}</b>
            </span>
          </label>
        )}
      </div>
      <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-100 dark:border-white/10">
        <Btn variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Btn>
        <Btn onClick={submit} disabled={saving}>
          <FiCheckCircle className="w-4 h-4" /> {saving ? "Saving…" : "Mark Complete"}
        </Btn>
      </div>
    </Modal>
  );
};

/* ───────────── Reschedule modal ───────────── */

const atTen = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(10, 0, 0, 0);
  return d;
};

export const RescheduleModal = ({ item, onClose, onDone }) => {
  const [value, setValue] = useState(toLocalInput(item.scheduledAt));
  const [saving, setSaving] = useState(false);

  const chips = [
    { label: "+1 hour", get: () => new Date(Date.now() + 3600000) },
    { label: "Tomorrow 10 AM", get: () => atTen(1) },
    { label: "In 3 days", get: () => atTen(3) },
    { label: "Next week", get: () => atTen(7) },
  ];

  const submit = async () => {
    if (!value) {
      toast.error("Pick a date and time");
      return;
    }
    setSaving(true);
    try {
      await updateFollowUp(item._id, { scheduledAt: new Date(value).toISOString() });
      toast.success("Follow-up rescheduled");
      onDone();
    } catch (e) {
      toast.error(errMsg(e, "Failed to reschedule"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Reschedule"
      subtitle={`${item.lead?.name || "Lead"} · currently ${fmtDate(item.scheduledAt)}, ${fmtTime(
        item.scheduledAt
      )}`}
      onClose={() => !saving && onClose()}
    >
      <div className="p-5 space-y-4">
        <Field label="New date & time" required>
          <input
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={inputCls}
          />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => setValue(toLocalInput(c.get()))}
              className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 transition-colors cursor-pointer"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-100 dark:border-white/10">
        <Btn variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Btn>
        <Btn onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Reschedule"}
        </Btn>
      </div>
    </Modal>
  );
};

/* ───────────── Delete modal ───────────── */

export const DeleteModal = ({ item, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await deleteFollowUp(item._id);
      toast.success("Follow-up deleted");
      onDone();
    } catch (e) {
      toast.error(errMsg(e, "Failed to delete follow-up"));
      setBusy(false);
    }
  };
  return (
    <Modal title="Delete follow-up?" onClose={() => !busy && onClose()} maxW="max-w-sm">
      <div className="p-5 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
            <FiTrash2 className="w-4 h-4" />
          </div>
          <p className="leading-relaxed">
            This permanently removes the <b>{item.type}</b> follow-up for{" "}
            <b>{item.lead?.name || "this lead"}</b> ({fmtDate(item.scheduledAt)}). The lead itself is
            not affected.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-100 dark:border-white/10">
        <Btn variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Btn>
        <Btn variant="danger" onClick={confirm} disabled={busy}>
          {busy ? "Deleting…" : "Delete"}
        </Btn>
      </div>
    </Modal>
  );
};
