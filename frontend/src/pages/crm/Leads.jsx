import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiSearch,
  FiUpload,
  FiPlus,
  FiX,
  FiEdit2,
  FiTrash2,
  FiPhone,
  FiDownload,
  FiFileText,
  FiInbox,
  FiTarget,
  FiCheckCircle,
  FiXCircle,
  FiHelpCircle,
  FiFilter,
  FiBriefcase,
  FiCheck,
  FiUser,
  FiMapPin,
  FiCalendar,
  FiLayers,
  FiUserCheck,
  FiMenu,
  FiClock,
  FiPhoneCall,
  FiPhoneMissed,
  FiGlobe,
  FiPaperclip,
  FiTag,
  FiDollarSign,
} from "react-icons/fi";
import { useOutletContext } from "react-router-dom";
import {
  FaWhatsapp,
  FaGoogle,
  FaHandshake,
  FaUserTie,
  FaUserFriends,
  FaBullhorn,
  FaIdBadge,
  FaRegStickyNote,
} from "react-icons/fa";
import CustomSelect from "./components/CustomSelect";
import MultiSelect from "./components/MultiSelect";
import { SERVICE_OPTIONS, mergeOptions, toServices } from "./components/leadServices";
import DateFilter from "./components/DateFilter";
import CrmPeriodFilter from "./components/CrmPeriodFilter";
import StatCard from "./components/StatCard";
import Pager from "./components/Pager";
import { TableSkeleton } from "./components/CrmSkeleton";
import { LeadFileCell, LeadFilePicker, LeadFileViewer } from "./components/LeadFiles";
import { LEAD_FILE_FIELDS, downloadWithToast } from "./components/leadFileUtils";
import { LeadRemarksModal, RemarkCell } from "./components/LeadRemarks";
import { formatDateTime, remarkCount } from "./components/leadRemarkUtils";
import { useSocketContext } from "../../context/SocketContext";
import {
  getLeads,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  importLeads,
  getLeadFilterOptions,
  uploadLeadFile,
  deleteLeadFile,
} from "../../services/leadService";

const DEFAULT_STATUS = "New lead";

const STATUS_TABS = [
  { key: "All", label: "All Leads" },
  { key: "New lead", label: "New lead" },
  { key: "Under followup", label: "Under followup" },
  { key: "Not required", label: "Not required" },
  { key: "Won", label: "Won" },
  { key: "No Response", label: "No Response" },
];

// Light: solid sheet colours. Dark: tinted glass with light text so pills stay readable on near-black rows.
const STATUS_STYLES = {
  "New lead":
    "bg-amber-200 text-slate-900 border-amber-300 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/35",
  "Under followup":
    "bg-sky-200 text-blue-700 border-sky-300 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/35",
  "Not required":
    "bg-red-400 text-slate-900 border-red-500 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/35",
  Won:
    "bg-green-600 text-green-100 border-green-700 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35",
  "No Response":
    "bg-neutral-700 text-neutral-100 border-neutral-800 dark:bg-slate-400/15 dark:text-slate-300 dark:border-slate-400/30",
};

// Content-related status icons (table pills, dropdowns, stat cards, form)
const STATUS_ICON = {
  "New lead": FiClock,
  "Under followup": FiPhoneCall,
  "Not required": FiXCircle,
  Won: FiCheckCircle,
  "No Response": FiPhoneMissed,
};
// Icon tint on neutral backgrounds (dropdown menus / filter button)
const STATUS_ICON_TINT = {
  "New lead": "text-amber-500",
  "Under followup": "text-sky-500",
  "Not required": "text-rose-500",
  Won: "text-emerald-500",
  "No Response": "text-slate-500 dark:text-slate-400",
};

const STATUS_DOT = {
  "New lead": "bg-amber-400",
  "Under followup": "bg-sky-400",
  "Not required": "bg-red-500",
  Won: "bg-green-600",
  "No Response": "bg-neutral-700",
};


const GUIDE_STEPS = [
  { icon: FiPlus, title: "Add a lead", desc: "Click Add Lead, fill the sheet columns. Contact Number is the only required field." },
  { icon: FiUpload, title: "Import from CSV", desc: "Upload a CSV with the same columns. Download the Sample CSV for the right format." },
  { icon: FiTarget, title: "Update in the table", desc: "Change the status pill, services or incharge in any row. It saves instantly. Pick Custom to type a new service or incharge name." },
  { icon: FiSearch, title: "Search & filter", desc: "Search company, client, industry, service, number, location or requirements. Use the filter dropdowns for status, company, client, industry, service, location, incharge or source." },
  { icon: FiPaperclip, title: "Estimate & Proposal", desc: "Upload an image or PDF from the form or straight from the table. Click a thumbnail to view full screen, zoom, download or print." },
  { icon: FiPhone, title: "Call or WhatsApp", desc: "Use the phone or chat icon at the end of a row." },
  { icon: FiEdit2, title: "Edit or delete", desc: "Use the pencil to update a lead, or the bin to remove it." },
  { icon: FiTrash2, title: "Bulk delete", desc: "Tick checkboxes (or the header box for the page) and use Delete Selected." },
];

const SOURCE_OPTIONS = ["Google", "Website", "BNI", "Client", "Friends", "Ads", "Staff"];
const DEFAULT_SOURCE = "Google";

const SOURCE_STYLES = {
  Google: "bg-sky-200 text-blue-800 dark:bg-sky-400/15 dark:text-sky-300",
  Website: "bg-green-200 text-green-800 dark:bg-green-400/15 dark:text-green-300",
  BNI: "bg-amber-200 text-slate-900 dark:bg-amber-400/15 dark:text-amber-300",
  Client: "bg-purple-200 text-purple-900 dark:bg-purple-400/15 dark:text-purple-300",
  Friends: "bg-red-200 text-red-700 dark:bg-red-400/15 dark:text-red-300",
  Ads: "bg-slate-300 text-slate-800 dark:bg-orange-400/15 dark:text-orange-300",
  Staff: "bg-purple-900 text-white dark:bg-indigo-400/15 dark:text-indigo-300",
};

// What each source is: search, own site, BNI networking, client referral, friends, paid ads, staff referral
const SOURCE_ICON = {
  Google: FaGoogle,
  Website: FiGlobe,
  BNI: FaHandshake,
  Client: FaUserTie,
  Friends: FaUserFriends,
  Ads: FaBullhorn,
  Staff: FaIdBadge,
};
const SOURCE_ICON_TINT = {
  Google: "text-sky-600 dark:text-sky-400",
  Website: "text-green-600 dark:text-green-400",
  BNI: "text-amber-600 dark:text-amber-400",
  Client: "text-purple-600 dark:text-purple-400",
  Friends: "text-red-500 dark:text-red-400",
  Ads: "text-orange-500 dark:text-orange-400",
  Staff: "text-indigo-600 dark:text-indigo-400",
};

const SOURCE_SELECT = SOURCE_OPTIONS.map((x) => ({
  value: x,
  label: x,
  icon: SOURCE_ICON[x],
  iconClass: SOURCE_ICON_TINT[x],
}));
const STATUS_SELECT = Object.keys(STATUS_DOT).map((x) => ({
  value: x,
  label: x,
  icon: STATUS_ICON[x],
  iconClass: STATUS_ICON_TINT[x],
}));

