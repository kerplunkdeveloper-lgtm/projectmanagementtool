import React from "react";
import { Avatar, Badge, fmtDate } from "../seo/seoUi";
import { STATUS_TONE } from "./resourceApi";

// One request as a tappable card. Used instead of a table row on phones.
const RequestCard = ({ r, overdue, shown, showRequester, onOpen, children }) => (
  <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616] p-3 active:bg-slate-50 dark:active:bg-white/5">
    <button type="button" onClick={() => onOpen(r._id)} className="block w-full text-left">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{r.name}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-semibold text-emerald-600">{r.requestId}</span> · {r.category}
          </p>
        </div>
        <Badge value={shown || r.status} tone={STATUS_TONE[r.status]} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        <span className="tabular-nums">{r.quantity} {r.unit}</span>
        <span className={overdue ? "font-semibold text-rose-600" : ""}>{overdue ? "Overdue · " : "Need by "}{fmtDate(r.requiredBy)}</span>
        <Badge value={r.priority} />
      </div>
      {showRequester && (
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
          <Avatar user={{ name: r.requesterName }} size={20} />
          <span className="truncate">{[r.department, r.location].filter(Boolean).join(" · ")}</span>
        </div>
      )}
    </button>
    {children && <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 dark:border-white/5 pt-2">{children}</div>}
  </div>
);

export default RequestCard;
