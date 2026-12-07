import { STAT_THEMES } from "./crmUi";

// Clickable gradient stat card used on the CRM pages (Leads, Follow-ups).
// active: this card is the current filter · dimmed: another card is the current filter
// loading: first load, shows a shimmer instead of a misleading 0
const StatCard = ({ label, value, hint, icon: Icon, theme = "slate", active = false, dimmed = false, loading = false, onClick, title }) => {
  const t = STAT_THEMES[theme] || STAT_THEMES.slate;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`relative overflow-hidden rounded-lg border bg-gradient-to-br px-2.5 py-2 text-left cursor-pointer hover:shadow-md hover:-translate-y-px transition-all ${t.card} ${
        active ? "ring-2 ring-emerald-500/70 shadow-md" : ""
      } ${dimmed ? "opacity-55 hover:opacity-100" : ""}`}
    >
      <div className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${t.bar}`} />
      {t.glow && (
        <div className={`pointer-events-none absolute -right-5 -top-6 w-20 h-20 rounded-full blur-2xl dark:opacity-40 ${t.glow}`} />
      )}
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-[9px] font-bold uppercase tracking-wider truncate ${t.label}`}>{label}</p>
          {loading ? (
            <>
              <div className="skel h-5 w-14 rounded-md my-1" />
              <div className="skel skel-soft h-2 w-20 rounded-full mt-1.5" />
            </>
          ) : (
            <>
              <p className={`text-lg sm:text-xl leading-tight font-extrabold tabular-nums ${t.num}`}>{value}</p>
              <p className="text-[10px] text-slate-600/90 dark:text-slate-400 truncate">{hint}</p>
            </>
          )}
        </div>
        <div className={`w-6 h-6 shrink-0 rounded-lg bg-gradient-to-br text-white shadow-sm flex items-center justify-center ${t.tile}`}>
          <Icon className="w-3 h-3" />
        </div>
      </div>
    </button>
  );
};

export default StatCard;