// Toolbar column filters; keys match the /api/leads query params
const COLUMN_FILTERS = [
  { key: "company", all: "All Companies", icon: FiBriefcase },
  { key: "client", all: "All Clients", icon: FiUser },
  { key: "industry", all: "All Industries", icon: FiLayers },
  { key: "service", all: "All Services", icon: FiTag, fixed: SERVICE_OPTIONS },
  { key: "location", all: "All Locations", icon: FiMapPin },
  { key: "incharge", all: "All Incharges", icon: FiUserCheck },
];
const EMPTY_COLUMN_FILTERS = Object.fromEntries(COLUMN_FILTERS.map((f) => [f.key, "All"]));

const EMPTY_DOCS = { estimate: null, proposal: null };
const fileLabel = (field) => LEAD_FILE_FIELDS.find((f) => f.key === field)?.label || "File";

const formatINR = (amount) => `₹${(Number(amount) || 0).toLocaleString("en-IN")}`;

// YYYY-MM-DD in the user's own timezone (toISOString is UTC: before 5:30 AM IST it gave yesterday)
const localISODate = (dt) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const todayISO = () => localISODate(new Date());

const EMPTY_FORM = () => ({
  date: todayISO(),
  clientName: "", // Company Name
  name: "", // Client Name
  industry: "",
  phone: "",
  location: "",
  interest: "", // Requirements
  service: [], // Services (multi-select)
  dealValue: "", // Expected Value (₹)
  source: DEFAULT_SOURCE,
  status: DEFAULT_STATUS,
  column12: "",
  notes: "", // Remarks
});

const formatDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const toInputDate = (d) => {
  const dt = d ? new Date(d) : null;
  return dt && !Number.isNaN(dt.getTime()) ? localISODate(dt) : todayISO();
};

