import { useEffect } from "react";
import { FiSearch, FiX } from "react-icons/fi";

// "app-field" opts out of the app-wide borderless input style
export const inputClass = "app-field h-10 w-full text-sm";

const BUTTONS = {
  primary: "bg-blue-600 text-white hover:bg-blue-700",
  secondary: "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
  dangerOutline: "bg-white border border-red-200 text-red-600 hover:bg-red-50",
};

export const Button = ({ variant = "primary", className = "", type = "button", ...props }) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${BUTTONS[variant]} ${className}`}
    {...props}
  />
);

export const Card = ({ title, subtitle, action, children, className = "" }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
    {title && (
      <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </header>
    )}
    {children}
  </section>
);

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
      <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
    </div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);

const PILLS = {
  Active: ["bg-emerald-50 text-emerald-700", "bg-emerald-500"],
  Suspended: ["bg-red-50 text-red-700", "bg-red-500"],
  Inactive: ["bg-amber-50 text-amber-700", "bg-amber-500"],
  Relieved: ["bg-slate-100 text-slate-600", "bg-slate-400"],
};

// Always the word as well as the colour
export const StatusPill = ({ status }) => {
  const label = status === "active" ? "Active" : status === "suspended" ? "Suspended" : status;
  const [pill, dot] = PILLS[label] || PILLS.Relieved;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${pill}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
};

export const SearchInput = ({ value, onChange, placeholder }) => (
  <div className="relative w-full sm:w-72">
    <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={15} />
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className={`${inputClass} app-field-icon-l`}
    />
  </div>
);

export const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-xs font-semibold text-slate-600 mb-1.5">{label}</span>
    {children}
    {hint && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
  </label>
);

export const TableHead = ({ columns }) => (
  <thead>
    <tr>
      {columns.map(([label, align = "text-left"]) => (
        <th
          key={label}
          scope="col"
          className={`px-5 py-3 text-xs uppercase tracking-wider !bg-slate-50 !text-slate-500 !font-semibold ${align}`}
        >
          {label}
        </th>
      ))}
    </tr>
  </thead>
);

export const Message = ({ children }) => <p className="px-5 py-10 text-center text-sm text-slate-500">{children}</p>;

// A centred dialog, or a panel from the right with variant="drawer". Escape and the backdrop close it.
export const Panel = ({ title, onClose, variant = "modal", children }) => {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const drawer = variant === "drawer";
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-[rgba(2,6,23,0.45)] ${drawer ? "justify-end" : "items-center justify-center p-4"}`}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-white flex flex-col shadow-xl ${drawer ? "w-full max-w-md h-full" : "w-full max-w-lg max-h-[90dvh] rounded-2xl"}`}
      >
        <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <FiX size={17} />
          </button>
        </header>
        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};
