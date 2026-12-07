import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  LuFilm,
  LuImage,
  LuImages,
  LuSmartphone,
  LuVideo,
  LuFileText,
  LuSearch,
  LuLayoutGrid,
  LuRows3,
  LuPlus,
  LuExternalLink,
  LuStar,
  LuBookmark,
  LuUndo2,
  LuCircleCheck,
  LuBan,
  LuSend,
  LuX,
  LuPencil,
  LuTrash2,
  LuHistory,
  LuImagePlus,
  LuTriangleAlert,
  LuCalendarDays,
  LuPackage,
} from "react-icons/lu";
import { MEDIA_CLASS_BY_TYPE, MEDIA_TYPES, STORAGE_KEYS, USAGE_META } from "../shootConfig";
import { apiError, fmtDate, fmtDateTime, fmtNum, idOf, isHttpUrl, isKey, isoToKey, mediaCode, plural } from "../shootUtils";
import { shootApi } from "../shootApi";
import { Banner, ConfirmDialog, EmptyState, Field, Modal, Pill, Segmented, Skeleton, Spinner, Switch } from "./ui";
import { ReasonDialog } from "./ShootModals";

const CLASS_ICONS = { reel: LuFilm, photo: LuImage, story: LuSmartphone, raw: LuVideo, other: LuFileText };
const assetIcon = (asset) => (asset.assetType === "Photo set" ? LuImages : CLASS_ICONS[MEDIA_CLASS_BY_TYPE[asset.assetType] || "other"]);
const CLASS_TONES = { reel: "#a855f7", photo: "#0ea5e9", story: "#f59e0b", raw: "#64748b", other: "#94a3b8" };

const readLayout = () => {
  try {
    return localStorage.getItem(STORAGE_KEYS.inventoryLayout) || "grid";
  } catch {
    return "grid";
  }
};

const isPublished = (asset) =>
  (asset.publicationHistory || []).length > 0 || (asset.linkedTasks || []).some((link) => link.state === "Published");

/* Small pieces ------------------------------------------------------------ */

const USAGE_LABELS = {
  Available: "Unused",
  Reserved: "Booked",
  Used: "Used",
  Unusable: "Rejected",
};

export function UsagePill({ status }) {
  return (
    <Pill tone={USAGE_META[status]?.tone} dot title={USAGE_META[status]?.hint}>
      {USAGE_LABELS[status] || status}
    </Pill>
  );
}

