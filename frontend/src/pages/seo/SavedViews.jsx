import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiBookmark, FiTrash2 } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { GhostBtn, PrimaryBtn, inputCls } from "./seoUi";

// Saved filters / views for one SEO page (spec §3).
//   getState()      → the page's current { filters, view?, layout?, cols? }
//   applyState(st)  → put a saved state back onto the page
// A lead can share a view with the whole team; everyone else keeps personal views.
const SavedViews = ({ scope, isLead, getState, applyState }) => {
  const [open, setOpen] = useState(false);
  const [views, setViews] = useState([]);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => seoApi.views(scope).then((r) => setViews(r.data)).catch(() => {}), [scope]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!name.trim()) return toast.error("Give the view a name");
    setBusy(true);
    try {
      await seoApi.saveView({ scope, name: name.trim(), shared: isLead && shared, state: getState() });
      toast.success("View saved");
      setName("");
      setShared(false);
      await load();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (v) => {
    try {
      await seoApi.deleteView(v._id);
      await load();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  return (
    <div className="relative">
      <GhostBtn onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}>
        <FiBookmark className="inline -mt-0.5 mr-1" />Views{views.length ? ` (${views.length})` : ""}
      </GhostBtn>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label="Saved views" className="absolute right-0 mt-2 w-80 z-50 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-lg p-3 space-y-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">Saved views</div>
              {views.length === 0 ? <p className="text-xs text-slate-500">No saved views yet.</p> : (
                <ul className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
                  {views.map((v) => (
                    <li key={v._id} className="flex items-center gap-2 py-1.5">
                      <button type="button" className="flex-1 text-left text-sm text-slate-800 dark:text-slate-100 hover:text-emerald-600 truncate" onClick={() => { applyState(v.state || {}); setOpen(false); }}>
                        {v.name}
                        {v.shared && <span className="ml-1.5 text-xs text-slate-400">· shared{!v.mine && v.owner ? ` by ${v.owner}` : ""}</span>}
                      </button>
                      {(v.mine || (v.shared && isLead)) && (
                        <button type="button" aria-label={`Delete view ${v.name}`} className="p-1 text-slate-400 hover:text-rose-600" onClick={() => remove(v)}><FiTrash2 size={13} /></button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Save the current filters</div>
              <input className={inputCls} placeholder="View name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
              {isLead && <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Share with the whole SEO team</label>}
              <div className="flex justify-end"><PrimaryBtn disabled={busy} onClick={save}>Save view</PrimaryBtn></div>
              <p className="text-xs text-slate-400">Saving under an existing name replaces that view.</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default SavedViews;