const escapeCsvCell = (val) => {
  const s = String(val ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const phoneDigits = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

// RFC-4180 CSV parser supporting quoted commas & newlines
const parseCsvText = (text) => {
  const rows = [];
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, ""); // strip the BOM Excel adds
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (char === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i++;
    } else if (char === "\n" || char === "\r") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  if (currentField !== "" || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) rows.push(currentRow);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const idx = (aliases) => headers.findIndex((h) => aliases.includes(h));
  const col = {
    date: idx(["date"]),
    clientName: idx(["companyname", "company"]),
    name: idx(["clientname", "name", "fullname", "contactname"]),
    industry: idx(["industrytype", "industry", "category"]),
    phone: idx(["contactnumber", "phone", "phonenumber", "mobile", "contact"]),
    location: idx(["location", "city", "place", "area"]),
    interest: idx(["requirements", "requirement", "interest"]),
    service: idx(["service", "services"]),
    dealValue: idx(["expectedvalue", "dealvalue", "value", "amount"]),
    source: idx(["leadsource", "source", "channel"]),
    status: idx(["status", "stage", "leadstatus"]),
    column12: idx(["incharge", "column12"]),
    notes: idx(["remarks", "remark", "notes", "note", "comment"]),
  };
  const get = (cols, key) => (col[key] >= 0 ? cols[col[key]] || "" : "");

  return rows.slice(1).map((cols) => ({
    date: get(cols, "date"),
    clientName: get(cols, "clientName"),
    name: get(cols, "name"),
    industry: get(cols, "industry"),
    phone: get(cols, "phone"),
    location: get(cols, "location"),
    interest: get(cols, "interest"),
    service: get(cols, "service"),
    dealValue: get(cols, "dealValue"),
    source: get(cols, "source") || DEFAULT_SOURCE,
    status: get(cols, "status") || DEFAULT_STATUS,
    column12: get(cols, "column12"),
    notes: get(cols, "notes"),
  }));
};

const FieldLabel = ({ children, required }) => (
  <label className="flex items-center gap-0.5 text-[11.5px] font-medium text-slate-600 dark:text-slate-300 mb-1">
    {children}
    {required && <span className="text-rose-500">*</span>}
  </label>
);

const Field = ({ label, icon: Icon, required, className = "", children }) => (
  <div className={className}>
    <FieldLabel required={required}>{label}</FieldLabel>
    <div className="relative">
      {Icon && (
        <Icon className="pointer-events-none absolute left-2.5 top-[11px] w-3.5 h-3.5 text-slate-400 dark:text-slate-500 z-10" />
      )}
      {children}
    </div>
  </div>
);

// White card grouping related fields inside the lead modal
const FormSection = ({ icon: Icon, title, desc, cols = "sm:grid-cols-2 lg:grid-cols-3", children }) => (
  <section className="rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#181818] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <header className="flex items-center gap-2.5 px-4 py-2.5 border-b border-slate-100 dark:border-white/5">
      <Icon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
      <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
        <h3 className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
        {desc && <p className="text-[11px] text-slate-400 dark:text-slate-500">{desc}</p>}
      </div>
    </header>
    <div className={`grid grid-cols-1 ${cols} gap-x-3.5 gap-y-3 p-4`}>{children}</div>
  </section>
);

// Single-choice chips: neutral when idle, coloured when picked
const ChipGroup = ({ options, value, onChange, icons, tints, activeStyles }) => (
  <div className="flex flex-wrap gap-1.5" role="radiogroup">
    {options.map((opt) => {
      const on = value === opt;
      const Icon = on ? FiCheck : icons[opt];
      return (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={on}
          onClick={() => onChange(opt)}
          className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11.5px] font-medium transition-all cursor-pointer ${
            on
              ? `${activeStyles[opt]} border-transparent shadow-sm`
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/5"
          }`}
        >
          {Icon && <Icon className={`w-3 h-3 shrink-0 ${on ? "" : tints[opt] || ""}`} />}
          {opt}
        </button>
      );
    })}
  </div>
);

const inputCls =
  "lead-field w-full h-9 px-3 py-2 text-[12.5px] rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#222] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all";

const Dash = () => <span className="text-slate-300 dark:text-slate-600">—</span>;

const CUSTOM_INCHARGE = "__custom__";

// Names removed from the incharge dropdowns / filter (existing leads keep their saved value)
const HIDDEN_INCHARGE_NAMES = ["shilpa", "varsha", "karuna"];

// Dropdown options: Not assigned, existing incharge names (plus the current value), Custom
const inchargeOptions = (names, value) => [
  { value: "", label: "Not assigned" },
  ...mergeOptions(names, value).map((n) => ({
    value: n,
    label: n,
    icon: FiUserCheck,
    iconClass: "text-cyan-600 dark:text-cyan-400",
  })),
  { value: CUSTOM_INCHARGE, label: "Custom", sub: "Type a new name", icon: FiPlus, iconClass: "text-emerald-600 dark:text-emerald-400" },
];

// Table cell: change the incharge in place; "Custom" opens a small box to type a new name
const InchargeCell = ({ value, names, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const openRef = useRef(false); // guards against blur firing after Enter / Escape already closed the box
  const options = useMemo(() => inchargeOptions(names, value), [names, value]);

  const startEditing = () => {
    openRef.current = true;
    setText("");
    setEditing(true);
  };
  const cancel = () => {
    openRef.current = false;
    setEditing(false);
  };

  const commit = () => {
    if (!openRef.current) return;
    cancel();
    const name = text.trim().replace(/\s+/g, " ");
    if (!name) return;
    // Reuse an existing spelling when the typed name matches one (any case)
    const existing = mergeOptions(names, value).find((n) => n.toLowerCase() === name.toLowerCase());
    const next = existing || name;
    if (next !== value) onSave(next);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              cancel();
            }
          }}
          onBlur={commit}
          placeholder="Type name"
          className="lead-field w-full min-w-0 h-6.5! px-2! py-0! text-[10.5px]! rounded-md! focus:outline-none text-slate-800 dark:text-white placeholder:text-slate-400"
        />
        <button
          type="button"
          title="Save"
          onMouseDown={(e) => e.preventDefault()} // keep focus so blur doesn't commit twice
          onClick={commit}
          className="h-6.5 w-6.5 shrink-0 inline-flex items-center justify-center rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
        >
          <FiCheck className="w-3 h-3" />
        </button>
        <button
          type="button"
          title="Cancel"
          onMouseDown={(e) => e.preventDefault()}
          onClick={cancel}
          className="h-6.5 w-6.5 shrink-0 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
        >
          <FiX className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <CustomSelect
      dense
      searchable={options.length > 8}
      icon={FiUserCheck}
      value={value}
      options={options}
      placeholder="Not assigned"
      onChange={(v) => {
        if (v === CUSTOM_INCHARGE) {
          startEditing();
        } else if (v !== value) {
          onSave(v);
        }
      }}
    />
  );
};

// Incharge: pick an existing incharge name, or choose "Custom" to type a new one
const InchargeField = ({ value, names, onChange }) => {
  const [custom, setCustom] = useState(false);
  const options = useMemo(() => inchargeOptions(names, value), [names, value]);

  if (custom) {
    return (
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <FiUserCheck className="pointer-events-none absolute left-2.5 top-2.75 w-3.5 h-3.5 text-slate-400 dark:text-slate-500 z-10" />
          <input
            type="text"
            autoFocus
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Type incharge name"
            className={`${inputCls} pl-8!`}
          />
        </div>
        <button
          type="button"
          onClick={() => setCustom(false)}
          title="Pick from list"
          className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/5 cursor-pointer"
        >
          <FiMenu className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <CustomSelect
      compact
      searchable={options.length > 8}
      icon={FiUserCheck}
      value={value}
      options={options}
      placeholder="Assigned to"
      className="h-9"
      onChange={(v) => {
        if (v === CUSTOM_INCHARGE) {
          setCustom(true);
          onChange("");
        } else {
          onChange(v);
        }
      }}
    />
  );
};


const LeadRow = React.memo(function LeadRow({
  lead,
  isChecked,
  onToggle,
  onStatusChange,
  onServiceChange,
  serviceOptions,
  inchargeNames,
  onInchargeChange,
  onOpenRemarks,
  onEdit,
  onDelete,
  uploadState,
  onOpenFile,
  onUploadFile,
  onDownloadFile,
}) {
  const wa = phoneDigits(lead.phone);
  const source = lead.source || DEFAULT_SOURCE;
  const SourceIcon = SOURCE_ICON[source] || FiFilter;
  const textCell = "py-1.5 px-2.5 text-slate-600 dark:text-slate-400";
  return (
        <tr
                    className={`group transition-colors ${
            isChecked
              ? "bg-emerald-50/60 dark:bg-emerald-500/[0.07]"
              : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
          }`}
        >
          <td className="py-1.5 pl-3 pr-1.5">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => onToggle(lead._id)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
          </td>
          <td className={`${textCell} whitespace-nowrap tabular-nums`}>
            <span className="inline-flex items-center gap-1.5"><FiCalendar className="w-3 h-3 text-indigo-500 shrink-0" />{formatDate(lead.date || lead.createdAt)}</span>
          </td>
          <td className="py-1.5 px-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
            {lead.clientName ? (
              <span className="inline-flex items-center gap-1.5"><FiBriefcase className="w-3 h-3 text-amber-500 shrink-0" />{lead.clientName}</span>
            ) : (
              <Dash />
            )}
          </td>
          <td className={`${textCell} whitespace-nowrap`}>{lead.name ? (
            <span className="inline-flex items-center gap-1.5"><FiUser className="w-3 h-3 text-sky-500 shrink-0" />{lead.name}</span>
          ) : (
            <Dash />
          )}
          </td>
          <td className={`${textCell} whitespace-nowrap`}>{lead.industry ? (
            <span className="inline-flex items-center gap-1.5"><FiLayers className="w-3 h-3 text-violet-500 shrink-0" />{lead.industry}</span>
          ) : (
            <Dash />
          )}
          </td>
          <td className="py-1.5 px-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium tabular-nums">
            <span className="inline-flex items-center gap-1.5"><FiPhone className="w-3 h-3 text-emerald-500 shrink-0" />{lead.phone}</span>
          </td>
          <td className={`${textCell} whitespace-nowrap`}>
        {lead.location ? (
          <span className="inline-flex items-center gap-1.5">
            <FiMapPin className="w-3 h-3 text-rose-500 shrink-0" />
            {lead.location}
          </span>
        ) : (
          <Dash />
        )}
      </td>
          <td className={`${textCell} max-w-[200px] truncate`} title={lead.interest}>
            {lead.interest || <Dash />}
          </td>
          <td className="py-1.5 px-2.5 min-w-[200px] max-w-[320px]">
            <MultiSelect
              compact
              commitOnClose
              icon={FiTag}
              iconClass="text-teal-500"
              allowCustom
              customPlaceholder="Type a service name"
              value={toServices(lead.service)}
              options={serviceOptions}
              onChange={(v) => onServiceChange(lead, v)}
              placeholder="Select services"
            />
          </td>
          <td className={`${textCell} whitespace-nowrap tabular-nums font-medium`}>
            {Number(lead.dealValue) > 0 ? formatINR(lead.dealValue) : <Dash />}
          </td>
          <td className="py-1.5 px-2.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-px rounded-full text-[10px] font-medium whitespace-nowrap ${
                SOURCE_STYLES[source] || "bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300"
              }`}
            >
              <SourceIcon className="w-2.5 h-2.5 shrink-0" />
              {source}
            </span>
          </td>
          <td className="py-1.5 px-2.5">
            <CustomSelect
              pill
              value={lead.status || DEFAULT_STATUS}
              onChange={(v) => onStatusChange(lead, v)}
              options={STATUS_SELECT}
              className={STATUS_STYLES[lead.status] || STATUS_STYLES[DEFAULT_STATUS]}
            />
          </td>
          {LEAD_FILE_FIELDS.map(({ key }) => (
            <td key={key} className="py-1.5 px-2.5">
              <LeadFileCell
                file={lead[key]}
                field={key}
                uploading={uploadState?.[key]}
                onOpen={() => onOpenFile(lead, key)}
                onUpload={(file) => onUploadFile(lead, key, file)}
                onDownload={() => onDownloadFile(lead, key)}
              />
            </td>
          ))}
          <td className="py-1.5 px-2.5 min-w-40 max-w-55">
            <InchargeCell value={lead.column12 || ""} names={inchargeNames} onSave={(v) => onInchargeChange(lead, v)} />
          </td>
          <td className="py-1.5 px-2.5 min-w-[180px] max-w-[260px]">
            <RemarkCell lead={lead} onOpen={() => onOpenRemarks(lead)} />
          </td>
          <td className="py-1.5 pr-3 pl-2.5 text-right whitespace-nowrap">
            <div className="inline-flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
              {lead.phone && (
                <a
                  href={`tel:+${wa}`}
                  title="Call"
                  className="p-1 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-400 dark:hover:bg-indigo-500/10 transition-colors"
                >
                  <FiPhone className="w-3.5 h-3.5" />
                </a>
              )}
              {lead.phone && (
                <a
                  href={`https://wa.me/${wa}`}
                  target="_blank"
                  rel="noreferrer"
                  title="WhatsApp"
                  className="p-1 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors"
                >
                  <FaWhatsapp className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => onEdit(lead)}
                title="Edit lead"
                className="p-1 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
              >
                <FiEdit2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(lead._id)}
                title="Delete lead"
                className="p-1 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <FiTrash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </td>
        </tr>
  );
});

const Leads = () => {
  const { socket } = useSocketContext() || {};
  const { setSidebarOpen } = useOutletContext() || {};
  const fileInputRef = useRef(null);
  const fetchSeq = useRef(0);
  const countsKeyRef = useRef(null);

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({
    all: 0,
    "New lead": 0,
    "Under followup": 0,
    "Not required": 0,
    Won: 0,
    "No Response": 0,
  });
  const [loading, setLoading] = useState(true);

  const [activeStatus, setActiveStatus] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [colFilters, setColFilters] = useState(EMPTY_COLUMN_FILTERS);
  const [filterOptions, setFilterOptions] = useState({});
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortDir, setSortDir] = useState("desc");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 10;

  const [selectedIds, setSelectedIds] = useState([]);
  const [guideOpen, setGuideOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState("manual"); // "manual" | "import"
  const [editingLead, setEditingLead] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());
  const [submitting, setSubmitting] = useState(false);

  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState("");
  const [exporting, setExporting] = useState(false);

  // Estimate / Proposal documents
  const [docPending, setDocPending] = useState(EMPTY_DOCS); // Files chosen in the form
  const [docRemoved, setDocRemoved] = useState({ estimate: false, proposal: false });
  const [uploads, setUploads] = useState({}); // { [leadId]: { [field]: percent } }
  const [viewer, setViewer] = useState(null); // { lead, field }
  const [remarksLead, setRemarksLead] = useState(null); // lead whose remark history is open

  // Keep the table row (and an open Edit form) in step with the remark history
  const handleRemarksChanged = useCallback((leadId, summary) => {
    setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, ...summary } : l)));
    setEditingLead((cur) => (cur && cur._id === leadId ? { ...cur, ...summary } : cur));
  }, []);
  const closeRemarks = useCallback(() => setRemarksLead(null), []);

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Distinct company/client/industry/location/incharge values for the filter dropdowns.
  // On failure the dropdowns keep their last loaded options.
  const loadFilterOptions = useCallback(
    () =>
      getLeadFilterOptions()
        .then(
          (res) =>
            res?.data &&
            setFilterOptions({
              ...res.data,
              incharge: (res.data.incharge || []).filter(
                (n) => !HIDDEN_INCHARGE_NAMES.includes(String(n).trim().toLowerCase())
              ),
            })
        )
        .catch(() => {}),
    []
  );

  useEffect(() => {
    loadFilterOptions();
  }, [loadFilterOptions]);

  const fetchLeads = useCallback(
    async ({ silent = false } = {}) => {
      const reqId = ++fetchSeq.current;
      // Silent refreshes follow a data change, so new company/location/etc. values may exist.
      if (silent) loadFilterOptions();
      // Counts change with every filter except status; skip the aggregation when merely paging or switching status.
      const countsKey = JSON.stringify([sourceFilter, colFilters, debouncedSearch, dateFrom, dateTo]);
      const withCounts = silent || countsKeyRef.current !== countsKey;
      if (!silent) setLoading(true);
      try {
        const res = await getLeads({
          status: activeStatus,
          source: sourceFilter,
          ...colFilters,
          dateFrom,
          dateTo,
          sort: sortDir,
          search: debouncedSearch,
          page,
          limit,
          withCounts: withCounts ? 1 : 0,
        });
        if (reqId !== fetchSeq.current) return; // a newer request superseded this one
        // Page vanished (e.g. last row on the last page deleted) -> step back
        if ((res.data || []).length === 0 && res.total > 0 && page > 1) {
          setPage(Math.max(1, res.totalPages || 1));
          return;
        }
        setLeads(res.data || []);
        setTotal(res.total || 0);
        if (res.counts) {
          setCounts(res.counts);
          countsKeyRef.current = countsKey;
        }
      } catch (err) {
        if (!silent && reqId === fetchSeq.current) toast.error(err.response?.data?.message || "Failed to load leads");
      } finally {
        if (!silent && reqId === fetchSeq.current) setLoading(false);
      }
    },
    [activeStatus, sourceFilter, colFilters, dateFrom, dateTo, sortDir, debouncedSearch, page, loadFilterOptions]
  );

  const colFilterSelects = useMemo(
    () =>
      COLUMN_FILTERS.map(({ key, all, icon, fixed }) => {
        const dbValues = filterOptions[key] || [];
        // Fixed lists (e.g. services) always show every option, plus any off-list values saved earlier
        const values = fixed
          ? [...fixed, ...dbValues.filter((v) => !fixed.some((f) => f.toLowerCase() === v.toLowerCase()))]
          : dbValues;
        const sel = colFilters[key];
        // Keep the current pick listed even if the last lead with that value was edited away
        const list =
          sel !== "All" && !values.some((v) => v.toLowerCase() === sel.toLowerCase()) ? [sel, ...values] : values;
        return {
          key,
          icon,
          options: [{ value: "All", label: all }, ...list.map((v) => ({ value: v, label: v }))],
        };
      }),
    [filterOptions, colFilters]
  );

  // Fixed services plus any custom services already saved on leads, so a custom one can be reused
  const serviceOptions = useMemo(
    () => mergeOptions(SERVICE_OPTIONS, filterOptions.service || []),
    [filterOptions.service]
  );
  const inchargeNames = useMemo(() => filterOptions.incharge || [], [filterOptions.incharge]);

  const setColFilter = (key, value) => {
    setColFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
    setSelectedIds([]);
  };

  const selectStatus = (value) => {
    setActiveStatus(value);
    setPage(1);
    setSelectedIds([]);
  };

  const narrowingFilters =
    sourceFilter !== "All" ||
    !!dateFrom ||
    !!dateTo ||
    !!debouncedSearch.trim() ||
    COLUMN_FILTERS.some((f) => colFilters[f.key] !== "All");
  const hasActiveFilters = narrowingFilters || activeStatus !== "All" || !!searchInput;

  const clearFilters = () => {
    setActiveStatus("All");
    setSourceFilter("All");
    setColFilters(EMPTY_COLUMN_FILTERS);
    setDateFrom("");
    setDateTo("");
    setSearchInput("");
    setPage(1);
    setSelectedIds([]);
  };

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    if (!socket) return;
    let timer;
    const onLeadUpdated = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchLeads({ silent: true }), 400);
    };
    socket.on("lead_updated", onLeadUpdated);
    return () => {
      clearTimeout(timer);
      socket.off("lead_updated", onLeadUpdated);
    };
  }, [socket, fetchLeads]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected = useMemo(
    () => leads.length > 0 && leads.every((l) => selectedSet.has(l._id)),
    [leads, selectedSet]
  );

  const toggleSelectAll = () =>
    setSelectedIds(allVisibleSelected ? [] : leads.map((l) => l._id));

  const toggleSelectOne = useCallback((id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id])), []);

  // ---------- Estimate / Proposal ----------
  const patchLead = useCallback((updated) => {
    if (!updated?._id) return;
    setLeads((prev) => prev.map((l) => (l._id === updated._id ? { ...l, ...updated } : l)));
    setViewer((v) => (v && v.lead._id === updated._id ? { ...v, lead: { ...v.lead, ...updated } } : v));
  }, []);

  const setUploadPct = useCallback((leadId, field, pct) => {
    setUploads((u) => {
      const forLead = { ...u[leadId] };
      if (pct === null) delete forLead[field];
      else forLead[field] = pct;
      const next = { ...u };
      if (Object.keys(forLead).length) next[leadId] = forLead;
      else delete next[leadId];
      return next;
    });
  }, []);

  const handleUploadFile = useCallback(
    async (lead, field, file) => {
      const label = fileLabel(field);
      setUploadPct(lead._id, field, 0);
      try {
        const res = await uploadLeadFile(lead._id, field, file, (pct) => setUploadPct(lead._id, field, pct));
        patchLead(res.data);
        toast.success(res.message || `${label} uploaded`);
      } catch (err) {
        toast.error(err.response?.data?.message || `Failed to upload ${label.toLowerCase()}`);
      } finally {
        setUploadPct(lead._id, field, null);
      }
    },
    [patchLead, setUploadPct]
  );

  const handleRemoveFile = useCallback(
    async (lead, field) => {
      try {
        const res = await deleteLeadFile(lead._id, field);
        patchLead(res.data);
        toast.success(res.message || `${fileLabel(field)} removed`);
      } catch (err) {
        toast.error(err.response?.data?.message || `Failed to remove ${fileLabel(field).toLowerCase()}`);
      }
    },
    [patchLead]
  );

  const openFileViewer = useCallback((lead, field) => setViewer({ lead, field }), []);
  const handleDownloadFile = useCallback((lead, field) => downloadWithToast(lead._id, field, lead[field]), []);

  // Live copy from the table so socket refreshes show up in an open viewer.
  const viewerLead = viewer ? leads.find((l) => l._id === viewer.lead._id) || viewer.lead : null;

  const resetDocs = () => {
    setDocPending(EMPTY_DOCS);
    setDocRemoved({ estimate: false, proposal: false });
  };

  // Apply the form's document changes to a saved lead; returns error lines.
  const syncLeadDocs = async (saved) => {
    const failures = [];
    for (const { key, label } of LEAD_FILE_FIELDS) {
      try {
        if (docPending[key]) await uploadLeadFile(saved._id, key, docPending[key]);
        else if (docRemoved[key] && saved[key]?.url) await deleteLeadFile(saved._id, key);
      } catch (err) {
        failures.push(`${label}: ${err.response?.data?.message || "upload failed"}`);
      }
    }
    return failures;
  };

  const openAddModal = (tab = "manual") => {
    setEditingLead(null);
    resetDocs();
    setForm(EMPTY_FORM());
    setImportRows([]);
    setImportFileName("");
    setModalTab(tab);
    setModalOpen(true);
  };

  const openEditModal = useCallback((lead) => {
    setEditingLead(lead);
    setDocPending(EMPTY_DOCS);
    setDocRemoved({ estimate: false, proposal: false });
    setForm({
      date: toInputDate(lead.date || lead.createdAt),
      clientName: lead.clientName || "",
      name: lead.name || "",
      industry: lead.industry || "",
      phone: lead.phone || "",
      location: lead.location || "",
      interest: lead.interest || "",
      service: toServices(lead.service),
      dealValue: Number(lead.dealValue) > 0 ? String(lead.dealValue) : "",
      source: lead.source || DEFAULT_SOURCE,
      status: lead.status || DEFAULT_STATUS,
      column12: lead.column12 || "",
      notes: "", // in edit mode this box adds a NEW remark; history is kept server-side
    });
    setModalTab("manual");
    setModalOpen(true);
  }, []);

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditingLead(null);
  };

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, submitting]);

  const handleSaveLead = async (e) => {
    e.preventDefault();
    if (!form.phone.trim()) {
      toast.error("Please enter contact number");
      return;
    }
    setSubmitting(true);
    try {
      // Editing: the Remarks box is appended to the history (newRemark) instead of replacing it
      const { notes, ...rest } = form;
      // A typed incharge that matches an existing name (any case) reuses that spelling
      const typed = rest.column12.trim().replace(/\s+/g, " ");
      rest.column12 = inchargeNames.find((n) => n.toLowerCase() === typed.toLowerCase()) || typed;
      const res = editingLead
        ? await updateLead(editingLead._id, { ...rest, newRemark: notes.trim() })
        : await createLead({ ...rest, notes });
      const failures = res?.data?._id ? await syncLeadDocs(res.data) : [];
      if (failures.length) {
        toast.error(`Lead saved, but ${failures.join(" · ")}`, { duration: 6000 });
      } else {
        toast.success(editingLead ? "Lead updated" : "Lead added");
      }
      setModalOpen(false);
      setEditingLead(null);
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save lead");
    } finally {
      setSubmitting(false);
    }
  };

  const handleInlineStatusChange = useCallback(async (lead, nextStatus) => {
    if (lead.status === nextStatus) return;
    const previous = lead.status;
    setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, status: nextStatus } : i)));
    try {
      await updateLead(lead._id, { status: nextStatus });
      toast.success(`Status updated to ${nextStatus}`);
      fetchLeads({ silent: true });
    } catch (err) {
      setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, status: previous } : i)));
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  }, [fetchLeads]);

  const handleInlineServiceChange = useCallback(async (lead, nextService) => {
    const previous = lead.service;
    setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, service: nextService } : i)));
    try {
      await updateLead(lead._id, { service: nextService });
      toast.success(nextService.length ? `Services updated (${nextService.length})` : "Services cleared");
      fetchLeads({ silent: true });
    } catch (err) {
      setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, service: previous } : i)));
      toast.error(err.response?.data?.message || "Failed to update service");
    }
  }, [fetchLeads]);

  const handleInlineInchargeChange = useCallback(async (lead, nextIncharge) => {
    const previous = lead.column12 || "";
    if (previous === nextIncharge) return;
    setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, column12: nextIncharge } : i)));
    try {
      await updateLead(lead._id, { column12: nextIncharge });
      toast.success(nextIncharge ? `Incharge set to ${nextIncharge}` : "Incharge cleared");
      fetchLeads({ silent: true }); // also refreshes the incharge name list
    } catch (err) {
      setLeads((prev) => prev.map((i) => (i._id === lead._id ? { ...i, column12: previous } : i)));
      toast.error(err.response?.data?.message || "Failed to update incharge");
    }
  }, [fetchLeads]);

  const handleDeleteLead = useCallback(async (id) => {
    try {
      await deleteLead(id);
      setSelectedIds((prev) => prev.filter((i) => i !== id));
      toast.success("Lead deleted");
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete lead");
    }
  }, [fetchLeads]);

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await bulkDeleteLeads(selectedIds);
      toast.success(`Deleted ${res.deletedCount || selectedIds.length} lead(s)`);
      setSelectedIds([]);
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Bulk delete failed");
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseCsvText(String(ev.target?.result || ""));
      if (parsed.length === 0) {
        toast.error("No valid rows found in CSV file");
        setImportRows([]);
        return;
      }
      setImportRows(parsed);
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const csvContent = [
      "Date,Company Name,Client Name,Industry Type,Contact Number,Location,Requirements,Services,Expected Value,Lead Source,Status,Incharge,Remarks",
      "2026-01-15,Sri Textiles,Arjun Kumar,Retail,9876543210,Chennai,Social media marketing,Digital Marketing | SEO,25000,Ads,New lead,,Interested in monthly retainer",
      "2026-01-16,Bright Academy,Priya S,Education,9840111223,Coimbatore,Website development,Website Development,40000,Website,Under followup,,Requested quotation",
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "leads-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const baseParams = {
        status: activeStatus,
        source: sourceFilter,
        ...colFilters,
        dateFrom,
        dateTo,
        sort: sortDir,
        search: debouncedSearch,
        limit: 100,
        withCounts: 0,
      };
      const first = await getLeads({ ...baseParams, page: 1 });
      const allLeads = [...(first.data || [])];
      const pages = first.totalPages || 1;
      for (let p = 2; p <= pages; p += 1) {
        const next = await getLeads({ ...baseParams, page: p });
        if (next.data?.length) allLeads.push(...next.data);
      }

      if (allLeads.length === 0) {
        toast.error("No leads to export");
        return;
      }

      const headers = [
        "Date",
        "Company Name",
        "Client Name",
        "Industry Type",
        "Contact Number",
        "Location",
        "Requirements",
        "Services",
        "Expected Value",
        "Lead Source",
        "Status",
        "Incharge",
        "Remarks",
      ];
      const rows = allLeads.map((lead) => {
        const dt = lead.date ? new Date(lead.date) : null;
        const dateStr = dt && !Number.isNaN(dt.getTime()) ? localISODate(dt) : "";
        return [
          dateStr,
          lead.clientName,
          lead.name,
          lead.industry,
          lead.phone,
          lead.location,
          lead.interest,
          toServices(lead.service).join(" | "),
          Number(lead.dealValue) > 0 ? lead.dealValue : "",
          lead.source,
          lead.status,
          lead.column12,
          lead.notes,
        ]
          .map(escapeCsvCell)
          .join(",");
      });

      const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `leads-export-${todayISO()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${allLeads.length} lead${allLeads.length === 1 ? "" : "s"} to CSV`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to export leads");
    } finally {
      setExporting(false);
    }
  };

  const handleImportSubmit = async () => {
    if (importRows.length === 0) {
      toast.error("Please select a CSV file with lead rows first");
      return;
    }
    setSubmitting(true);
    try {
      const res = await importLeads(importRows);
      toast.success(
        res.skippedCount
          ? `Imported ${res.insertedCount} leads (${res.skippedCount} skipped)`
          : `Imported ${res.insertedCount} leads`
      );
      setModalOpen(false);
      setImportRows([]);
      setImportFileName("");
      await fetchLeads({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || "Import failed");
    } finally {
      setSubmitting(false);
    }
  };

  const validImportCount = useMemo(
    () => importRows.filter((r) => r.phone.trim()).length,
    [importRows]
  );

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIndex = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIndex = Math.min(page * limit, total);

  // Counts follow every filter except status; clicking a card filters by that status.
  const statCards = [
    { status: "All", label: "Total Leads", icon: FiInbox, theme: "indigo", hint: "All entries" },
    { status: "New lead", label: "New lead", theme: "amber", hint: "Awaiting follow-up" },
    { status: "Under followup", label: "Under followup", theme: "blue", hint: "Follow-up in progress" },
    { status: "Not required", label: "Not required", theme: "rose", hint: "No longer needed" },
    { status: "Won", label: "Won", theme: "emerald", hint: "Closed deals" },
    { status: "No Response", label: "No Response", theme: "slate", hint: "Not responding" },
  ].map((c) => ({ ...c, icon: c.icon || STATUS_ICON[c.status] })).map((card) => {
    const value = (card.status === "All" ? counts.all : counts[card.status]) || 0;
    if (!narrowingFilters) return { ...card, value };
    const pct = counts.all ? Math.round((value / counts.all) * 100) : 0;
    return { ...card, value, hint: card.status === "All" ? "Matching your filters" : `${pct}% of filtered leads` };
  });

  const COLS = 16;

  return (
    <div className="p-2 sm:p-3 max-w-[1440px] mx-auto space-y-3">
      {/* Header */}
      <div className="relative rounded-xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-white via-white to-emerald-50/60 dark:from-[#171717] dark:via-[#171717] dark:to-emerald-500/[0.07] px-3 sm:px-4 py-2.5">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
          <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-emerald-400/15 blur-3xl" />
        </div>
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-3">
            {/* Navbar is hidden on this page, so mobile needs its own sidebar toggle */}
            {setSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden -mr-2 p-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                title="Open Sidebar"
              >
                <FiMenu className="w-4 h-4" />
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/30">
              <FiTarget className="w-3.5 h-3.5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold leading-tight text-slate-900 dark:text-white tracking-tight">Leads</h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                Capture, qualify and convert — your whole pipeline in one place.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CrmPeriodFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={({ dateFrom: df, dateTo: dt }) => {
                setDateFrom(df);
                setDateTo(dt);
                setPage(1);
                setSelectedIds([]);
              }}
            />
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              title="Export filtered leads to CSV"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 backdrop-blur text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-white dark:hover:bg-white/10 hover:shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FiDownload className="w-3.5 h-3.5" />
              {exporting ? "Exporting..." : "Export CSV"}
            </button>
            <button
              type="button"
              onClick={() => openAddModal("import")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 backdrop-blur text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-white dark:hover:bg-white/10 hover:shadow-sm transition-all cursor-pointer"
            >
              <FiUpload className="w-3.5 h-3.5" />
              Import
            </button>
            <button
              type="button"
              onClick={() => openAddModal("manual")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-semibold shadow-md shadow-emerald-600/25 hover:shadow-emerald-600/40 hover:-translate-y-px transition-all cursor-pointer"
            >
              <FiPlus className="w-3.5 h-3.5" />
              Add Lead
            </button>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {statCards.map((card) => {
          const isActive = activeStatus !== "All" && activeStatus === card.status;
          return (
            <StatCard
              loading={loading && leads.length === 0}
              key={card.label}
              {...card}
              active={isActive}
              dimmed={activeStatus !== "All" && !isActive && card.status !== "All"}
              onClick={() => selectStatus(isActive ? "All" : card.status)}
              title={isActive ? "Show all statuses" : `Show ${card.label.toLowerCase()}`}
            />
          );
        })}
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-[#161616] rounded-xl border border-slate-200/80 dark:border-white/10 shadow-sm overflow-hidden">
        {/* Toolbar */}
        {/* One row on wide screens; wraps on smaller ones */}
        <div className="p-2.5 sm:p-3 flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-white/10">
          <div className="relative w-full sm:w-40 shrink-0">
            <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search leads…"
              className={`${inputCls} !pl-7 !h-6 !text-[10px] !py-0 !rounded-full`}
            />
          </div>

          <div className="shrink-0">
            <DateFilter
              from={dateFrom}
              to={dateTo}
              sort={sortDir}
              onChange={(patch) => {
                if ("from" in patch) setDateFrom(patch.from);
                if ("to" in patch) setDateTo(patch.to);
                if ("sort" in patch) setSortDir(patch.sort);
                setPage(1);
                setSelectedIds([]);
              }}
            />
          </div>

          <div className="flex-1 min-w-32.5">
            <CustomSelect
              compact
              dense
              value={activeStatus}
              onChange={selectStatus}
              options={STATUS_TABS.map((tab) => ({
                value: tab.key,
                label: tab.label,
                icon: tab.key === "All" ? FiInbox : STATUS_ICON[tab.key],
                iconClass: STATUS_ICON_TINT[tab.key],
                count: tab.key === "All" ? counts.all : counts[tab.key] || 0,
              }))}
            />
          </div>

          {colFilterSelects.map(({ key, icon, options }) => (
            <div key={key} className="flex-1 min-w-28.75">
              <CustomSelect
                compact
                dense
                searchable
                icon={icon}
                value={colFilters[key]}
                onChange={(v) => setColFilter(key, v)}
                options={options}
              />
            </div>
          ))}

          <div className="flex-1 min-w-26.25">
            <CustomSelect
              compact
              dense
              icon={FiFilter}
              value={sourceFilter}
              onChange={(v) => {
                setSourceFilter(v);
                setPage(1);
                setSelectedIds([]);
              }}
              options={[{ value: "All", label: "All Sources" }, ...SOURCE_SELECT]}
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              title="Clear all filters"
              className="shrink-0 inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              <FiX className="w-3 h-3" />
              Clear
            </button>
          )}

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="shrink-0 inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[10px] font-semibold transition-colors cursor-pointer"
            >
              <FiTrash2 className="w-3 h-3" />
              Delete ({selectedIds.length})
            </button>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="lead-table w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2 pl-3 pr-1.5 w-8">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                </th>
                {[
                  "Date",
                  "Company Name",
                  "Client Name",
                  "Industry Type",
                  "Contact Number",
                  "Location",
                  "Requirements",
                  "Services",
                  "Expected Value",
                  "Lead Source",
                  "Status",
                  "Estimate",
                  "Proposal",
                  "Incharge",
                  "Remarks",
                ].map((h) => (
                  <th key={h} className="py-2 px-2.5 whitespace-nowrap">
                    {h}
                  </th>
                ))}
                <th className="py-2 pr-3 pl-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-[11px]">
              {loading && leads.length === 0 ? (
                <TableSkeleton rows={10} cols={COLS + 1} checkbox />
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={COLS + 1} className="py-10 text-center">
                    <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mb-4">
                      <FiInbox className="w-7 h-7 text-slate-400" />
                    </div>
                    <p className="text-base font-semibold text-slate-800 dark:text-slate-100">No leads found</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Try changing filters, or add your first lead to get started.
                    </p>
                    <div className="mt-5 flex items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openAddModal("import")}
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        Import Leads
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddModal("manual")}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                      >
                        + Add Lead
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <LeadRow
                    key={lead._id}
                    lead={lead}
                    isChecked={selectedSet.has(lead._id)}
                    onToggle={toggleSelectOne}
                    onStatusChange={handleInlineStatusChange}
                    onServiceChange={handleInlineServiceChange}
                    serviceOptions={serviceOptions}
                    inchargeNames={inchargeNames}
                    onInchargeChange={handleInlineInchargeChange}
                    onOpenRemarks={setRemarksLead}
                    onEdit={openEditModal}
                    onDelete={handleDeleteLead}
                    uploadState={uploads[lead._id]}
                    onOpenFile={openFileViewer}
                    onUploadFile={handleUploadFile}
                    onDownloadFile={handleDownloadFile}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <Pager
          page={page}
          totalPages={totalPages}
          total={total}
          start={startIndex}
          end={endIndex}
          noun="leads"
          onPage={setPage}
        />
      </div>

      {/* Estimate / Proposal full-screen viewer */}
      {viewer && viewerLead && (
        <LeadFileViewer
          lead={viewerLead}
          field={viewer.field}
          uploading={uploads[viewerLead._id]?.[viewer.field]}
          onFieldChange={(field) => setViewer((v) => (v ? { ...v, field } : v))}
          onClose={() => setViewer(null)}
          onUpload={(field, file) => handleUploadFile(viewerLead, field, file)}
          onRemove={(field) => handleRemoveFile(viewerLead, field)}
        />
      )}

      {/* Remarks history (opens above the Edit modal too) */}
      {remarksLead && (
        <LeadRemarksModal
          key={remarksLead._id}
          lead={remarksLead}
          onClose={closeRemarks}
          onChanged={(summary) => handleRemarksChanged(remarksLead._id, summary)}
        />
      )}

      {/* Add / Edit / Import Modal */}
      {modalOpen && (
        <div
          className="lead-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="lead-modal-card w-full max-w-3xl max-h-[92vh] flex flex-col bg-white dark:bg-[#161616] rounded-xl border border-slate-200/80 dark:border-white/10 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.35)] overflow-hidden">
            {/* Header */}
            <div className="px-5 sm:px-6 pt-4 border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-start justify-between gap-3 pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/15 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-400/20 flex items-center justify-center shrink-0">
                    {modalTab === "import" ? <FiUpload className="w-4 h-4" /> : editingLead ? <FiEdit2 className="w-4 h-4" /> : <FiPlus className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold tracking-tight leading-5 text-slate-900 dark:text-white">
                      {editingLead ? "Edit Lead" : modalTab === "import" ? "Import Leads" : "New Lead"}
                    </h2>
                    <p className="text-[12px] leading-4 text-slate-500 dark:text-slate-400 truncate">
                      {editingLead
                        ? [editingLead.clientName, editingLead.name, editingLead.phone].filter(Boolean).join(" · ")
                        : modalTab === "import"
                          ? "Bulk upload leads from a CSV file"
                          : "Capture the enquiry details. Only Contact Number is required."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close"
                  className="p-1.5 -mr-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>

              {!editingLead && (
                <div className="flex gap-5 -mb-px">
                  {[
                    { key: "manual", label: "Add manually", icon: FiEdit2 },
                    { key: "import", label: "Import CSV", icon: FiUpload },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setModalTab(t.key)}
                      className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 text-[12px] font-medium transition-colors cursor-pointer ${
                        modalTab === t.key
                          ? "border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300"
                          : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      <t.icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {modalTab === "manual" ? (
              <form onSubmit={handleSaveLead} className="flex flex-col min-h-0">
                <div className="px-5 sm:px-6 py-5 space-y-4 overflow-y-auto bg-slate-50/70 dark:bg-[#111]">
                  <FormSection icon={FiBriefcase} title="Client details" desc="Who the enquiry is from">
                    <Field label="Company Name" icon={FiBriefcase}>
                      <input type="text" autoFocus value={form.clientName} onChange={setField("clientName")} placeholder="e.g. Sri Textiles" className={`${inputCls} !pl-8`} />
                    </Field>
                    <Field label="Client Name" icon={FiUser}>
                      <input type="text" value={form.name} onChange={setField("name")} placeholder="Contact person" className={`${inputCls} !pl-8`} />
                    </Field>
                    <Field label="Contact Number" icon={FiPhone} required>
                      <input type="tel" required value={form.phone} onChange={setField("phone")} placeholder="10-digit mobile number" className={`${inputCls} !pl-8`} />
                    </Field>
                    <Field label="Industry Type" icon={FiLayers}>
                      <input type="text" value={form.industry} onChange={setField("industry")} placeholder="e.g. Retail, Education" className={`${inputCls} !pl-8`} />
                    </Field>
                    <Field label="Location" icon={FiMapPin}>
                      <input type="text" value={form.location} onChange={setField("location")} placeholder="City / area" className={`${inputCls} !pl-8`} />
                    </Field>
                    <Field label="Enquiry Date" icon={FiCalendar}>
                      <input type="date" value={form.date} onChange={setField("date")} className={`${inputCls} !pl-8`} />
                    </Field>
                  </FormSection>

                  <FormSection icon={FiTarget} title="Opportunity" desc="What they need and what it's worth">
                    <Field label="Services" className="sm:col-span-2 lg:col-span-3">
                      <MultiSelect
                        icon={FiTag}
                        iconClass="text-teal-500"
                        allowCustom
                        customPlaceholder="Type a service name"
                        value={form.service}
                        options={serviceOptions}
                        onChange={(v) => setForm((f) => ({ ...f, service: v }))}
                        placeholder="Select one or more services"
                      />
                    </Field>
                    <Field label="Expected Value" icon={FiDollarSign}>
                      <input type="number" min="0" step="1" inputMode="numeric" value={form.dealValue} onChange={setField("dealValue")} placeholder="₹ 0" className={`${inputCls} !pl-8 tabular-nums`} />
                    </Field>
                    <Field label="Incharge">
                      <InchargeField
                        value={form.column12}
                        names={inchargeNames}
                        onChange={(v) => setForm((f) => ({ ...f, column12: v }))}
                      />
                    </Field>
                    <Field label="Requirements" icon={FiFileText} className="sm:col-span-2 lg:col-span-3">
                      <textarea rows={2} value={form.interest} onChange={setField("interest")} placeholder="What does the client need?" className={`${inputCls} !h-auto !pl-8 resize-none`} />
                    </Field>
                  </FormSection>

                  <FormSection icon={FiCheckCircle} title="Status & source" desc="Where the lead stands and how it reached you">
                    <div className="sm:col-span-2 lg:col-span-3">
                      <FieldLabel>Status</FieldLabel>
                      <ChipGroup
                        options={Object.keys(STATUS_STYLES)}
                        value={form.status}
                        onChange={(st) => setForm((f) => ({ ...f, status: st }))}
                        icons={STATUS_ICON}
                        tints={STATUS_ICON_TINT}
                        activeStyles={STATUS_STYLES}
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <FieldLabel>Lead Source</FieldLabel>
                      <ChipGroup
                        options={SOURCE_OPTIONS}
                        value={form.source}
                        onChange={(src) => setForm((f) => ({ ...f, source: src }))}
                        icons={SOURCE_ICON}
                        tints={SOURCE_ICON_TINT}
                        activeStyles={SOURCE_STYLES}
                      />
                    </div>
                  </FormSection>

                  <FormSection icon={FiPaperclip} title="Notes & documents" desc="Remarks, estimate and proposal (image or PDF)" cols="sm:grid-cols-2">
                    {editingLead && remarkCount(editingLead) > 0 && (
                      <div className="sm:col-span-2 flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/60 dark:border-amber-400/20 dark:bg-amber-500/[0.06] px-3 py-2.5">
                        <FaRegStickyNote className="w-3.5 h-3.5 mt-0.5 text-amber-500 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                            Latest remark
                            {editingLead.notesUpdatedAt && (
                              <span className="inline-flex items-center gap-1 font-normal normal-case tracking-normal text-slate-500 dark:text-slate-400 tabular-nums">
                                <FiClock className="w-2.5 h-2.5" />
                                {formatDateTime(editingLead.notesUpdatedAt)}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[12px] text-slate-700 dark:text-slate-300 line-clamp-2 whitespace-pre-wrap break-words">
                            {editingLead.notes || <span className="italic text-slate-400">Cleared</span>}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRemarksLead(editingLead)}
                          className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-500/10 cursor-pointer"
                        >
                          View all ({remarkCount(editingLead)})
                        </button>
                      </div>
                    )}
                    <Field label={editingLead ? "Add Remark" : "Remarks"} icon={FaRegStickyNote} className="sm:col-span-2">
                      <textarea
                        rows={2}
                        value={form.notes}
                        onChange={setField("notes")}
                        placeholder={editingLead ? "New follow-up remark (saved with date & time)" : "Add remarks (optional)"}
                        className={`${inputCls} !h-auto !pl-8 resize-none`}
                      />
                    </Field>
                    {LEAD_FILE_FIELDS.map(({ key }) => (
                      <LeadFilePicker
                        key={key}
                        field={key}
                        existing={editingLead?.[key]}
                        pending={docPending[key]}
                        removed={docRemoved[key]}
                        onPick={(file) => setDocPending((p) => ({ ...p, [key]: file }))}
                        onClear={() =>
                          docPending[key]
                            ? setDocPending((p) => ({ ...p, [key]: null }))
                            : setDocRemoved((r) => ({ ...r, [key]: true }))
                        }
                        onUndoRemove={() => setDocRemoved((r) => ({ ...r, [key]: false }))}
                      />
                    ))}
                  </FormSection>
                </div>

                <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-3 border-t border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161616]">
                  <p className="text-[11px] text-slate-400 hidden sm:block">
                    <span className="text-rose-500">*</span> Required · <kbd className="px-1 py-px rounded border border-slate-200 dark:border-white/10 text-[10px] font-medium">Esc</kbd> to close
                  </p>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-transparent text-slate-700 dark:text-slate-200 text-[12.5px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[12.5px] font-medium shadow-sm shadow-emerald-900/10 transition-colors cursor-pointer"
                    >
                      <FiCheck className="w-3.5 h-3.5" />
                      {submitting
                        ? docPending.estimate || docPending.proposal
                          ? "Uploading…"
                          : "Saving…"
                        : editingLead
                          ? "Save Changes"
                          : "Create Lead"}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a <strong>.csv</strong> with columns{" "}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Date, Company Name, Client Name, Industry Type, Contact Number, Location, Requirements, Services (separate with |), Expected Value, Lead Source,
                      Status, Incharge, Remarks
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                  >
                    <FiDownload className="w-3.5 h-3.5" />
                    Sample CSV
                  </button>
                </div>

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 dark:border-white/15 rounded-2xl p-8 text-center hover:border-emerald-500/60 hover:bg-emerald-50/30 dark:hover:bg-emerald-500/5 transition-colors cursor-pointer"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <FiFileText className="w-8 h-8 mx-auto text-emerald-600 dark:text-emerald-400 mb-2" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {importFileName || "Click to choose a CSV file"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Supports UTF-8 CSV exported from Excel or Google Sheets</p>
                </div>

                {importRows.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 dark:bg-white/5 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-between">
                      <span>Preview ({validImportCount} valid leads ready)</span>
                      {importRows.length > validImportCount && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {importRows.length - validImportCount} missing Contact Number
                        </span>
                      )}
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 text-xs">
                      {importRows.slice(0, 5).map((r, i) => (
                        <div key={i} className="px-3 py-2 flex items-center justify-between gap-3">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {r.clientName || r.name || "—"}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">{r.phone || "—"}</span>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">{r.source}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting || validImportCount === 0}
                    onClick={handleImportSubmit}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {submitting ? "Importing..." : `Import ${validImportCount || ""} Leads`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Guide */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
        {guideOpen && (
          <div className="w-[300px] max-w-[calc(100vw-2.5rem)] max-h-[70vh] flex flex-col rounded-2xl bg-white dark:bg-[#181818] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white">
              <div>
                <p className="text-sm font-bold">Leads Guide</p>
                <p className="text-[11px] text-white/80">What you can do on this page</p>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-3 space-y-1">
              {GUIDE_STEPS.map((step, i) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="flex gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-white">
                        {i + 1}. {step.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-400 flex items-center gap-1.5">
              <FiCheck className="w-3.5 h-3.5 text-emerald-500" />
              Changes sync live across your team.
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="inline-flex items-center gap-2 pl-3 pr-3.5 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          {guideOpen ? <FiX className="w-4 h-4" /> : <FiHelpCircle className="w-4 h-4" />}
          {guideOpen ? "Close" : "Guide"}
        </button>
      </div>
    </div>
  );
};

export default Leads;