function AssetThumb({ asset, className = "", small = false, style }) {
  const [failed, setFailed] = useState(false);
  const cls = MEDIA_CLASS_BY_TYPE[asset.assetType] || "other";
  const Icon = asset.assetType === "Photo set" ? LuImages : CLASS_ICONS[cls];
  const tone = CLASS_TONES[cls];
  return (
    <div className={`sc-asset-thumb ${className}`} style={{ "--tone": tone, ...style }}>
      {asset.thumbnailUrl && !failed ? (
        <img src={asset.thumbnailUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Icon style={small ? { width: "1rem", height: "1rem" } : undefined} />
      )}
    </div>
  );
}

function ClassBreakdownCard({ title, icon: Icon, tone, counts, active, onClick }) {
  const total = counts?.total || 0;
  const unused = counts?.Available || 0;
  const used = counts?.Used || 0;
  const booked = counts?.Reserved || 0;
  const pctUsed = total ? Math.round((used / total) * 100) : 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`sc-kpi ${active ? "is-active" : ""}`}
      style={{ "--tone": tone }}
      aria-pressed={active}
    >
      <span className="sc-kpi-label">
        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: tone }} />
        <span className="sc-truncate">{title}</span>
        <span className="ml-auto sc-strong font-bold tabular-nums">{fmtNum(total)}</span>
      </span>
      <div className="flex items-baseline gap-3 w-full">
        <span className="flex items-baseline gap-1">
          <span className="sc-kpi-value" style={{ fontSize: "1.25rem", color: "#10b981" }}>{fmtNum(unused)}</span>
          <span className="sc-subtle text-[0.6875rem] font-semibold">unused</span>
        </span>
        <span className="flex items-baseline gap-1">
          <span className="sc-kpi-value" style={{ fontSize: "1.25rem" }}>{fmtNum(used)}</span>
          <span className="sc-subtle text-[0.6875rem] font-semibold">used</span>
        </span>
        {booked > 0 && (
          <span className="sc-muted text-[0.6875rem] ml-auto tabular-nums">{fmtNum(booked)} booked</span>
        )}
      </div>
      <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "color-mix(in srgb, var(--tone) 14%, transparent)" }}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pctUsed}%`, background: tone }}
        />
      </div>
    </button>
  );
}

function SummaryStrip({ summary, activeClass, onSelectClass }) {
  const byClass = summary?.byClass || {};
  const reels = byClass.reel || { total: 0, Available: 0, Used: 0, Reserved: 0 };
  const photos = byClass.photo || { total: 0, Available: 0, Used: 0, Reserved: 0 };
  const all = {
    total: summary?.total || 0,
    Available: summary?.Available || 0,
    Used: summary?.Used || 0,
    Reserved: summary?.Reserved || 0,
  };
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <ClassBreakdownCard
        title="Videos & Reels"
        icon={LuFilm}
        tone="#a855f7"
        counts={reels}
        active={activeClass === "reel"}
        onClick={() => onSelectClass(activeClass === "reel" ? "all" : "reel")}
      />
      <ClassBreakdownCard
        title="Photos"
        icon={LuImage}
        tone="#0ea5e9"
        counts={photos}
        active={activeClass === "photo"}
        onClick={() => onSelectClass(activeClass === "photo" ? "all" : "photo")}
      />
      <ClassBreakdownCard
        title="All Media"
        icon={LuPackage}
        tone="#10b981"
        counts={all}
        active={activeClass === "all"}
        onClick={() => onSelectClass("all")}
      />
    </div>
  );
}

function QuickUsageToggle({ asset, busy, onQuickUsage }) {
  const canToggle = (asset._can?.production || asset._can?.inventory) && asset.usageStatus !== "Unusable";
  if (!canToggle) return null;
  const isUsed = asset.usageStatus === "Used";
  const nextStatus = isUsed ? "Available" : "Used";
  return (
    <button
      type="button"
      disabled={busy}
      className={`sc-btn sc-btn-sm ${isUsed ? "" : "sc-btn-soft"}`}
      style={{ padding: "0.1875rem 0.5rem", fontSize: "0.6875rem", height: "auto" }}
      onClick={(event) => {
        event.stopPropagation();
        onQuickUsage(nextStatus, asset);
      }}
      title={isUsed ? "Switch back to Unused (Available)" : "Mark as Used"}
    >
      {isUsed ? "Mark unused" : "Mark used"}
    </button>
  );
}

function AssetCard({ asset, selectable, selected, onToggle, onOpen, onQuickUsage, busy, showShoot }) {
  const reservedFor = (asset.activeLinks || [])[0];
  return (
    <div className={`sc-asset ${selected ? "is-selected" : ""}`}>
      <button type="button" className="text-left" onClick={() => onOpen(asset)} aria-label={`Open ${asset.name}`}>
        <AssetThumb asset={asset} />
      </button>
      {selectable && (
        <span className="sc-asset-check">
          <input type="checkbox" className="sc-check" checked={selected} onChange={() => onToggle(asset._id)} aria-label={`Select ${asset.name}`} />
        </span>
      )}
      {asset.evergreen && (
        <span className="absolute right-2 top-2" title="Evergreen – can be reused">
          <LuStar className="h-4 w-4" style={{ color: "#f59e0b", fill: "#f59e0b" }} />
        </span>
      )}
      {asset.quantity > 1 && <span className="sc-asset-qty" style={{ top: "auto" }}>×{asset.quantity}</span>}
      <div className="sc-asset-body text-left">
        <button type="button" className="text-left" onClick={() => onOpen(asset)}>
          <span className="sc-strong sc-clamp-2 text-[0.8125rem] font-semibold leading-snug">{asset.name}</span>
        </button>
        <span className="flex flex-wrap items-center gap-1.5">
          <UsagePill status={asset.usageStatus} />
          <span className="sc-tag">{asset.assetType}</span>
        </span>
        {reservedFor ? (
          <span className="sc-subtle text-[0.6875rem] sc-truncate">For: {reservedFor.title || "content task"}</span>
        ) : showShoot && asset.shoot ? (
          <span className="sc-subtle text-[0.6875rem] sc-truncate">
            {asset.shoot.title || asset.shoot.shootType || "Shoot"} · {fmtDate(isoToKey(asset.shoot.schedule?.shootDate), { year: false })}
          </span>
        ) : (
          <span className="sc-muted sc-mono">{mediaCode(asset)}</span>
        )}
        <div className="pt-1 flex items-center justify-between gap-1.5">
          <QuickUsageToggle asset={asset} busy={busy} onQuickUsage={onQuickUsage} />
          {asset.link && (
            <a
              className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm ml-auto"
              href={asset.link}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => event.stopPropagation()}
              aria-label="Open file"
            >
              <LuExternalLink />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function AssetTable({ assets, selectable, selected, onToggle, onToggleAll, onOpen, onQuickUsage, busy, showShoot }) {
  const selectableIds = assets.filter((asset) => asset._can?.edit).map((asset) => asset._id);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selectableIds.some((id) => selected.has(id));
  return (
    <div className="sc-card overflow-hidden">
      <div className="sc-table-wrap">
        <table className="sc-table">
          <thead>
            <tr>
              {selectable && (
                <th style={{ width: "2.5rem" }}>
                  <input
                    type="checkbox"
                    className="sc-check"
                    checked={allSelected}
                    ref={(node) => {
                      if (node) node.indeterminate = someSelected && !allSelected;
                    }}
                    onChange={() => onToggleAll(selectableIds, !allSelected)}
                    aria-label="Select all"
                  />
                </th>
              )}
              <th>Asset</th>
              <th>Type</th>
              {showShoot && <th>Shoot</th>}
              <th className="sc-num">Qty</th>
              <th>Usage</th>
              <th>Allocation</th>
              <th>Captured</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {assets.map((asset) => {
              const link = (asset.activeLinks || [])[0];
              return (
                <tr key={asset._id} className={selected.has(asset._id) ? "is-selected" : ""} onClick={() => onOpen(asset)}>
                  {selectable && (
                    <td onClick={(event) => event.stopPropagation()}>
                      {asset._can?.edit && (
                        <input type="checkbox" className="sc-check" checked={selected.has(asset._id)} onChange={() => onToggle(asset._id)} aria-label={`Select ${asset.name}`} />
                      )}
                    </td>
                  )}
                  <td>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AssetThumb asset={asset} small className="h-9 w-12 shrink-0" style={{ borderRadius: "0.5rem" }} />
                      <div className="min-w-0">
                        <p className="sc-strong font-semibold sc-truncate" style={{ maxWidth: "16rem" }}>
                          {asset.name}
                          {asset.evergreen && <LuStar className="inline h-3 w-3 ml-1" style={{ color: "#f59e0b", fill: "#f59e0b" }} />}
                        </p>
                        <p className="sc-muted sc-mono">{mediaCode(asset)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap">
                    {asset.assetType}
                    {asset.category && <span className="block sc-subtle text-[0.6875rem]">{asset.category}</span>}
                  </td>
                  {showShoot && (
                    <td className="whitespace-nowrap">
                      {asset.shoot ? (
                        <>
                          <span className="block sc-truncate" style={{ maxWidth: "10rem" }}>
                            {asset.shoot.title || asset.shoot.shootType}
                          </span>
                          <span className="sc-subtle text-[0.6875rem]">{fmtDate(isoToKey(asset.shoot.schedule?.shootDate))}</span>
                        </>
                      ) : (
                        <span className="sc-muted">—</span>
                      )}
                    </td>
                  )}
                  <td className="sc-num">{asset.quantity || 1}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <UsagePill status={asset.usageStatus} />
                      <QuickUsageToggle asset={asset} busy={busy} onQuickUsage={onQuickUsage} />
                    </div>
                  </td>
                  <td>
                    {link ? (
                      <span className="block sc-truncate" style={{ maxWidth: "11rem" }} title={link.title}>
                        {link.title || "Content task"}
                      </span>
                    ) : (
                      <span className="sc-muted">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <span className="block">{fmtDate(isoToKey(asset.capturedDate)) || "—"}</span>
                    {asset.capturedBy?.name && <span className="sc-subtle text-[0.6875rem]">{asset.capturedBy.name}</span>}
                  </td>
                  <td onClick={(event) => event.stopPropagation()}>
                    {asset.link && (
                      <a className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" href={asset.link} target="_blank" rel="noreferrer" aria-label="Open file">
                        <LuExternalLink />
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* Library ----------------------------------------------------------------- */

export function MediaLibrary({ shootId, clientId, refreshToken = 0, onChanged, wide = false, allowRegister = true }) {
  const [state, setState] = useState({ key: "", loading: true, error: "", assets: [], summary: null, permissions: {} });
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [cls, setCls] = useState("all");
  const [usage, setUsage] = useState("all");
  const [layout, setLayout] = useState(readLayout);
  const [selected, setSelected] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);

  const scopeKey = `${shootId || ""}|${clientId || ""}|${refreshToken}|${reloadKey}`;
  useEffect(() => {
    if (!shootId && !clientId) return undefined;
    let active = true;
    shootApi
      .media(shootId ? { shoot: shootId } : { client: clientId })
      .then((response) => {
        if (!active) return;
        setState({
          key: scopeKey,
          loading: false,
          error: "",
          assets: response.data || [],
          summary: response.summary,
          permissions: response.permissions || {},
        });
      })
      .catch((error) => active && setState((current) => ({ ...current, key: scopeKey, loading: false, error: apiError(error, "Could not load media") })));
    return () => {
      active = false;
    };
  }, [shootId, clientId, scopeKey]);

  const loading = state.key !== scopeKey && !state.assets.length;
  const reload = () => {
    setReloadKey((value) => value + 1);
    onChanged?.();
  };

  const assets = state.assets;
  const byId = useMemo(() => new Map(assets.map((asset) => [asset._id, asset])), [assets]);
  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return assets.filter((asset) => {
      if (cls !== "all" && (MEDIA_CLASS_BY_TYPE[asset.assetType] || "other") !== cls) return false;
      if (usage !== "all" && asset.usageStatus !== usage) return false;
      if (text && !`${asset.name} ${asset.category || ""} ${asset.notes || ""} ${mediaCode(asset)}`.toLowerCase().includes(text)) return false;
      return true;
    });
  }, [assets, query, cls, usage]);

  const selectedAssets = [...selected].map((id) => byId.get(id)).filter(Boolean);
  const selectable = assets.some((asset) => asset._can?.edit);
  const canRegister = allowRegister && Boolean(state.permissions?.register);
  const canToggleSelected = selectedAssets.length > 0 && selectedAssets.every((asset) => asset._can?.production || asset._can?.inventory);
  const canInventory = selectedAssets.length > 0 && selectedAssets.every((asset) => asset._can?.inventory);
  const reservable = selectedAssets.filter((asset) => asset.usageStatus !== "Unusable" && (asset.usageStatus !== "Used" || asset.evergreen));
  const releasable = selectedAssets.filter((asset) => (asset.activeLinks || []).length > 0);

  const toggle = (id) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = (ids, on) =>
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const setLayoutPersist = (value) => {
    setLayout(value);
    try {
      localStorage.setItem(STORAGE_KEYS.inventoryLayout, value);
    } catch {
      /* ignore */
    }
  };

  const applyUsage = async (status, ids, reason = "") => {
    setBusy(true);
    try {
      const result = await shootApi.bulkUsage({ ids, status, reason });
      toast.success(result.updated ? `${plural(result.updated, "asset")} marked ${status}` : "Nothing to change");
      setSelected(new Set());
      setModal(null);
      reload();
    } catch (error) {
      const blocked = error?.response?.data?.blocked;
      toast.error(apiError(error, "Could not update usage"), { duration: blocked?.length > 1 ? 7000 : 4000 });
    } finally {
      setBusy(false);
    }
  };

  const requestUsage = (status, list = selectedAssets) => {
    const ids = list.map((asset) => asset._id);
    if (!ids.length) return;
    const needsCorrection = ["Available", "Unusable"].includes(status) && list.some((asset) => asset.usageStatus === "Used" && isPublished(asset));
    if (needsCorrection) {
      setModal({ type: "correction", status, ids });
      return;
    }
    applyUsage(status, ids);
  };

  const release = async (list = releasable) => {
    if (!list.length) return;
    setBusy(true);
    try {
      const result = await shootApi.release({ ids: list.map((asset) => asset._id) });
      toast.success(result.released ? `${plural(result.released, "reservation")} released` : "Nothing to release");
      setSelected(new Set());
      reload();
    } catch (error) {
      toast.error(apiError(error, "Could not release media"));
    } finally {
      setBusy(false);
    }
  };

  const classCounts = state.summary?.byClass || {};
  const typeOptions = [
    { value: "all", label: `All${state.summary?.total ? ` (${state.summary.total})` : ""}` },
    { value: "reel", label: `Videos & Reels${classCounts.reel?.total ? ` (${classCounts.reel.total})` : ""}` },
    { value: "photo", label: `Photos${classCounts.photo?.total ? ` (${classCounts.photo.total})` : ""}` },
    ...(classCounts.story?.total ? [{ value: "story", label: `Stories (${classCounts.story.total})` }] : []),
    ...(classCounts.raw?.total ? [{ value: "raw", label: `Raw (${classCounts.raw.total})` }] : []),
  ];
  const usageOptions = [
    { value: "all", label: "All" },
    { value: "Available", label: `Unused (${state.summary?.Available || 0})` },
    { value: "Used", label: `Used (${state.summary?.Used || 0})` },
    ...(state.summary?.Reserved ? [{ value: "Reserved", label: `Booked (${state.summary.Reserved})` }] : []),
    ...(state.summary?.Unusable ? [{ value: "Unusable", label: `Rejected (${state.summary.Unusable})` }] : []),
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <SummaryStrip summary={state.summary} activeClass={cls} onSelectClass={setCls} />

      <div className="flex flex-wrap items-center gap-2">
        <Segmented size="sm" ariaLabel="Media type" value={cls} onChange={setCls} options={typeOptions} />
        <Segmented size="sm" ariaLabel="Usage status" value={usage} onChange={setUsage} options={usageOptions} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="sc-input-wrap w-full sm:w-56">
          <LuSearch />
          <input className="sc-input sc-input-sm" placeholder="Search media…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="ml-auto flex items-center gap-2">
          <Segmented
            size="sm"
            ariaLabel="Layout"
            value={layout}
            onChange={setLayoutPersist}
            options={[
              { value: "grid", icon: LuLayoutGrid, title: "Thumbnail grid" },
              { value: "table", icon: LuRows3, title: "Table" },
            ]}
          />
          {canRegister && (
            <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" onClick={() => setModal({ type: "register" })}>
              <LuPlus />
              Add video / photo
            </button>
          )}
        </div>
      </div>

      {state.error && !assets.length ? (
        <Banner tone="#ef4444" icon={LuTriangleAlert} action={<button type="button" className="sc-btn sc-btn-sm" onClick={reload}>Retry</button>}>
          {state.error}
        </Banner>
      ) : loading || (state.loading && !assets.length) ? (
        <div className={`sc-asset-grid ${wide ? "is-wide" : ""}`}>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="sc-asset">
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="p-3 flex flex-col gap-2">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="sc-card">
          <EmptyState
            compact
            icon={assets.length ? LuSearch : LuImagePlus}
            title={assets.length ? "No media matches" : "No media registered yet"}
            text={
              assets.length
                ? "Clear the search or filters to see everything."
                : "Reel concepts, photos and photo sets appear here once the cinematographer registers them."
            }
            action={
              !assets.length && canRegister ? (
                <button type="button" className="sc-btn sc-btn-soft sc-btn-sm" onClick={() => setModal({ type: "register" })}>
                  <LuPlus />
                  Add video / photo
                </button>
              ) : null
            }
          />
        </div>
      ) : layout === "table" ? (
        <AssetTable
          assets={visible}
          selectable={selectable}
          selected={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onOpen={(asset) => setModal({ type: "detail", id: asset._id })}
          onQuickUsage={(status, asset) => requestUsage(status, [asset])}
          busy={busy}
          showShoot={!shootId}
        />
      ) : (
        <div className={`sc-asset-grid ${wide ? "is-wide" : ""}`}>
          {visible.map((asset) => (
            <AssetCard
              key={asset._id}
              asset={asset}
              selectable={Boolean(asset._can?.edit)}
              selected={selected.has(asset._id)}
              onToggle={toggle}
              onOpen={(item) => setModal({ type: "detail", id: item._id })}
              onQuickUsage={(status, item) => requestUsage(status, [item])}
              busy={busy}
              showShoot={!shootId}
            />
          ))}
        </div>
      )}

      {selectedAssets.length > 0 && (
        <div className="sc-bulkbar">
          <span className="sc-strong text-[0.8125rem] font-semibold mr-1">{selectedAssets.length} selected</span>
          {canToggleSelected && (
            <>
              <button type="button" className="sc-btn sc-btn-sm" disabled={busy} onClick={() => requestUsage("Available")}>
                <LuCircleCheck />
                Mark unused
              </button>
              <button type="button" className="sc-btn sc-btn-sm" disabled={busy} onClick={() => requestUsage("Used")}>
                <LuSend />
                Mark used
              </button>
            </>
          )}
          <button type="button" className="sc-btn sc-btn-sm sc-btn-danger" disabled={busy} onClick={() => requestUsage("Unusable")}>
            <LuBan />
            Unusable
          </button>
          {canInventory && (
            <button
              type="button"
              className="sc-btn sc-btn-sm sc-btn-soft"
              disabled={busy || !reservable.length}
              onClick={() => setModal({ type: "reserve", ids: reservable.map((asset) => asset._id) })}
            >
              <LuBookmark />
              Reserve for content
            </button>
          )}
          {canInventory && releasable.length > 0 && (
            <button type="button" className="sc-btn sc-btn-sm" disabled={busy} onClick={() => release()}>
              <LuUndo2 />
              Release
            </button>
          )}
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm ml-auto" onClick={() => setSelected(new Set())}>
            <LuX />
            Clear
          </button>
          {busy && <Spinner className="h-4 w-4 sc-muted" />}
        </div>
      )}

      {modal?.type === "register" && (
        <MediaAssetModal
          mode="create"
          shootId={shootId}
          clientId={clientId}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            reload();
          }}
        />
      )}
      {modal?.type === "edit" && byId.get(modal.id) && (
        <MediaAssetModal
          mode="edit"
          asset={byId.get(modal.id)}
          onClose={() => setModal({ type: "detail", id: modal.id })}
          onSaved={() => {
            setModal({ type: "detail", id: modal.id });
            reload();
          }}
        />
      )}
      {modal?.type === "detail" && byId.get(modal.id) && (
        <AssetDetailModal
          asset={byId.get(modal.id)}
          busy={busy}
          onClose={() => setModal(null)}
          onEdit={() => setModal({ type: "edit", id: modal.id })}
          onUsage={(status) => requestUsage(status, [byId.get(modal.id)])}
          onReserve={() => setModal({ type: "reserve", ids: [modal.id] })}
          onRelease={() => release([byId.get(modal.id)])}
          onDeleted={() => {
            setModal(null);
            reload();
          }}
          onChanged={reload}
        />
      )}
      {modal?.type === "reserve" && (
        <ReserveModal
          clientId={clientId || idOf(byId.get(modal.ids[0])?.client)}
          assets={modal.ids.map((id) => byId.get(id)).filter(Boolean)}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            setSelected(new Set());
            reload();
          }}
        />
      )}
      {modal?.type === "correction" && (
        <ReasonDialog
          title="Authorised correction"
          subtitle="Some selected media is already published. Changing it is logged as a correction."
          label="Reason for the correction"
          required
          confirmLabel={`Mark ${modal.status}`}
          icon={LuTriangleAlert}
          tone="#e11d48"
          onClose={() => setModal(null)}
          onConfirm={(reason) => applyUsage(modal.status, modal.ids, reason)}
        />
      )}
    </div>
  );
}

/* Asset detail ------------------------------------------------------------ */

function AssetDetailModal({ asset, busy, onClose, onEdit, onUsage, onReserve, onRelease, onDeleted, onChanged }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savingEvergreen, setSavingEvergreen] = useState(false);
  const can = asset._can || {};
  const activeLinks = asset.activeLinks || [];
  const deletable = !["Reserved", "Used"].includes(asset.usageStatus) && !(asset.publicationHistory || []).length && !activeLinks.length;

  const remove = async () => {
    setDeleting(true);
    try {
      await shootApi.deleteMedia(asset._id);
      toast.success("Media removed");
      onDeleted();
    } catch (error) {
      toast.error(apiError(error, "Could not remove media"));
    } finally {
      setDeleting(false);
    }
  };

  const toggleEvergreen = async (value) => {
    setSavingEvergreen(true);
    try {
      await shootApi.updateMedia(asset._id, { evergreen: value });
      toast.success(value ? "Marked evergreen — it can be reused" : "Evergreen removed");
      onChanged();
    } catch (error) {
      toast.error(apiError(error, "Could not update"));
    } finally {
      setSavingEvergreen(false);
    }
  };

  const info = [
    { label: "Media ID", value: <span className="sc-mono">{mediaCode(asset)}</span> },
    { label: "Type", value: asset.assetType },
    { label: "Category", value: asset.category || "—" },
    { label: "Quantity", value: asset.quantity || 1 },
    { label: "Captured", value: fmtDate(isoToKey(asset.capturedDate)) || "—" },
    { label: "Captured by", value: asset.capturedBy?.name || "—" },
  ];
  if (asset.shoot) {
    info.push({ label: "Shoot", value: `${asset.shoot.title || asset.shoot.shootType || "Shoot"} · ${fmtDate(isoToKey(asset.shoot.schedule?.shootDate))}` });
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={asset.name}
        subtitle={`${asset.assetType} · ${mediaCode(asset)}`}
        icon={assetIcon(asset)}
        tone={CLASS_TONES[MEDIA_CLASS_BY_TYPE[asset.assetType] || "other"]}
        width="40rem"
        footer={
          <>
            {deletable && (can.inventory || can.edit) && (
              <button type="button" className="sc-btn sc-btn-ghost sc-btn-danger mr-auto" onClick={() => setConfirmDelete(true)}>
                <LuTrash2 />
                Remove
              </button>
            )}
            {can.edit && (
              <button type="button" className="sc-btn" onClick={onEdit}>
                <LuPencil />
                Edit details
              </button>
            )}
            {asset.link && (
              <a className="sc-btn sc-btn-primary" href={asset.link} target="_blank" rel="noreferrer">
                <LuExternalLink />
                Open file
              </a>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <AssetThumb asset={asset} style={{ borderRadius: "0.75rem", border: "1px solid var(--s-border)" }} />
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <UsagePill status={asset.usageStatus} />
                {asset.evergreen && (
                  <Pill tone="#f59e0b" icon={LuStar}>
                    Evergreen
                  </Pill>
                )}
              </div>
              <div className="sc-info-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                {info.map((item) => (
                  <div key={item.label}>
                    <p className="sc-info-label">{item.label}</p>
                    <p className="sc-info-value">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {asset.notes && (
            <div>
              <p className="sc-info-label">Notes</p>
              <p className="sc-body text-[0.8125rem] whitespace-pre-line">{asset.notes}</p>
            </div>
          )}

          {(can.edit || can.inventory) && (
            <div className="flex flex-col gap-2">
              <p className="sc-section-title">Usage</p>
              <div className="flex flex-wrap gap-2">
                {asset.usageStatus !== "Available" && (
                  <button type="button" className="sc-btn sc-btn-sm" disabled={busy} onClick={() => onUsage("Available")}>
                    <LuCircleCheck />
                    Mark available
                  </button>
                )}
                {can.inventory && asset.usageStatus !== "Used" && asset.usageStatus !== "Unusable" && (
                  <button type="button" className="sc-btn sc-btn-sm" disabled={busy} onClick={() => onUsage("Used")}>
                    <LuSend />
                    Mark used
                  </button>
                )}
                {asset.usageStatus !== "Unusable" && (
                  <button type="button" className="sc-btn sc-btn-sm sc-btn-danger" disabled={busy} onClick={() => onUsage("Unusable")}>
                    <LuBan />
                    Mark unusable
                  </button>
                )}
                {can.inventory && asset.usageStatus !== "Unusable" && (asset.usageStatus !== "Used" || asset.evergreen) && (
                  <button type="button" className="sc-btn sc-btn-sm sc-btn-soft" disabled={busy} onClick={onReserve}>
                    <LuBookmark />
                    Reserve for content
                  </button>
                )}
                {can.inventory && activeLinks.length > 0 && (
                  <button type="button" className="sc-btn sc-btn-sm" disabled={busy} onClick={onRelease}>
                    <LuUndo2 />
                    Release reservation
                  </button>
                )}
              </div>
              {can.inventory && (
                <div className="sc-panel p-3 mt-1">
                  <Switch
                    checked={Boolean(asset.evergreen)}
                    disabled={savingEvergreen}
                    onChange={toggleEvergreen}
                    label="Evergreen media"
                    description="Allows intentional reuse after publishing. Publication history is kept."
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <p className="sc-section-title">
              <LuCalendarDays />
              Content calendar tasks
            </p>
            {(asset.linkedTasks || []).length === 0 ? (
              <p className="sc-subtle text-[0.75rem]">Not linked to any content yet.</p>
            ) : (
              <div className="sc-panel sc-list">
                {asset.linkedTasks.map((link, index) => (
                  <div key={`${idOf(link.task)}-${index}`} className="sc-list-row">
                    <div className="min-w-0 flex-1">
                      <p className="sc-person-name sc-truncate">{link.title || "Content task"}</p>
                      <p className="sc-person-sub">
                        {[link.contentType, link.publishDate ? fmtDate(isoToKey(link.publishDate)) : ""].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                    <Pill tone={link.state === "Active" ? "#6366f1" : link.state === "Published" ? "#14b8a6" : "#94a3b8"} dot>
                      {link.state === "Active" ? "Reserved" : link.state}
                    </Pill>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(asset.publicationHistory || []).length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="sc-section-title">
                <LuSend />
                Publication history
              </p>
              <div className="sc-panel sc-list">
                {asset.publicationHistory.map((entry, index) => (
                  <div key={index} className="sc-list-row">
                    <div className="min-w-0 flex-1">
                      <p className="sc-person-name sc-truncate">{entry.title || "Published content"}</p>
                      <p className="sc-person-sub">{[(entry.platforms || []).join(", "), fmtDateTime(entry.publishedAt)].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <p className="sc-section-title">
              <LuHistory />
              Usage log
            </p>
            {(asset.usageLog || []).length === 0 ? (
              <p className="sc-subtle text-[0.75rem]">No changes recorded.</p>
            ) : (
              <div className="sc-panel sc-list">
                {[...asset.usageLog].reverse().map((entry, index) => (
                  <div key={index} className="sc-list-row items-start">
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.75rem] sc-body">
                        {entry.from ? (
                          <>
                            <span className="sc-change-from">{entry.from}</span> → <span className="sc-change-to">{entry.to}</span>
                          </>
                        ) : (
                          <span className="sc-change-to">{entry.to}</span>
                        )}
                        {entry.reason ? <span className="sc-subtle"> · {entry.reason}</span> : null}
                      </p>
                      <p className="sc-person-sub">
                        {entry.by?.name || "System"} · {fmtDateTime(entry.at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        busy={deleting}
        danger
        icon={LuTrash2}
        title="Remove this media record?"
        message="Only records that were never allocated or published can be removed. Use Unusable for rejected media so the history is kept."
        confirmLabel="Remove"
      />
    </>
  );
}

/* Register / edit --------------------------------------------------------- */

const emptyRow = (assetType = "Reel concept") => ({ name: "", assetType, category: "", link: "", thumbnailUrl: "", quantity: "1", notes: "", capturedDate: "" });

export function MediaAssetModal({ mode, asset, shootId, clientId, onClose, onSaved }) {
  const [rows, setRows] = useState(() =>
    mode === "edit"
      ? [
          {
            name: asset.name || "",
            assetType: asset.assetType,
            category: asset.category || "",
            link: asset.link || "",
            thumbnailUrl: asset.thumbnailUrl || "",
            quantity: String(asset.quantity || 1),
            notes: asset.notes || "",
            capturedDate: isoToKey(asset.capturedDate),
          },
        ]
      : [emptyRow()],
  );
  const [saving, setSaving] = useState(false);
  const update = (index, key, value) => setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)));

  const submit = async () => {
    const filled = rows.filter((row) => row.name.trim());
    if (!filled.length) return toast.error("Give the asset a name");
    const bad = filled.find(
      (row) =>
        (row.link && !isHttpUrl(row.link)) ||
        (row.thumbnailUrl && !isHttpUrl(row.thumbnailUrl)) ||
        !(Number(row.quantity) >= 1 && Number.isInteger(Number(row.quantity))),
    );
    if (bad) return toast.error(`Check "${bad.name}": links must start with https:// and quantity must be 1 or more`);
    const badDate = filled.find((row) => row.capturedDate && !isKey(row.capturedDate));
    if (badDate) return toast.error("Captured date is not valid");

    const toPayload = (row) => ({
      name: row.name.trim(),
      assetType: row.assetType,
      category: row.category.trim(),
      link: row.link.trim(),
      thumbnailUrl: row.thumbnailUrl.trim(),
      quantity: Number(row.quantity),
      notes: row.notes.trim(),
      ...(row.capturedDate ? { capturedDate: row.capturedDate } : {}),
    });

    setSaving(true);
    try {
      if (mode === "edit") {
        await shootApi.updateMedia(asset._id, { ...toPayload(rows[0]), capturedDate: rows[0].capturedDate || "" });
        toast.success("Media updated");
      } else {
        const created = await shootApi.createMedia({
          ...(shootId ? { shoot: shootId } : { client: clientId }),
          assets: filled.map(toPayload),
        });
        toast.success(`${plural(created?.length || filled.length, "asset")} added to the inventory`);
      }
      onSaved();
    } catch (error) {
      toast.error(apiError(error, "Could not save media"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title={mode === "edit" ? "Edit media" : "Add media to inventory"}
      subtitle={mode === "edit" ? mediaCode(asset) : "Link files from Google Drive or other storage — large files stay where they are."}
      icon={mode === "edit" ? LuPencil : LuImagePlus}
      width="42rem"
      footer={
        <>
          {mode === "create" && (
            <button
              type="button"
              className="sc-btn sc-btn-ghost mr-auto"
              onClick={() => setRows((current) => [...current, emptyRow(current[current.length - 1]?.assetType)])}
              disabled={rows.length >= 200}
            >
              <LuPlus />
              Add another
            </button>
          )}
          <button type="button" className="sc-btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="sc-btn sc-btn-primary" onClick={submit} disabled={saving}>
            {saving && <Spinner />}
            {mode === "edit" ? "Save" : `Add ${rows.filter((row) => row.name.trim()).length || ""} media`.replace("  ", " ")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <div key={index} className={mode === "create" ? "sc-panel p-3" : ""}>
            {mode === "create" && rows.length > 1 && (
              <div className="flex items-center mb-2">
                <span className="sc-eyebrow flex-1">Asset {index + 1}</span>
                <button
                  type="button"
                  className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
                  onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                  aria-label="Remove asset"
                >
                  <LuX />
                </button>
              </div>
            )}
            <div className="grid grid-cols-6 gap-2.5">
              <Field label="Name" required className="col-span-6">
                <input className="sc-input" value={row.name} maxLength={160} placeholder="e.g. Chef plating – slow motion" onChange={(event) => update(index, "name", event.target.value)} />
              </Field>
              <Field label="Type" className="col-span-3 sm:col-span-2">
                <select className="sc-select" value={row.assetType} onChange={(event) => update(index, "assetType", event.target.value)}>
                  {MEDIA_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Quantity" className="col-span-3 sm:col-span-1">
                <input type="number" min="1" className="sc-input" value={row.quantity} onChange={(event) => update(index, "quantity", event.target.value)} />
              </Field>
              <Field label="Category" className="col-span-6 sm:col-span-3">
                <input className="sc-input" value={row.category} maxLength={80} placeholder="Food, team, product, BTS…" onChange={(event) => update(index, "category", event.target.value)} />
              </Field>
              <Field label="File or folder link" className="col-span-6 sm:col-span-3">
                <input className="sc-input" value={row.link} inputMode="url" placeholder="https://drive.google.com/…" onChange={(event) => update(index, "link", event.target.value)} />
              </Field>
              <Field label="Thumbnail link" className="col-span-6 sm:col-span-3">
                <input className="sc-input" value={row.thumbnailUrl} inputMode="url" placeholder="https://… (optional)" onChange={(event) => update(index, "thumbnailUrl", event.target.value)} />
              </Field>
              <Field label="Captured date" className="col-span-6 sm:col-span-3">
                <input type="date" className="sc-input" value={row.capturedDate} onChange={(event) => update(index, "capturedDate", event.target.value)} />
              </Field>
              <Field label="Notes" className="col-span-6">
                <textarea className="sc-textarea" rows={2} value={row.notes} maxLength={1000} onChange={(event) => update(index, "notes", event.target.value)} style={{ minHeight: "3.5rem" }} />
              </Field>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/* Reserve for a content calendar task ------------------------------------- */

export function ReserveModal({ clientId, assets, onClose, onDone }) {
  const [tasks, setTasks] = useState({ client: "", list: [], error: "" });
  const [query, setQuery] = useState("");
  const [taskId, setTaskId] = useState("");
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState([]);

  useEffect(() => {
    if (!clientId) return undefined;
    let active = true;
    shootApi
      .contentTasks(clientId)
      .then((list) => active && setTasks({ client: clientId, list: list || [], error: "" }))
      .catch((error) => active && setTasks({ client: clientId, list: [], error: apiError(error, "Could not load content tasks") }));
    return () => {
      active = false;
    };
  }, [clientId]);

  const loading = tasks.client !== clientId;
  const visible = tasks.list.filter((task) =>
    `${task.taskTitle || ""} ${task.contentType || ""}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const submit = async () => {
    if (!taskId) return toast.error("Choose the content task");
    setSaving(true);
    setBlocked([]);
    try {
      const result = await shootApi.reserve({ ids: assets.map((asset) => asset._id), taskId });
      toast.success(result.reserved ? `${plural(result.reserved, "asset")} reserved` : "Already reserved for this task");
      onDone();
    } catch (error) {
      setBlocked(error?.response?.data?.blocked || []);
      toast.error(apiError(error, "Could not reserve media"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title="Reserve for content"
      subtitle={`${plural(assets.length, "asset")} · choose the upcoming post, reel or story`}
      icon={LuBookmark}
      tone="#6366f1"
      width="36rem"
      footer={
        <>
          <button type="button" className="sc-btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="sc-btn sc-btn-primary" onClick={submit} disabled={saving || !taskId}>
            {saving && <Spinner />}
            Reserve
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {assets.slice(0, 6).map((asset) => (
            <span key={asset._id} className="sc-tag">
              <LuPackage />
              <span className="sc-truncate" style={{ maxWidth: "10rem" }}>
                {asset.name}
              </span>
            </span>
          ))}
          {assets.length > 6 && <span className="sc-tag">+{assets.length - 6} more</span>}
        </div>
        <label className="sc-input-wrap">
          <LuSearch />
          <input className="sc-input" placeholder="Search content tasks…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {loading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : tasks.error ? (
          <Banner tone="#ef4444" icon={LuTriangleAlert}>
            {tasks.error}
          </Banner>
        ) : visible.length === 0 ? (
          <EmptyState compact icon={LuCalendarDays} title="No upcoming content" text="Unpublished content calendar tasks for this client appear here." />
        ) : (
          <div className="sc-panel sc-list" role="radiogroup">
            {visible.map((task) => (
              <label key={task._id} className="sc-list-row cursor-pointer" style={taskId === task._id ? { background: "var(--s-accent-soft)" } : undefined}>
                <input type="radio" name="reserve-task" className="sc-check" style={{ borderRadius: "999px" }} checked={taskId === task._id} onChange={() => setTaskId(task._id)} />
                <div className="min-w-0 flex-1">
                  <p className="sc-person-name sc-truncate">{task.taskTitle || "Untitled content"}</p>
                  <p className="sc-person-sub">
                    {[task.contentType, task.publishDate ? `Publish ${fmtDate(isoToKey(task.publishDate))}` : task.dueDate ? `Due ${fmtDate(isoToKey(task.dueDate))}` : "", task.status]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {task.linkedAssets > 0 && (
                  <Pill tone="#6366f1" icon={LuBookmark}>
                    {task.linkedAssets} linked
                  </Pill>
                )}
              </label>
            ))}
          </div>
        )}
        {blocked.length > 0 && (
          <Banner tone="#f59e0b" icon={LuTriangleAlert}>
            <p className="font-semibold sc-strong mb-1">Some media could not be reserved</p>
            <ul className="flex flex-col gap-0.5">
              {blocked.map((item) => (
                <li key={item.id}>
                  <strong>{item.name}</strong> — {item.reason}
                </li>
              ))}
            </ul>
          </Banner>
        )}
      </div>
    </Modal>
  );
}
