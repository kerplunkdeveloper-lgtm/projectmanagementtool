import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiPlus, FiTrash2, FiX } from "react-icons/fi";
import { seoApi, apiError } from "./seoApi";
import { Badge, Drawer, GhostBtn, PrimaryBtn, inputCls } from "./seoUi";

// Managers can ADD task categories and subcategories. Built-in ones are fixed (never renamed or removed),
// and tasks that already use an entry keep it even if the entry is later taken off this list.
const MAX_NEW_CATEGORIES = 15;
const MAX_SUBS = 30;
const lc = (s) => String(s).toLowerCase();
const nameOk = (s) => s.length >= 2 && s.length <= 60 && !s.includes(".") && !s.startsWith("$");

const Chip = ({ children, onRemove, label }) => (
  <span className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
    {children}
    <button type="button" aria-label={label} className="p-0.5 rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-500/30" onClick={onRemove}><FiX size={11} /></button>
  </span>
);

const AddSub = ({ disabled, onAdd }) => {
  const [v, setV] = useState("");
  const submit = () => {
    if (onAdd(v.trim())) setV("");
  };
  return (
    <div className="flex gap-2">
      <input
        className={inputCls}
        placeholder="Add a subcategory…"
        aria-label="New subcategory"
        maxLength={80}
        disabled={disabled}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), submit())}
      />
      <GhostBtn type="button" disabled={disabled || !v.trim()} onClick={submit}>Add</GhostBtn>
    </div>
  );
};

const SeoCategories = ({ onClose, onSaved }) => {
  const [rows, setRows] = useState(null); // [{ name, builtIn, base: [], added: [] }]
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    seoApi
      .categories()
      .then((r) => {
        const { builtIn, custom } = r.data;
        const list = Object.entries(builtIn).map(([name, base]) => ({ name, builtIn: true, base, added: custom[name] || [] }));
        Object.entries(custom).forEach(([name, added]) => { if (!builtIn[name]) list.push({ name, builtIn: false, base: [], added }); });
        setRows(list);
      })
      .catch((e) => { toast.error(apiError(e)); onClose(); });
  }, [onClose]);

  const patch = (name, fn) => setRows((list) => list.map((r) => (r.name === name ? { ...r, added: fn(r.added) } : r)));
  const customCount = rows ? rows.filter((r) => !r.builtIn).length : 0;

  const addSub = (row, sub) => {
    if (!sub) return false;
    if (sub.length > 80) { toast.error("Subcategory is too long (80 characters max)"); return false; }
    if ([...row.base, ...row.added].some((x) => lc(x) === lc(sub))) { toast.error("That subcategory already exists"); return false; }
    if (row.added.length >= MAX_SUBS) { toast.error(`At most ${MAX_SUBS} added subcategories per category`); return false; }
    patch(row.name, (a) => [...a, sub]);
    return true;
  };

  const addCategory = () => {
    const name = newName.trim();
    if (!name) return;
    if (!nameOk(name)) return toast.error("Category name: 2–60 characters, no dots");
    if (rows.some((r) => lc(r.name) === lc(name))) return toast.error("That category already exists");
    if (customCount >= MAX_NEW_CATEGORIES) return toast.error(`You can add at most ${MAX_NEW_CATEGORIES} categories`);
    setRows((list) => [...list, { name, builtIn: false, base: [], added: [] }]);
    setNewName("");
  };

  const removeCategory = (row) => {
    if (!window.confirm(`Remove “${row.name}” from the list? Tasks that already use it keep it.`)) return;
    setRows((list) => list.filter((r) => r.name !== row.name));
  };

  const save = async () => {
    const custom = {};
    rows.forEach((r) => { if (!r.builtIn || r.added.length) custom[r.name] = r.added; });
    setSaving(true);
    try {
      await seoApi.saveCategories(custom);
      toast.success("Task categories saved");
      onSaved?.();
      onClose();
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-2xl"
      title="Task categories"
      subtitle="Add your own categories and subcategories. Built-in ones stay as they are."
      footer={<>
        <GhostBtn onClick={onClose}>Cancel</GhostBtn>
        <PrimaryBtn onClick={save} disabled={saving || !rows}>{saving ? "Saving…" : "Save categories"}</PrimaryBtn>
      </>}
    >
      {!rows ? <div className="py-10 text-center text-sm text-slate-400">Loading…</div> : (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            New entries show up in the task, commitment and template pickers once saved. Removing an entry only stops it being offered — tasks that already use it keep it.
            Changes can take up to 30 seconds to reach everyone.
          </p>

          <div className="space-y-2">
            {rows.map((r) => (
              <details key={r.name} className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616]" open={!r.builtIn || r.added.length > 0}>
                <summary className="flex items-center gap-2 px-3 py-2 cursor-pointer text-sm font-semibold text-slate-800 dark:text-slate-100">
                  <span className="flex-1">{r.name}</span>
                  <Badge tone={r.builtIn ? "slate" : "green"}>{r.builtIn ? "Built-in" : "Custom"}</Badge>
                  <span className="text-xs font-normal text-slate-400">{r.base.length + r.added.length} sub</span>
                </summary>
                <div className="px-3 pb-3 pt-1 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {r.base.map((s) => <span key={s} className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-xs text-slate-600 dark:text-slate-300" title="Built-in">{s}</span>)}
                    {r.added.map((s) => <Chip key={s} label={`Remove ${s}`} onRemove={() => patch(r.name, (a) => a.filter((x) => x !== s))}>{s}</Chip>)}
                    {r.base.length + r.added.length === 0 && <span className="text-xs text-slate-400">No subcategories yet.</span>}
                  </div>
                  <AddSub disabled={r.added.length >= MAX_SUBS} onAdd={(sub) => addSub(r, sub)} />
                  {!r.builtIn && (
                    <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline" onClick={() => removeCategory(r)}>
                      <FiTrash2 size={12} /> Remove this category
                    </button>
                  )}
                </div>
              </details>
            ))}
          </div>

          <div className="rounded-lg border border-dashed border-slate-300 dark:border-white/15 p-3 space-y-2">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">New category <span className="font-normal text-slate-400">({customCount}/{MAX_NEW_CATEGORIES} used)</span></div>
            <div className="flex gap-2">
              <input
                className={inputCls}
                placeholder="e.g. Digital PR"
                aria-label="New category name"
                maxLength={60}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategory())}
              />
              <GhostBtn type="button" disabled={!newName.trim() || customCount >= MAX_NEW_CATEGORIES} onClick={addCategory}><FiPlus className="inline -mt-0.5 mr-1" />Add</GhostBtn>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
};

export default SeoCategories;
