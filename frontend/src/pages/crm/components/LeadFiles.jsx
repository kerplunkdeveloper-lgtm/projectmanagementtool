import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import {
  FiDownload,
  FiPrinter,
  FiZoomIn,
  FiZoomOut,
  FiExternalLink,
  FiUploadCloud,
  FiRefreshCw,
  FiTrash2,
  FiX,
  FiFileText,
  FiEye,
  FiLoader,
} from "react-icons/fi";
import {
  LEAD_FILE_FIELDS,
  FILE_LABEL as LABEL,
  FILE_TILE as TILE,
  LEAD_FILE_ACCEPT,
  LEAD_FILE_MAX_MB as MAX_MB,
  validateLeadFile,
  isImageFile as isImage,
  formatBytes,
  formatFileDate as fmtDate,
  downloadWithToast,
  printWithToast,
  fileSrc,
} from "./leadFileUtils";

// Estimate / Proposal UI: table cell, form picker and full-screen viewer.

// ---------- Shared bits ----------

const FileThumb = ({ file, src }) =>
  isImage(file) ? (
    <img src={src || fileSrc(file)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
  ) : (
    <span className="w-full h-full flex flex-col items-center justify-center bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300">
      <FiFileText className="w-3.5 h-3.5" />
      <span className="text-[7px] font-extrabold leading-none mt-px">PDF</span>
    </span>
  );

const HiddenFileInput = ({ inputRef, onFile }) => (
  <input
    ref={inputRef}
    type="file"
    accept={LEAD_FILE_ACCEPT}
    hidden
    onChange={(e) => {
      const file = e.target.files?.[0];
      e.target.value = ""; // allow picking the same file again
      if (!file) return;
      const err = validateLeadFile(file);
      if (err) toast.error(err);
      else onFile(file);
    }}
  />
);

const dropHandlers = (setDrag, onFile) => ({
  onDragOver: (e) => {
    e.preventDefault();
    setDrag(true);
  },
  onDragLeave: () => setDrag(false),
  onDrop: (e) => {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const err = validateLeadFile(file);
    if (err) toast.error(err);
    else onFile(file);
  },
});

// ---------- Table cell ----------

export const LeadFileCell = ({ file, field, uploading, onOpen, onUpload, onDownload }) => {
  const inputRef = useRef(null);
  const label = LABEL[field];

  if (uploading !== undefined) {
    return (
      <span className="inline-flex items-center gap-1.5 h-7 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
        <FiLoader className="w-3 h-3 animate-spin" />
        {uploading}%
      </span>
    );
  }

  if (!file?.url) {
    return (
      <>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          title={`Upload ${label.toLowerCase()} (image or PDF)`}
          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-dashed border-slate-300 dark:border-white/15 text-[10px] font-semibold text-slate-400 hover:border-emerald-500 hover:text-emerald-600 hover:bg-emerald-50/70 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
        >
          <FiUploadCloud className="w-3 h-3" />
          Upload
        </button>
        <HiddenFileInput inputRef={inputRef} onFile={onUpload} />
      </>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={onOpen}
        title={`View ${label.toLowerCase()}: ${file.name}`}
        className="group/thumb relative w-7 h-7 shrink-0 rounded-md overflow-hidden border border-slate-200 dark:border-white/10 shadow-xs cursor-zoom-in hover:ring-2 hover:ring-emerald-500/40 transition-shadow"
      >
        <FileThumb file={file} />
        <span className="absolute inset-0 flex items-center justify-center bg-slate-900/45 text-white opacity-0 group-hover/thumb:opacity-100 transition-opacity">
          <FiEye className="w-3 h-3" />
        </span>
      </button>
      <button
        type="button"
        onClick={onDownload}
        title={`Download ${label.toLowerCase()}`}
        className="p-1 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
      >
        <FiDownload className="w-3 h-3" />
      </button>
    </span>
  );
};

// ---------- Add / Edit form picker ----------

/**
 * existing: the saved file doc (edit mode) · pending: a File chosen in the form
 * removed: the saved file is marked for removal on save
 */
export const LeadFilePicker = ({ field, existing, pending, removed, onPick, onClear, onUndoRemove }) => {
  const label = LABEL[field];
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);

  const previewUrl = useMemo(() => (pending && isImage(pending) ? URL.createObjectURL(pending) : null), [pending]);
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  const shown = pending || (removed ? null : existing?.url ? existing : null);

  return (
    <div>
      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">{label}</label>

      {shown ? (
        <div className="flex items-center gap-3 p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
          <a
            href={pending ? previewUrl || undefined : fileSrc(shown)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => pending && !previewUrl && e.preventDefault()}
            className="w-11 h-11 shrink-0 rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 bg-white"
            title="Open"
          >
            <FileThumb file={shown} src={pending ? previewUrl : undefined} />
          </a>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate" title={shown.name}>
              {shown.name}
            </p>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
              {isImage(shown) ? "Image" : "PDF"} · {formatBytes(shown.size)}
              {pending && (
                <span className="px-1.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 text-[9px] font-bold">
                  NEW
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            title={`Replace ${label.toLowerCase()}`}
            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
          >
            <FiRefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClear}
            title={`Remove ${label.toLowerCase()}`}
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <FiTrash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          {...dropHandlers(setDrag, onPick)}
          className={`w-full flex flex-col items-center justify-center gap-1 py-3.5 rounded-xl border-2 border-dashed transition-colors cursor-pointer ${
            drag
              ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10"
              : "border-slate-200 dark:border-white/10 hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-500/5"
          }`}
        >
          <FiUploadCloud className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Upload {label.toLowerCase()}</span>
          <span className="text-[10px] text-slate-400">Drag &amp; drop or click · Image or PDF, max {MAX_MB} MB</span>
        </button>
      )}

      {removed && existing?.url && !pending && (
        <p className="mt-1 text-[11px] text-rose-500">
          The current file will be removed when you save.{" "}
          <button type="button" onClick={onUndoRemove} className="font-semibold underline cursor-pointer">
            Undo
          </button>
        </p>
      )}

      <HiddenFileInput inputRef={inputRef} onFile={onPick} />
    </div>
  );
};

// ---------- Full-screen viewer ----------

const ToolBtn = ({ title, onClick, href, busy, danger, label, children }) => {
  const cls = `inline-flex items-center justify-center gap-1.5 h-8 ${
    label ? "px-2.5" : "w-8"
  } rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
    danger ? "text-rose-300 hover:bg-rose-500/20 hover:text-rose-100" : "text-slate-200 hover:bg-white/10 hover:text-white"
  }`;
  const content = (
    <>
      {busy ? <FiLoader className="w-4 h-4 animate-spin" /> : children}
      {label && <span className="hidden sm:inline">{label}</span>}
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" title={title} className={cls}>
      {content}
    </a>
  ) : (
    <button type="button" title={title} onClick={onClick} disabled={busy} className={cls}>
      {content}
    </button>
  );
};

const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3];

/**
 * lead: current lead doc · field: "estimate" | "proposal"
 * onUpload(field, file) / onRemove(field) are owned by the page so the table updates too.
 */
export const LeadFileViewer = ({ lead, field, uploading, onFieldChange, onClose, onUpload, onRemove }) => {
  const file = lead?.[field];
  const label = LABEL[field];
  const [zoom, setZoom] = useState(1);
  const [fitSize, setFitSize] = useState(null); // rendered size at 100% (fit to screen)
  const [busy, setBusy] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);
  const imgRef = useRef(null);
  const confirmTimer = useRef(null);

  const resetView = () => {
    setZoom(1);
    setConfirmRemove(false);
  };

  const switchField = (next) => {
    if (next === field) return;
    resetView();
    onFieldChange(next);
  };

  const stepZoom = (dir) =>
    setZoom((z) => {
      const i = ZOOM_STEPS.indexOf(z);
      return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
    });

  const upload = (picked) => {
    resetView();
    onUpload(field, picked);
  };

  const run = async (kind, task) => {
    setBusy(kind);
    try {
      await task();
    } finally {
      setBusy("");
    }
  };

  const handleRemove = () => {
    if (!confirmRemove) {
      setConfirmRemove(true);
      clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirmRemove(false), 3000);
      return;
    }
    clearTimeout(confirmTimer.current);
    setConfirmRemove(false);
    run("remove", () => onRemove(field));
  };

  // Keyboard: Esc close · ←/→ switch document · +/- zoom · 0 reset
  const keyState = useRef({});
  useEffect(() => {
    keyState.current = { file, onClose, switchField, stepZoom };
  });
  useEffect(() => {
    const onKey = (e) => {
      const s = keyState.current;
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") s.onClose();
      else if (e.key === "ArrowRight") s.switchField("proposal");
      else if (e.key === "ArrowLeft") s.switchField("estimate");
      else if (isImage(s.file) && (e.key === "+" || e.key === "=")) s.stepZoom(1);
      else if (isImage(s.file) && e.key === "-") s.stepZoom(-1);
      else if (isImage(s.file) && e.key === "0") setZoom(1);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      clearTimeout(confirmTimer.current);
    };
  }, []);

  const zoomed = zoom !== 1 && fitSize;
  const imgStyle = zoomed
    ? { width: fitSize.w * zoom, height: fitSize.h * zoom, maxWidth: "none", maxHeight: "none" }
    : undefined;

  const closeOnBackdrop = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col bg-slate-950/90 backdrop-blur-sm animate-[fadeIn_.12s_ease-out]">
      {/* Top bar */}
      <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2 border-b border-white/10 bg-slate-900/80 text-white">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className={`w-8 h-8 shrink-0 rounded-lg bg-gradient-to-br ${TILE[field]} flex items-center justify-center shadow-md`}>
            <FiFileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">
              {label} · {lead?.clientName || lead?.name || lead?.phone || "Lead"}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {file?.url
                ? `${file.name} · ${formatBytes(file.size)}${file.uploadedAt ? ` · Uploaded ${fmtDate(file.uploadedAt)}` : ""}`
                : `No ${label.toLowerCase()} uploaded yet`}
            </p>
          </div>
        </div>

        <div className="inline-flex p-0.5 rounded-lg bg-white/10" role="tablist">
          {LEAD_FILE_FIELDS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={f.key === field}
              onClick={() => switchField(f.key)}
              className={`inline-flex items-center gap-1.5 px-3 h-7 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                f.key === field ? "bg-white text-slate-900 shadow-sm" : "text-slate-300 hover:text-white"
              }`}
            >
              {f.label}
              <span className={`w-1.5 h-1.5 rounded-full ${lead?.[f.key]?.url ? "bg-emerald-400" : "bg-slate-500"}`} />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5">
          {file?.url && isImage(file) && (
            <>
              <ToolBtn title="Zoom out (-)" onClick={() => stepZoom(-1)}>
                <FiZoomOut className="w-4 h-4" />
              </ToolBtn>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Fit to screen (0)"
                className="h-8 min-w-12 px-1.5 rounded-lg text-[11px] font-semibold tabular-nums text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <ToolBtn title="Zoom in (+)" onClick={() => stepZoom(1)}>
                <FiZoomIn className="w-4 h-4" />
              </ToolBtn>
              <span className="w-px h-5 mx-1 bg-white/15" />
            </>
          )}
          {file?.url && (
            <>
              <ToolBtn title="Open in new tab" href={fileSrc(file)}>
                <FiExternalLink className="w-4 h-4" />
              </ToolBtn>
              <ToolBtn
                title="Download"
                label="Download"
                busy={busy === "download"}
                onClick={() => run("download", () => downloadWithToast(lead._id, field, file))}
              >
                <FiDownload className="w-4 h-4" />
              </ToolBtn>
              <ToolBtn
                title="Print"
                label="Print"
                busy={busy === "print"}
                onClick={() => run("print", () => printWithToast(lead._id, field, file))}
              >
                <FiPrinter className="w-4 h-4" />
              </ToolBtn>
              <ToolBtn title={`Replace ${label.toLowerCase()}`} onClick={() => inputRef.current?.click()}>
                <FiRefreshCw className="w-4 h-4" />
              </ToolBtn>
              <ToolBtn
                title={confirmRemove ? "Click again to remove" : `Remove ${label.toLowerCase()}`}
                label={confirmRemove ? "Remove?" : undefined}
                danger
                busy={busy === "remove"}
                onClick={handleRemove}
              >
                <FiTrash2 className="w-4 h-4" />
              </ToolBtn>
              <span className="w-px h-5 mx-1 bg-white/15" />
            </>
          )}
          <ToolBtn title="Close (Esc)" onClick={onClose}>
            <FiX className="w-5 h-5" />
          </ToolBtn>
        </div>
      </div>

      {/* Stage */}
      <div className="flex-1 min-h-0 flex overflow-auto p-3 sm:p-5" onMouseDown={closeOnBackdrop}>
        {uploading !== undefined ? (
          <div className="m-auto w-72 text-center text-white">
            <FiUploadCloud className="w-9 h-9 mx-auto text-emerald-400" />
            <p className="mt-3 text-sm font-semibold">Uploading {label.toLowerCase()}…</p>
            <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-[width] duration-200" style={{ width: `${uploading}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-400 tabular-nums">{uploading}%</p>
          </div>
        ) : !file?.url ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            {...dropHandlers(setDrag, upload)}
            className={`m-auto w-full max-w-md flex flex-col items-center gap-2 px-6 py-12 rounded-2xl border-2 border-dashed transition-colors cursor-pointer ${
              drag ? "border-emerald-400 bg-emerald-500/10" : "border-white/20 hover:border-emerald-400 hover:bg-white/5"
            }`}
          >
            <span className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <FiUploadCloud className="w-6 h-6" />
            </span>
            <span className="text-sm font-semibold text-white">Upload {label.toLowerCase()}</span>
            <span className="text-xs text-slate-400">Drag &amp; drop or click · Image or PDF, max {MAX_MB} MB</span>
          </button>
        ) : isImage(file) ? (
          <img
            key={file.url}
            ref={imgRef}
            src={fileSrc(file)}
            alt={file.name}
            draggable={false}
            onLoad={() => {
              const el = imgRef.current;
              if (el) setFitSize({ w: el.offsetWidth, h: el.offsetHeight });
            }}
            onClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
            style={imgStyle}
            className={`m-auto rounded-lg shadow-2xl bg-white select-none ${
              zoomed ? "cursor-zoom-out" : "max-w-full max-h-full object-contain cursor-zoom-in"
            }`}
          />
        ) : (
          <iframe
            key={file.url}
            src={fileSrc(file)}
            title={file.name}
            className="w-full max-w-5xl h-full mx-auto rounded-lg bg-white shadow-2xl"
          />
        )}
      </div>

      <HiddenFileInput inputRef={inputRef} onFile={upload} />
    </div>,
    document.body
  );
};
