// Building blocks of the settings page: a card per section, a row per setting.
// Colours use the theme-* classes and slate variables, which follow dark mode by themselves.

export const Section = ({ title, description, icon, badge, action, footer, children }) => (
  <section className="theme-bg-card border theme-border rounded-2xl shadow-sm overflow-hidden">
    <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b theme-border">
      <div className="flex items-center gap-3 min-w-0">
        {icon}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-black">{title}</h2>
            {badge && (
              <span className="px-2 py-0.5 rounded-md border theme-border text-[9px] font-bold uppercase tracking-wide theme-text-secondary">
                {badge}
              </span>
            )}
          </div>
          {description && <p className="text-xs theme-text-secondary mt-0.5">{description}</p>}
        </div>
      </div>
      {action}
    </header>
    <div className="divide-y divide-slate-100">{children}</div>
    {footer && (
      <footer className="flex flex-wrap items-center justify-end gap-2 px-5 py-3 border-t theme-border bg-slate-50">
        {footer}
      </footer>
    )}
  </section>
);

// Name of the setting on the left, its control on the right (stacked on phones)
export const Row = ({ label, hint, children }) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-6 px-5 py-4">
    <div className="min-w-0 sm:flex-1">
      <p className="text-[13px] font-bold">{label}</p>
      {hint && <p className="text-[11.5px] leading-relaxed theme-text-secondary mt-0.5">{hint}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2 sm:justify-end sm:max-w-[65%]">{children}</div>
  </div>
);

export const Button = ({ variant = "secondary", type = "button", className = "", ...props }) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
      variant === "primary" ? "bg-blue-600 text-white" : "border theme-border theme-text-secondary hover:bg-slate-50"
    } ${className}`}
    {...props}
  />
);

export const Toggle = ({ checked, onChange, disabled, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className="relative h-6 w-11 shrink-0 rounded-full cursor-pointer transition-colors disabled:opacity-60"
    style={{ backgroundColor: checked ? "var(--accent-color)" : "var(--color-slate-300)" }}
  >
    <span
      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full shadow transition-transform ${checked ? "translate-x-5" : ""}`}
      style={{ backgroundColor: "#ffffff" }}
    />
  </button>
);

// One choice out of a few, shown side by side
export const Segmented = ({ options, value, onChange, label }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-xl border theme-border bg-slate-50">
    {options.map(({ value: option, label: text, icon: Icon }) => (
      <button
        key={option}
        type="button"
        role="radio"
        aria-checked={value === option}
        onClick={() => onChange(option)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
          value === option ? "theme-bg-accent-subtle theme-border-accent theme-text-accent" : "border-transparent theme-text-secondary"
        }`}
      >
        {Icon && <Icon size={14} />}
        {text}
      </button>
    ))}
  </div>
);
