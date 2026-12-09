import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { seoApi, apiError } from "./seoApi";
import { Badge, Drawer, Field, GhostBtn, PrimaryBtn, inputCls } from "./seoUi";

const MODE = { instant: ["Instant", "blue"], scheduled: ["Daily check", "violet"], both: ["Instant + daily", "green"] };

const Toggle = ({ on, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-slate-300 dark:bg-white/20"}`}
  >
    <span className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
  </button>
);

const NUM_FIELDS = [
  ["dueSoonDays", "Deadline reminder (days ahead)", "Remind about work due today or within this many days. 0 = only on the due date.", 0, 7],
  ["runHour", "Daily check runs after (IST hour)", "The check runs once per working day, after this hour.", 0, 23],
  ["awaitingReviewHours", "Verification reminder after (hours)", "Waiting tasks are listed for leads once they have waited this long.", 0, 168],
  ["declinePct", "Performance decline threshold (%)", "Organic clicks / sessions dropping by this much or more triggers an alert.", 5, 90],
];

const NotificationSettingsDrawer = ({ open, onClose }) => {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setPreview(null);
    seoApi.notificationSettings().then((r) => { if (live) { setData(r.data); setForm(r.data.settings); } }).catch((e) => { if (live) { toast.error(apiError(e)); onClose(); } });
    return () => { live = false; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    try {
      const r = await seoApi.saveNotificationSettings({
        events: form.events,
        dueSoonDays: form.dueSoonDays,
        runHour: form.runHour,
        awaitingReviewHours: form.awaitingReviewHours,
        declinePct: form.declinePct,
      });
      setData((d) => ({ ...d, settings: r.data.settings }));
      setForm(r.data.settings);
      toast.success("Notification settings saved");
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const dryRun = async () => {
    setRunning(true);
    try {
      const r = await seoApi.runNotifications(true);
      setPreview(r.data);
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setRunning(false);
    }
  };

  const last = data?.settings?.lastRunSummary;
  const lastTotal = last?.events ? Object.values(last.events).reduce((a, e) => a + (e.notifications || 0), 0) : null;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Notification settings"
      subtitle="Which SEO alerts are sent, and how the daily check behaves. Each alert is sent once — never repeated until something new happens."
      footer={<><GhostBtn onClick={onClose}>Close</GhostBtn><PrimaryBtn onClick={save} disabled={saving || !form}>{saving ? "Saving…" : "Save settings"}</PrimaryBtn></>}
    >
      {!form ? (
        <div className="py-10 text-center text-sm text-slate-400">Loading…</div>
      ) : (
        <div className="space-y-6">
          <section className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">Alerts</h3>
            {data.catalogue.map((e) => (
              <div key={e.key} className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-white/5">
                <div className="min-w-0">
                  <div className="text-sm text-slate-800 dark:text-slate-100">{e.label}</div>
                  <Badge tone={MODE[e.mode][1]}>{MODE[e.mode][0]}</Badge>
                </div>
                <Toggle on={form.events[e.key] !== false} label={e.label} onChange={(v) => setForm((f) => ({ ...f, events: { ...f.events, [e.key]: v } }))} />
              </div>
            ))}
            <p className="text-xs text-slate-400 pt-1">Switching an alert off stops new notifications of that kind; nothing already sent is removed.</p>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Daily check</h3>
            <div className="grid grid-cols-2 gap-3">
              {NUM_FIELDS.map(([k, label, hint, min, max]) => (
                <Field key={k} label={label} hint={hint}>
                  <input type="number" min={min} max={max} className={inputCls} value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value === "" ? "" : Number(e.target.value) }))} />
                </Field>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {data.settings.lastRunAt
                ? `Last daily check: ${new Date(data.settings.lastRunAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} — ${lastTotal} notification(s) sent.`
                : "The daily check has not run yet. It runs on working days, once the hour above has passed."}
            </p>
          </section>

          {data.canRun && (
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Preview</h3>
              <p className="text-xs text-slate-500">See what the daily check would send right now. A preview sends nothing and does not use up any alert.</p>
              <GhostBtn onClick={dryRun} disabled={running}>{running ? "Checking…" : "Preview daily check"}</GhostBtn>
              {preview && (
                <div className="rounded-lg border border-slate-200 dark:border-white/10 p-3 space-y-2 text-xs">
                  {Object.keys(preview.events).length === 0 ? (
                    <div className="text-slate-500">Nothing new to send right now.</div>
                  ) : (
                    <>
                      <div className="font-semibold text-slate-700 dark:text-slate-200">
                        {Object.entries(preview.events).map(([k, v]) => `${data.catalogue.find((c) => c.key === k)?.label || k}: ${v.notifications}`).join(" · ")}
                      </div>
                      <ul className="space-y-1 text-slate-500 max-h-56 overflow-y-auto">
                        {(preview.preview || []).map((p, i) => <li key={i}>• {p.message}</li>)}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
};

export default NotificationSettingsDrawer;
