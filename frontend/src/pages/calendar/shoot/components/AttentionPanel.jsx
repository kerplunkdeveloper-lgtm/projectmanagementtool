import { LuPanelRightClose, LuCalendarDays, LuChevronRight, LuFlag, LuCamera, LuSmartphone, LuUsers } from "react-icons/lu";
import { clientName, fmtDate, shootKey } from "../shootUtils";

export function AttentionPanel({ onClose, items, unassignedCount, active, onUnassigned, onOpen, loading }) {
  return (
    <aside className="sc-card sc-attn" aria-label="Upcoming and needs attention">
      <h3 className="sc-attn-title">
        <LuCalendarDays />
        <span className="flex-1">Upcoming &amp; needs attention</span>
        {onClose && (
          <button type="button" className="sc-attn-min" onClick={onClose} title="Minimise" aria-label="Minimise panel">
            <LuPanelRightClose />
          </button>
        )}
      </h3>
      <button type="button" className={`sc-attn-unassigned ${active ? "is-active" : ""}`} aria-pressed={active} onClick={onUnassigned}>
        <LuUsers />
        <span className="flex-1 text-left">Unassigned upcoming</span>
        <span className="sc-quick-count">{unassignedCount}</span>
        <LuChevronRight />
      </button>
      <ul className="sc-attn-list">
        {items.map(({ shoot, action, flag }) => {
          const Icon = shoot.shootType === "Phone Shoot" ? LuSmartphone : LuCamera;
          const sub = flag ? "" : shoot.assignedTo?.name || "Unassigned";
          return (
            <li key={shoot._id}>
              <button type="button" className="sc-attn-item" onClick={() => onOpen(shoot)}>
                <span className={`sc-attn-icon ${flag ? "is-flag" : ""}`}>{flag ? <LuFlag /> : <Icon />}</span>
                <span className="min-w-0 flex-1">
                  <span className="sc-attn-name sc-truncate">
                    {clientName(shoot)} · {fmtDate(shootKey(shoot), { year: false })}
                  </span>
                  {sub && <span className={`sc-attn-sub sc-truncate ${sub === "Unassigned" ? "is-warn" : ""}`}>{sub}</span>}
                </span>
                <span className="sc-attn-action">
                  {action}
                  <LuChevronRight />
                </span>
              </button>
            </li>
          );
        })}
        {!items.length && <li className="sc-attn-empty">{loading ? "Loading…" : "Nothing needs attention"}</li>}
      </ul>
    </aside>
  );
}
