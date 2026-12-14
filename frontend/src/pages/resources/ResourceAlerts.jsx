import React, { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { cardCls, GhostBtn } from "../seo/seoUi";
import { btnCls } from "./resourceUi";
import { resourceApi, apiError } from "./resourceApi";
import { useCached } from "./useCached";

// Operations manager home: what is stuck, and the daily review tick
const ResourceAlerts = () => {
  const [version, setVersion] = useState(0);
  const { data: result } = useCached("alerts", () => resourceApi.alerts(), {}, { version });
  const data = result?.data;
  if (!data) return null;
  const groups = data.groups.filter((g) => g.count);
  const review = () => resourceApi.markReviewed().then(() => setVersion((v) => v + 1)).catch((e) => toast.error(apiError(e)));
  return (
    <section className={`${cardCls} p-3 space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Resource Requests Review</h2>
        {data.reviewedToday
          ? <span className="text-xs font-semibold text-emerald-600">Reviewed today by {data.reviewedBy}</span>
          : <GhostBtn className={btnCls} type="button" onClick={review}>Mark reviewed today</GhostBtn>}
      </div>
      {!groups.length ? <p className="text-xs text-slate-500">Nothing needs attention.</p> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {groups.map((g) => (
            <div key={g.key} className="rounded-xl border border-slate-200 dark:border-white/10 p-2 text-xs">
              <p className="font-bold text-slate-800 dark:text-slate-100">{g.title} ({g.count})</p>
              {g.items.map((i, n) => (
                <Link key={n} className="block truncate text-slate-600 dark:text-slate-300 hover:text-emerald-600" to={`/operationmanager/resources?${i.asset ? `tab=assets&asset=${i.asset}` : `request=${i.id}`}`}>{i.label}</Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default ResourceAlerts;
