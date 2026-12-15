import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  FiAlertTriangle,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiExternalLink,
  FiLock,
  FiRefreshCw,
  FiSend,
  FiUnlock,
  FiUser,
} from "react-icons/fi";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { isHrLeadership } from "./dailyTask/hrDailyConfig";
import {
  PERIOD_API,
  PERIOD_TYPES,
  STATUS_STYLE,
  currentPeriodKey,
  daysBetween,
  formatDay,
  getTodayStr,
  itemStatus,
  periodLabel,
  shiftPeriod,
} from "./periodTask/hrPeriodConfig";

const field = "dws-field " +
  "px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131d31] text-[12px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-60";

const Skeleton = () => (
  <div className="space-y-2" aria-busy="true" aria-label="Loading">
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="skel h-20 rounded-2xl" style={{ opacity: 1 - i * 0.14 }} />
    ))}
  </div>
);

// Monthly & Quarterly HR checklist. Each responsibility gets a planned date, is ticked with completion
// evidence, and the whole period is submitted to the report with a reason for anything still pending.
const HrPeriodTask = () => {
  const user = useSelector((state) => state.auth?.user);
  const isLeadership = isHrLeadership(user);
  const today = getTodayStr();

  const [type, setType] = useState("monthly");
  const [periodKey, setPeriodKey] = useState(() => currentPeriodKey("monthly"));
  const [memberId, setMemberId] = useState("");
  const [summary, setSummary] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [openId, setOpenId] = useState("");
  const [drafts, setDrafts] = useState({}); // itemId -> { evidence, link }
  const [reasons, setReasons] = useState({});
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const nowKey = currentPeriodKey(type, today);
  const maxKey = shiftPeriod(type, nowKey, 1); // can plan one period ahead
  const userParams = isLeadership && memberId ? { userId: memberId } : {};

  const changeType = (t) => {
    if (t === type) return;
    setType(t);
    setPeriodKey(currentPeriodKey(t));
    setOpenId("");
  };

  // Leadership: HR member list with progress for this period
  const loadSummary = useCallback(async () => {
    if (!isLeadership) return;
    try {
      const res = await axiosInstance.get(`${PERIOD_API}/team-summary`, { params: { periodType: type, periodKey } });
      const list = res.data?.summary || [];
      setSummary(list);
      setMemberId((cur) => cur || list[0]?.user?._id || "");
    } catch {
      /* the picker just stays empty */
    }
  }, [isLeadership, type, periodKey]);

  const load = useCallback(async () => {
    if (isLeadership && !memberId) return; // wait for the member list
    setLoading(true);
    setError(false);
    try {
      const res = await axiosInstance.get(PERIOD_API, { params: { periodType: type, periodKey, ...userParams } });
      setData(res.data);
    } catch (err) {
      setError(true);
      toast.error(err?.response?.data?.message || "Failed to load the checklist");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, periodKey, memberId, isLeadership]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    setMissing([]);
    setReasons({});
    setNote("");
    setDrafts({});
    load();
  }, [load]);

  const checklist = data?.checklist;
  const items = useMemo(() => checklist?.items || [], [checklist]);
  const submitted = Boolean(checklist?.isSubmitted);
  const notStarted = checklist ? checklist.startDate > today : false;

  const stats = useMemo(() => {
    const overdue = items.filter((i) => !i.completed && i.plannedDate && i.plannedDate < today).length;
    return {
      done: checklist?.completedCount || 0,
      total: checklist?.totalCount || items.length,
      onTime: checklist?.onTimeCount || 0,
      late: checklist?.lateCount || 0,
      overdue,
      pending: items.filter((i) => !i.completed).length,
    };
  }, [checklist, items, today]);

  const act = async (method, path, body, itemId) => {
    setBusyId(itemId || "_");
    try {
      const res = await axiosInstance({
        method,
        url: `${PERIOD_API}/${path}`,
        data: { periodType: type, periodKey, ...userParams, ...body },
      });
      setData((d) => ({ ...d, checklist: res.data.checklist }));
      loadSummary();
      return res.data;
    } catch (err) {
      toast.error(err?.response?.data?.message || "Something went wrong");
      const ids = err?.response?.data?.missingItemIds;
      if (ids) setMissing(ids);
      return null;
    } finally {
      setBusyId("");
    }
  };

  const draftOf = (item) => drafts[item.itemId] || { evidence: item.evidence || "", link: item.evidenceLink || "" };
  const setDraft = (item, patch) => setDrafts((d) => ({ ...d, [item.itemId]: { ...draftOf(item), ...patch } }));

  const markDone = async (item) => {
    const d = draftOf(item);
    if (!d.evidence.trim() && !d.link.trim()) {
      toast.error("Add completion evidence (a note or a link) first");
      return;
    }
    const ok = await act("patch", "toggle-item", { itemId: item.itemId, completed: true, evidence: d.evidence, evidenceLink: d.link }, item.itemId);
    if (ok) {
      setOpenId("");
      toast.success(`"${item.responsibility}" marked done`);
    }
  };

  const undo = (item) => act("patch", "toggle-item", { itemId: item.itemId, completed: false }, item.itemId);

  const saveEvidence = async (item) => {
    const d = draftOf(item);
    const ok = await act("patch", "toggle-item", { itemId: item.itemId, completed: true, evidence: d.evidence, evidenceLink: d.link }, item.itemId);
    if (ok) {
      setOpenId("");
      toast.success("Evidence updated");
    }
  };

  const setPlanned = (item, plannedDate) => {
    if (!plannedDate || plannedDate === item.plannedDate) return;
    act("patch", "plan-date", { itemId: item.itemId, plannedDate }, item.itemId);
  };

  const submit = async () => {
    setSubmitting(true);
    const ok = await act("post", "submit", { pendingReasons: reasons, note });
    setSubmitting(false);
    if (ok) {
      setMissing([]);
      toast.success("Submitted to the report");
    }
  };

  const reopen = async () => {
    const ok = await act("post", "reopen", { userId: memberId });
    if (ok) toast.success("Reopened for editing");
  };

  const firstLoad = loading && !data;
  const pendingItems = items.filter((i) => !i.completed);
  const daysLeft = checklist ? daysBetween(today, checklist.endDate) : 0;
  const memberName = data?.user?.name || checklist?.userName;

  const [filter, setFilter] = useState("all");
  const counts = {
    all: items.length,
    pending: items.filter((i) => !i.completed).length,
    overdue: stats.overdue,
    done: items.filter((i) => i.completed).length,
  };
  const visible = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => {
      if (filter === "pending") return !item.completed;
      if (filter === "overdue") return !item.completed && item.plannedDate && item.plannedDate < today;
      if (filter === "done") return item.completed;
      return true;
    });
  const pct = checklist?.completionPercentage || 0;
  const R = 42;
  const C = 2 * Math.PI * R;

  return (
    <div className="p-3 sm:p-4 lg:p-5 max-w-6xl mx-auto space-y-3 sm:space-y-4">
      {/* ---------- Header ---------- */}
      <header className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c1220]">
        <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-indigo-500 via-violet-500 to-fuchsia-500" aria-hidden="true" />
        <div className="p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-xl bg-linear-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/25">
                <FiCalendar size={19} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">Monthly &amp; Quarterly HR Checklist</h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">Plan dates in advance, record evidence, then submit to the report.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div role="tablist" className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-[#111927] border border-slate-200/80 dark:border-white/10">
                {PERIOD_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={type === t.id}
                    onClick={() => changeType(t.id)}
                    className={`px-4 py-1.5 rounded-[10px] text-[12px] font-bold cursor-pointer transition-all ${
                      type === t.id ? "bg-white dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shadow-sm" : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={load} disabled={loading} aria-label="Refresh" className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-indigo-600 disabled:opacity-60 cursor-pointer">
                <FiRefreshCw size={14} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl bg-slate-50 dark:bg-white/5 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <button type="button" aria-label="Previous period" onClick={() => setPeriodKey((k) => shiftPeriod(type, k, -1))} className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer">
                <FiChevronLeft size={16} />
              </button>
              <span className="min-w-44 text-center text-[14px] font-black text-slate-900 dark:text-white">{periodLabel(type, periodKey)}</span>
              <button type="button" aria-label="Next period" disabled={periodKey >= maxKey} onClick={() => setPeriodKey((k) => shiftPeriod(type, k, 1))} className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer">
                <FiChevronRight size={16} />
              </button>
              {periodKey !== nowKey && (
                <button type="button" onClick={() => setPeriodKey(nowKey)} className="ml-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 cursor-pointer">
                  {type === "monthly" ? "This month" : "This quarter"}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {checklist && !submitted && !notStarted && (
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  daysLeft < 0 || daysLeft <= 3 ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300" : "bg-white dark:bg-white/10 text-slate-500 dark:text-slate-300"
                }`}>
                  <FiClock size={11} />
                  {daysLeft < 0 ? `Ended ${-daysLeft} day${-daysLeft > 1 ? "s" : ""} ago` : daysLeft === 0 ? "Ends today" : `${daysLeft} day${daysLeft > 1 ? "s" : ""} left`}
                </span>
              )}
              {notStarted && <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300">Starts {formatDay(checklist.startDate)} · plan dates now</span>}
              {isLeadership && summary.length > 0 && (
                <label className="inline-flex items-center gap-2">
                  <FiUser size={13} className="text-slate-400" />
                  <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className={field} aria-label="HR member">
                    {summary.map((s) => (
                      <option key={s.user._id} value={s.user._id}>
                        {s.user.name} · {s.completedCount}/{s.totalCount}{s.isSubmitted ? " ✓" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        </div>
      </header>

      {submitted && (
        <div className="flex items-center justify-between gap-3 flex-wrap rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-4 py-3">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-300">
            <FiLock size={14} />
            Submitted to the report{checklist.submittedByName ? ` by ${checklist.submittedByName}` : ""} · read-only
          </div>
          {isLeadership && (
            <button type="button" onClick={reopen} disabled={busyId === "_"} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 cursor-pointer">
              <FiUnlock size={12} /> Reopen
            </button>
          )}
        </div>
      )}

      {error && !data ? (
        <div className="p-10 text-center rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c1220]">
          <FiAlertTriangle size={22} className="mx-auto text-rose-500 mb-2" />
          <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">Couldn't load the checklist</p>
          <button type="button" onClick={load} className="mt-3 px-3.5 py-1.5 rounded-xl text-[12px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer">Retry</button>
        </div>
      ) : (
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] items-start">
          {/* ---------- Progress ---------- */}
          <aside className="order-1 lg:order-0 lg:col-start-2 lg:row-start-1 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c1220] p-4">
            {firstLoad ? (
              <div className="skel h-36 rounded-xl" />
            ) : (
              <div className="flex items-center gap-4">
                <div className="relative w-24 h-24 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle cx="50" cy="50" r={R} fill="none" strokeWidth="9" className="stroke-slate-100 dark:stroke-white/10" />
                    <circle
                      cx="50" cy="50" r={R} fill="none" strokeWidth="9" strokeLinecap="round"
                      strokeDasharray={C} strokeDashoffset={C - (C * pct) / 100}
                      className={`transition-all duration-700 ${pct === 100 ? "stroke-emerald-500" : "stroke-indigo-500"}`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-black tabular-nums text-slate-900 dark:text-white">{pct}%</span>
                    <span className="text-[10px] font-semibold text-slate-400">{stats.done}/{stats.total}</span>
                  </div>
                </div>
                <dl className="flex-1 grid grid-cols-2 gap-x-3 gap-y-2">
                  {[
                    ["On time", stats.onTime, "text-emerald-600 dark:text-emerald-400"],
                    ["Late", stats.late, "text-amber-600 dark:text-amber-400"],
                    ["Overdue", stats.overdue, "text-rose-600 dark:text-rose-400"],
                    ["Pending", stats.pending, "text-indigo-600 dark:text-indigo-400"],
                  ].map(([label, value, tone]) => (
                    <div key={label}>
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
                      <dd className={`text-lg font-black tabular-nums leading-tight ${tone}`}>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </aside>

          {/* ---------- Checklist ---------- */}
          <section className="order-2 lg:order-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 space-y-3 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                ["all", "All"],
                ["pending", "Pending"],
                ["overdue", "Overdue"],
                ["done", "Done"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold border cursor-pointer transition-colors ${
                    filter === id
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white dark:bg-[#0c1220] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-indigo-300"
                  }`}
                >
                  {label}
                  <span className={`px-1.5 rounded-full text-[10px] tabular-nums ${filter === id ? "bg-white/25" : "bg-slate-100 dark:bg-white/10 text-slate-500"}`}>{counts[id]}</span>
                </button>
              ))}
              {isLeadership && memberName && <span className="ml-auto text-[11.5px] font-semibold text-slate-500">{memberName}</span>}
            </div>

            {firstLoad ? (
              <Skeleton />
            ) : visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/10 p-10 text-center text-[12.5px] text-slate-400">Nothing here for this filter.</div>
            ) : (
              visible.map(({ item, idx }) => {
                const status = itemStatus(item, checklist.startDate, today);
                const style = STATUS_STYLE[status];
                const isOpen = openId === item.itemId;
                const d = draftOf(item);
                const busy = busyId === item.itemId;
                return (
                  <article key={item.itemId} className={`relative overflow-hidden rounded-2xl border bg-white dark:bg-[#0c1220] border-slate-200 dark:border-white/10 ${item.completed ? "opacity-95" : ""}`}>
                    <span className={`absolute left-0 inset-y-0 w-1 ${style.rail}`} aria-hidden="true" />
                    <div className="p-3.5 sm:p-4 pl-4 sm:pl-5">
                      <div className="flex items-start gap-3">
                        <span className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-[12px] font-black ${item.completed ? "bg-emerald-500 text-white" : "bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300"}`}>
                          {item.completed ? <FiCheck size={14} strokeWidth={3} /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-[13.5px] font-extrabold text-slate-900 dark:text-white">{item.responsibility}</h3>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${style.cls}`}>{style.label}</span>
                          </div>
                          <p className="mt-1 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">{item.action}</p>
                        </div>
                      </div>

                      <div className="mt-3 pl-10 flex items-center justify-between gap-2 flex-wrap">
                        <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
                          <FiCalendar size={12} /> Planned
                          <input
                            type="date"
                            value={item.plannedDate || ""}
                            min={checklist.startDate}
                            max={checklist.endDate}
                            disabled={submitted || item.completed || busy}
                            onChange={(e) => setPlanned(item, e.target.value)}
                            className={`${field} dws-date`}
                          />
                        </label>
                        {!submitted && (
                          <div className="flex items-center gap-2">
                            {item.completed ? (
                              <>
                                <button type="button" onClick={() => setOpenId(isOpen ? "" : item.itemId)} className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer">Edit evidence</button>
                                <button type="button" onClick={() => undo(item)} disabled={busy} className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-60 cursor-pointer">Undo</button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busy || notStarted}
                                title={notStarted ? "This period has not started yet" : ""}
                                onClick={() => setOpenId(isOpen ? "" : item.itemId)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <FiCheckCircle size={13} /> Mark done
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {item.completed && (
                        <div className="mt-3 ml-10 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 px-3 py-2 text-[11.5px] text-slate-600 dark:text-slate-300">
                          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                            Done {formatDay(item.completedDate)}{item.completedByName ? ` by ${item.completedByName}` : ""}
                          </p>
                          {item.evidence && <p className="mt-0.5 whitespace-pre-wrap">{item.evidence}</p>}
                          {item.evidenceLink && (
                            <a href={item.evidenceLink} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline break-all">
                              <FiExternalLink size={11} /> {item.evidenceLink}
                            </a>
                          )}
                        </div>
                      )}

                      {isOpen && !submitted && (
                        <div className="mt-3 ml-10 space-y-2 rounded-xl bg-slate-50 dark:bg-white/5 p-3">
                          <textarea
                            value={d.evidence}
                            onChange={(e) => setDraft(item, { evidence: e.target.value })}
                            maxLength={1000}
                            rows={3}
                            autoFocus
                            placeholder="Completion evidence — what was done and where it is recorded"
                            className={`${field} block w-full resize-y`}
                          />
                          <input type="url" value={d.link} onChange={(e) => setDraft(item, { link: e.target.value })} placeholder="Evidence link (optional) — https://…" className={`${field} block w-full`} />
                          <div className="flex items-center gap-2 justify-end">
                            <button type="button" onClick={() => setOpenId("")} className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/5 cursor-pointer">Cancel</button>
                            <button type="button" disabled={busy} onClick={() => (item.completed ? saveEvidence(item) : markDone(item))} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
                              <FiCheck size={13} /> {item.completed ? "Save evidence" : "Confirm done"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* ---------- Submit ---------- */}
          {checklist && !submitted && !firstLoad && (
            <aside className="order-3 lg:order-0 lg:col-start-2 lg:row-start-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c1220] p-4 space-y-3 lg:sticky lg:top-4">
              <div>
                <h3 className="text-[13px] font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5"><FiSend size={13} /> Submit to report</h3>
                <p className="text-[11.5px] text-slate-500 mt-0.5">
                  {pendingItems.length > 0
                    ? `${pendingItems.length} pending — give a reason for each.`
                    : "All done. Add a note if you like, then submit."}
                </p>
              </div>
              {pendingItems.length > 0 && (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {pendingItems.map((item) => (
                    <div key={item.itemId}>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 truncate">{item.responsibility}</label>
                      <input
                        value={reasons[item.itemId] ?? item.pendingReason ?? ""}
                        onChange={(e) => setReasons((r) => ({ ...r, [item.itemId]: e.target.value }))}
                        maxLength={500}
                        placeholder="Reason it is pending"
                        aria-invalid={missing.includes(item.itemId)}
                        className={`${field} block w-full ${missing.includes(item.itemId) ? "dws-field-error" : ""}`}
                      />
                    </div>
                  ))}
                </div>
              )}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="Note for management (optional)" className={`${field} block w-full resize-y`} />
              <button type="button" onClick={submit} disabled={submitting || notStarted} title={notStarted ? "This period has not started yet" : ""} className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-[12.5px] font-bold text-white bg-linear-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 cursor-pointer">
                <FiSend size={13} /> {submitting ? "Submitting…" : `Submit ${type === "monthly" ? "month" : "quarter"}`}
              </button>
            </aside>
          )}
        </div>
      )}
    </div>
  );
};

export default HrPeriodTask;
