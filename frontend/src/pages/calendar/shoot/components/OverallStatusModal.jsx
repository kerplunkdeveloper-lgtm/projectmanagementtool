import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { LuClipboardList, LuCopy, LuDownload, LuLayoutGrid, LuTable } from "react-icons/lu";
import { Modal } from "./ui";
import { clientName, parseKey, shootKey, shootTitle } from "../shootUtils";
import { statusLabel } from "../shootConfig";

// Which shoot-calendar statuses fall under each overall column
export const OVERALL_GROUPS = [
  { key: "pending", label: "Pending", hint: "Planning · Rescheduled", color: "#dc2626", soft: "#fef2f2", statuses: ["Planning", "Postponed", "Reshoot Required"] },
  { key: "scheduled", label: "Scheduled", hint: "Confirmed", color: "#2563eb", soft: "#eff6ff", statuses: ["Confirmed", "Ready to Shoot"] },
  { key: "progress", label: "In Progress", hint: "Shoot running", color: "#ea580c", soft: "#fff7ed", statuses: ["In Progress"] },
  { key: "completed", label: "Shoot Completed", hint: "All completed shoots", color: "#16a34a", soft: "#f0fdf4", statuses: ["Shoot Completed", "Post Production", "Closed", "Delivered"] },
];

// Extra badge on a card for statuses that are folded into a column
const BADGES = { Postponed: "Rescheduled", "Reshoot Required": "Reshoot" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateText = (key) => {
  if (!key) return "No date";
  const d = parseKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

export const buildGroup = (shoots, group) =>
  shoots
    .filter((shoot) => group.statuses.includes(shoot.status))
    .sort((a, b) => shootKey(a).localeCompare(shootKey(b)))
    .map((shoot) => ({
      id: shoot._id || shoot.id || `${clientName(shoot)}-${shootKey(shoot)}-${shootTitle(shoot)}`,
      client: clientName(shoot),
      title: shootTitle(shoot),
      type: shoot.shootType || "DSLR",
      key: shootKey(shoot),
      date: dateText(shootKey(shoot)),
      status: statusLabel(shoot.status),
      badge: BADGES[shoot.status] || null,
    }));

// Draws the same table onto a canvas so it can be copied / downloaded as a PNG.
const COLS = [
  { label: "#", w: 44, align: "center" },
  { label: "Client", w: 230, align: "left" },
  { label: "Shoot title", w: 330, align: "left" },
  { label: "Type", w: 110, align: "center" },
  { label: "Date", w: 100, align: "center" },
];
export const renderCanvas = (groups, today) => {
  const scale = 2;
  const rowH = 34;
  const bandH = 38;
  const headH = 36;
  const width = COLS.reduce((sum, c) => sum + c.w, 0);
  const visible = groups.filter((g) => g.rows.length);
  const height = headH + visible.reduce((sum, g) => sum + bandH + Math.max(1, g.rows.length) * rowH, 0);
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "middle";
  const cell = (text, x, w, align, y, h) => {
    let size = 13;
    do {
      ctx.font = `${align === "left" && x === COLS[0].w ? 700 : 500} ${size}px Montserrat, Arial, sans-serif`;
      size -= 1;
    } while (size > 9 && ctx.measureText(text).width > w - 16);
    ctx.textAlign = align;
    ctx.fillText(text, align === "left" ? x + 10 : x + w / 2, y + h / 2);
  };
  const row = (values, y, h, colors) => {
    let x = 0;
    COLS.forEach((col, i) => {
      ctx.fillStyle = colors[i] || colors[0];
      cell(String(values[i]), x, col.w, col.align, y, h);
      x += col.w;
    });
  };
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, width, headH);
  row(COLS.map((c) => c.label), 0, headH, ["#fff"]);
  let y = headH;
  visible.forEach((group) => {
    ctx.fillStyle = group.color;
    ctx.fillRect(0, y, width, bandH);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.font = "700 14px Montserrat, Arial, sans-serif";
    ctx.fillText(`${group.label} (${group.rows.length})`, 12, y + bandH / 2);
    y += bandH;
    group.rows.forEach((item, i) => {
      ctx.fillStyle = i % 2 ? group.soft : "#fff";
      ctx.fillRect(0, y, width, rowH);
      const overdue = group.key === "pending" && item.key && item.key < today;
      row([i + 1, item.client, item.title, item.badge ? `${item.type} · ${item.badge}` : item.type, item.date], y, rowH, ["#374151", "#111827", "#374151", "#374151", overdue ? "#dc2626" : group.color]);
      ctx.strokeStyle = "#e5e7eb";
      ctx.beginPath();
      ctx.moveTo(0, y + rowH + 0.5);
      ctx.lineTo(width, y + rowH + 0.5);
      ctx.stroke();
      y += rowH;
    });
  });
  return canvas;
};

export const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/png"));

export default function OverallStatusModal({ open, onClose, shoots, periodLabel, today }) {
  const groups = useMemo(() => OVERALL_GROUPS.map((group) => ({ ...group, rows: buildGroup(shoots || [], group) })), [shoots]);
  const [view, setView] = useState("table");
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);

  const makeBlob = async () => toBlob(renderCanvas(groups, today));

  const copyImage = async () => {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("unsupported");
      // Passing the promise keeps the user-gesture alive in Safari.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": makeBlob() })]);
      toast.success("Image copied");
    } catch {
      toast.error("Copy is not supported in this browser — use Download instead");
    }
  };

  const downloadImage = async () => {
    const blob = await makeBlob();
    if (!blob) return toast.error("Could not create the image");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `overall-status-${String(periodLabel || "shoots").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Overall status"
      subtitle={periodLabel}
      icon={LuClipboardList}
      width="76rem"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="sc-btn" onClick={copyImage}>
            <LuCopy />
            Copy image
          </button>
          <button type="button" className="sc-btn sc-btn-primary" onClick={downloadImage}>
            <LuDownload />
            Download image
          </button>
        </div>
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg p-0.5" style={{ background: "#f3f4f6" }} role="tablist" aria-label="View">
          {[
            ["table", "Table view", LuTable],
            ["cards", "Card view", LuLayoutGrid],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className="inline-flex items-center gap-1.5 rounded-md border-0 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{ background: view === key ? "#fff" : "transparent", color: view === key ? "#111827" : "#6b7280", boxShadow: view === key ? "0 1px 2px rgba(0,0,0,.12)" : "none" }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs sc-muted">{total} shoots</span>
      </div>
      <div className="overflow-x-auto">
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(4, minmax(16rem, 1fr))", minWidth: "66rem" }}>
          {groups.map((group) => (
            <section key={group.key} className="rounded-xl overflow-hidden" style={{ border: `1px solid ${group.color}33`, background: group.soft }}>
              <header className="flex items-center justify-between px-3.5 py-2.5 text-white" style={{ background: group.color }}>
                <div>
                  <div className="text-sm font-bold leading-tight">{group.label}</div>
                  <div className="text-[11px] opacity-80 leading-tight">{group.hint}</div>
                </div>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-bold">{group.rows.length}</span>
              </header>
              {view === "table" ? (
                <div className="overflow-y-auto bg-white" style={{ maxHeight: "60vh" }}>
                  <table className="w-full border-collapse text-xs" style={{ tableLayout: "fixed" }}>
                    <colgroup>
                      <col />
                      <col style={{ width: "3.6rem" }} />
                      <col style={{ width: "3.6rem" }} />
                    </colgroup>
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wide text-gray-500">
                        <th className="sticky top-0 bg-gray-50 px-2.5 py-1.5 text-left font-semibold" style={{ borderBottom: "1px solid #e5e7eb" }}>Client / Shoot</th>
                        <th className="sticky top-0 bg-gray-50 py-1.5 text-center font-semibold" style={{ borderBottom: "1px solid #e5e7eb" }}>Type</th>
                        <th className="sticky top-0 bg-gray-50 py-1.5 text-center font-semibold" style={{ borderBottom: "1px solid #e5e7eb" }}>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-6 text-center sc-muted">No shoots</td>
                        </tr>
                      )}
                      {group.rows.map((item, i) => {
                        const overdue = group.key === "pending" && item.key && item.key < today;
                        return (
                          <tr key={item.id} title={item.status} style={{ background: i % 2 ? group.soft : "#fff", borderBottom: "1px solid #eef0f3" }}>
                            <td className="px-2.5 py-1.5 align-middle">
                              <div className="truncate text-[13px] font-bold text-gray-900">{item.client}</div>
                              <div className="truncate text-gray-600">{item.title}</div>
                              {item.badge && (
                                <span className="mt-0.5 inline-block rounded-full px-1.5 text-[9px] font-bold" style={{ background: "#fef3c7", color: "#b45309", border: "1px solid #fcd34d" }}>
                                  {item.badge}
                                </span>
                              )}
                            </td>
                            <td className="text-center align-middle text-[10px] font-semibold" style={{ color: group.color }}>{item.type}</td>
                            <td className="text-center align-middle font-bold whitespace-nowrap" style={{ color: overdue ? "#dc2626" : group.color }}>{item.date}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col gap-2 p-2 overflow-y-auto" style={{ maxHeight: "60vh" }}>
                  {group.rows.length === 0 && <p className="m-0 py-6 text-center text-xs sc-muted">No shoots</p>}
                  {group.rows.map((item) => {
                    const overdue = group.key === "pending" && item.key && item.key < today;
                    return (
                      <div key={item.id} title={item.status} className="rounded-lg bg-white px-3 py-2 text-left" style={{ borderLeft: `3px solid ${group.color}`, boxShadow: "0 1px 2px rgba(0,0,0,.06)" }}>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold text-gray-900 leading-snug">{item.client}</span>
                          <span className="shrink-0 text-xs font-bold" style={{ color: overdue ? "#dc2626" : group.color }}>{item.date}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-gray-600 leading-snug">{item.title}</div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: group.soft, color: group.color, border: `1px solid ${group.color}33` }}>
                            {item.type}
                          </span>
                          {item.badge && (
                            <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: "#fef3c7", color: "#b45309", border: "1px solid #fcd34d" }}>
                              {item.badge}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs sc-muted m-0">
        {total} shoots · Pending = Planning, Postponed, Reshoot · Scheduled = Confirmed, Ready · In Progress · Shoot Completed = Completed, Editing, Delivered. Red date = already passed. Cancelled shoots are not listed.
      </p>
    </Modal>
  );
}
