import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LuX, LuChevronDown, LuSearch, LuCheck, LuLoaderCircle } from "react-icons/lu";
import { getClientIconComponent } from "../../../../utils/clientHelpers";
import { statusTone, statusLabel } from "../shootConfig";
import { avatarUrl, initials } from "../shootUtils";
import { useOutsideClick, useOverlay } from "../shootHooks";

const AVATAR_TONES = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#e11d48", "#a855f7", "#14b8a6", "#f97316"];
const toneForName = (name) => {
  let hash = 0;
  for (const char of String(name || "")) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
};

const stop = (event) => event.stopPropagation();

/* Layers ------------------------------------------------------------------ */

export function Layer({ children }) {
  return createPortal(
    <div className="shoot-ui sc-layer" onClick={stop} onPointerDown={stop}>
      {children}
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, width = "40rem", label, children }) {
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <Layer>
      <div className="sc-overlay" onClick={onClose} aria-hidden="true" />
      <aside className="sc-drawer" role="dialog" aria-modal="true" aria-label={label} style={{ "--drawer-width": width }}>
        {children}
      </aside>
    </Layer>
  );
}

export function DrawerHeader({ title, subtitle, onClose, children, leading }) {
  return (
    <div className="sc-drawer-head">
      {leading}
      <div className="min-w-0 flex-1">
        {children || (
          <>
            <h2 className="sc-overlay-title">{title}</h2>
            {subtitle && <p className="sc-overlay-sub">{subtitle}</p>}
          </>
        )}
      </div>
      <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" onClick={onClose} aria-label="Close">
        <LuX />
      </button>
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, icon: Icon, width = "34rem", footer, children, tone }) {
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <Layer>
      <div className="sc-overlay" onClick={onClose} aria-hidden="true" />
      <div className="sc-modal-shell">
        <div className="sc-modal" role="dialog" aria-modal="true" aria-label={title} style={{ "--modal-width": width }}>
          <div className="sc-modal-grip" />
          <div className="sc-modal-head">
            {Icon && (
              <span className="sc-timeline-icon shrink-0" style={{ "--tone": tone || "var(--s-accent)" }}>
                <Icon />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="sc-overlay-title">{title}</h2>
              {subtitle && <p className="sc-overlay-sub">{subtitle}</p>}
            </div>
            <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" onClick={onClose} aria-label="Close">
              <LuX />
            </button>
          </div>
          <div className="sc-modal-body">{children}</div>
          {footer && <div className="sc-modal-foot">{footer}</div>}
        </div>
      </div>
    </Layer>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = "Confirm", danger, busy, icon, children }) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      icon={icon}
      tone={danger ? "#ef4444" : undefined}
      width="28rem"
      footer={
        <>
          <button type="button" className="sc-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`sc-btn ${danger ? "sc-btn-danger-solid" : "sc-btn-primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && <Spinner />}
            {confirmLabel}
          </button>
        </>
      }
    >
      {message && <p className="sc-body text-[0.8125rem] leading-relaxed">{message}</p>}
      {children}
    </Modal>
  );
}

/* Popover / menu ---------------------------------------------------------- */

const PopoverContext = React.createContext(null);

export function Popover({ anchorRef, open, onClose, children, align = "start", width, matchWidth = false, className = "" }) {
  const parentPopover = useContext(PopoverContext);
  const popRef = useRef(null);
  const childRefs = useRef(new Set());
  useOutsideClick(open, [popRef, anchorRef], onClose, childRefs);

  const registerChild = useCallback(
    (ref) => {
      childRefs.current.add(ref);
      const unregisterParent = parentPopover?.registerChild(ref);
      return () => {
        childRefs.current.delete(ref);
        unregisterParent?.();
      };
    },
    [parentPopover],
  );

  useEffect(() => {
    if (!open || !parentPopover) return undefined;
    return parentPopover.registerChild(popRef);
  }, [open, parentPopover]);

  const contextValue = useMemo(() => ({ registerChild }), [registerChild]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const anchor = anchorRef.current;
      const pop = popRef.current;
      if (!anchor || !pop) return;
      const rect = anchor.getBoundingClientRect();
      if (matchWidth) pop.style.minWidth = `${Math.max(rect.width, 208)}px`;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const popWidth = pop.offsetWidth;
      const popHeight = pop.offsetHeight;
      let left = align === "end" ? rect.right - popWidth : rect.left;
      left = Math.max(8, Math.min(left, viewportWidth - popWidth - 8));
      let top = rect.bottom + 6;
      if (top + popHeight > viewportHeight - 8 && rect.top - popHeight - 6 > 8) top = rect.top - popHeight - 6;
      top = Math.max(8, Math.min(top, viewportHeight - popHeight - 8));
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    };
    place();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    if (observer && popRef.current) observer.observe(popRef.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align, matchWidth, anchorRef]);

  if (!open) return null;
  return createPortal(
    <PopoverContext.Provider value={contextValue}>
      <div className="shoot-ui" onClick={stop} onPointerDown={stop}>
        <div ref={popRef} className={`sc-popover ${className}`} style={{ width, top: -9999, left: -9999 }} role="dialog">
          {children}
        </div>
      </div>
    </PopoverContext.Provider>,
    document.body,
  );
}

export function Menu({ anchorRef, open, onClose, items, align = "end", width = "14rem" }) {
  return (
    <Popover anchorRef={anchorRef} open={open} onClose={onClose} align={align} width={width}>
      <div role="menu">
        {items.filter(Boolean).map((item, index) =>
          item.type === "label" ? (
            <div key={`label-${index}`} className="sc-menu-label">
              {item.label}
            </div>
          ) : item.type === "divider" ? (
            <hr key={`divider-${index}`} className="sc-divider my-1" />
          ) : (
            <button
              key={item.key || item.label}
              type="button"
              role="menuitem"
              className={`sc-menu-item ${item.danger ? "is-danger" : ""}`}
              disabled={item.disabled}
              onClick={() => {
                onClose();
                item.onClick?.();
              }}
            >
              {item.icon && <item.icon />}
              {item.tone && <Dot tone={item.tone} />}
              <span className="sc-truncate flex-1">{item.label}</span>
              {item.hint && <span className="sc-muted text-[0.6875rem]">{item.hint}</span>}
            </button>
          ),
        )}
      </div>
    </Popover>
  );
}

/* Combobox (searchable select) -------------------------------------------- */

export function Combobox({
  value,
  onChange,
  options,
  placeholder = "Select",
  searchPlaceholder = "Search…",
  clearable = false,
  clearLabel = "None",
  disabled = false,
  invalid = false,
  emptyText = "No matches found",
  icon: Icon,
  align = "start",
  width,
  size,
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const anchorRef = useRef(null);
  const listRef = useRef(null);
  const selected = options.find((option) => option.value === value) || null;

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    const list = text
      ? options.filter((option) =>
          `${option.label} ${option.sub || ""} ${option.keywords || ""}`.toLowerCase().includes(text),
        )
      : options;
    return clearable && !text ? [{ value: "", label: clearLabel, isClear: true }, ...list] : list;
  }, [options, query, clearable, clearLabel]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const pick = (option) => {
    if (!option || option.disabled) return;
    onChange(option.value, option);
    close();
    anchorRef.current?.focus();
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(filtered[active]);
    } else if (event.key === "Tab") {
      close();
    }
  };

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`sc-combo ${size === "sm" ? "sc-combo-sm" : ""} ${invalid ? "is-invalid" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (open) close();
          else {
            setActive(0);
            setOpen(true);
          }
        }}
      >
        {Icon && <Icon className="sc-combo-icon" />}
        {selected ? <OptionVisual option={selected} small /> : null}
        <span className={`sc-truncate flex-1 ${selected ? "" : "sc-combo-placeholder"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <LuChevronDown className="sc-combo-chevron" />
      </button>
      <Popover anchorRef={anchorRef} open={open} onClose={close} align={align} width={width} matchWidth>
        <div className="sc-combo-search">
          <label className="sc-input-wrap">
            <LuSearch />
            <input
              autoFocus
              className="sc-input sc-input-sm"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
          </label>
        </div>
        <div ref={listRef} role="listbox">
          {filtered.length === 0 && <div className="px-3 py-4 text-center sc-subtle text-[0.75rem]">{emptyText}</div>}
          {filtered.map((option, index) => {
            const prevGroup = filtered
              .slice(0, index)
              .reverse()
              .find((item) => item.group)?.group || null;
            const showGroup = Boolean(option.group && option.group !== prevGroup);
            return (
              <React.Fragment key={option.value || `clear-${index}`}>
                {showGroup && <div className="sc-menu-label">{option.group}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  data-active={index === active}
                  disabled={option.disabled}
                  className={`sc-option ${index === active ? "is-active" : ""} ${option.value === value ? "is-selected" : ""}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => pick(option)}
                >
                  {option.isClear ? <span className="sc-option-blank" /> : <OptionVisual option={option} />}
                  <span className="min-w-0 flex-1">
                    <span className={`sc-option-label sc-truncate block ${option.isClear ? "sc-subtle" : ""}`}>
                      {option.label}
                    </span>
                    {option.sub && <span className="sc-option-sub sc-truncate block">{option.sub}</span>}
                  </span>
                  {option.badge}
                  {option.value === value && !option.isClear && <LuCheck className="sc-option-check" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </Popover>
    </>
  );
}

function OptionVisual({ option, small }) {
  if (option.user) return <Avatar user={option.user} size={small ? 1.25 : 1.75} />;
  if (option.client) return <ClientMark client={option.client} size={small ? 1.25 : 1.75} />;
  if (option.tone) return <Dot tone={option.tone} />;
  if (option.icon) return <option.icon className="sc-option-icon" />;
  return null;
}

/* Display ----------------------------------------------------------------- */

export function Avatar({ user, size = 1.75, statusTone, title }) {
  const url = avatarUrl(user);
  const [failedUrl, setFailedUrl] = useState(null);
  const name = user?.name || "";
  return (
    <span
      className="sc-avatar"
      style={{ "--size": `${size}rem`, "--tone": toneForName(name) }}
      title={title ?? name}
    >
      {url && failedUrl !== url ? <img src={url} alt="" loading="lazy" onError={() => setFailedUrl(url)} /> : initials(name)}
      {statusTone && <span className="sc-avatar-status" style={{ "--tone-status": statusTone }} />}
    </span>
  );
}

export function AvatarStack({ users, max = 4, size = 1.625 }) {
  const list = (users || []).filter(Boolean);
  if (!list.length) return null;
  const shown = list.slice(0, max);
  const rest = list.length - shown.length;
  return (
    <span className="sc-avatars">
      {shown.map((user, index) => (
        <Avatar key={user._id || index} user={user} size={size} />
      ))}
      {rest > 0 && (
        <span
          className="sc-avatar sc-avatar-more"
          style={{ "--size": `${size}rem` }}
          title={list.slice(max).map((user) => user.name).join(", ")}
        >
          +{rest}
        </span>
      )}
    </span>
  );
}

export function Dot({ tone, className = "" }) {
  return <span className={`sc-dot ${className}`} style={{ "--tone": tone }} aria-hidden="true" />;
}

export function Pill({ tone = "#64748b", vars, icon: Icon, children, large, title, dot = false }) {
  return (
    <span className={`sc-pill ${large ? "sc-pill-lg" : ""}`} style={vars || { "--tone": tone }} title={title}>
      {dot && <Dot tone={tone} />}
      {Icon && <Icon />}
      <span className="sc-truncate">{children}</span>
    </span>
  );
}

export function StatusPill({ status, large }) {
  return (
    <Pill tone={statusTone(status)} large={large} dot>
      {statusLabel(status)}
    </Pill>
  );
}

export function ClientMark({ client, size = 1.5 }) {
  return (
    <span
      className="sc-client-mark"
      style={{ "--tone": client?.color || "#64748b", "--size": `${size}rem` }}
      title={client?.companyName}
      aria-hidden="true"
    >
      {React.createElement(getClientIconComponent(client?.icon))}
    </span>
  );
}

export function Spinner({ className = "" }) {
  return <LuLoaderCircle className={`sc-spin ${className}`} aria-hidden="true" />;
}

export function Skeleton({ className = "", style }) {
  return <span className={`sc-skel ${className}`} style={style} aria-hidden="true" />;
}

export function EmptyState({ icon: Icon, title, text, action, compact }) {
  return (
    <div className="sc-empty" style={compact ? { padding: "1.5rem 1rem" } : undefined}>
      {Icon && (
        <span className="sc-empty-icon">
          <Icon />
        </span>
      )}
      {title && <p className="sc-empty-title">{title}</p>}
      {text && <p className="sc-empty-text">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Banner({ tone = "#0ea5e9", icon: Icon, children, action }) {
  return (
    <div className="sc-banner" style={{ "--tone": tone }}>
      {Icon && <Icon />}
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Progress({ value = 0, tone }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <span className="sc-progress block" style={tone ? { "--tone": tone } : undefined}>
      <span style={{ width: `${width}%` }} />
    </span>
  );
}

/* Inputs ------------------------------------------------------------------ */

export function Field({ label, required, help, error, children, className = "", htmlFor, aside }) {
  return (
    <div className={className}>
      {label && (
        <label className="sc-label" htmlFor={htmlFor}>
          <span>{label}</span>
          {required && <span className="sc-req">*</span>}
          {aside && <span className="ml-auto">{aside}</span>}
        </label>
      )}
      {children}
      {error ? <p className="sc-field-error">{error}</p> : help ? <p className="sc-help">{help}</p> : null}
    </div>
  );
}

export function Segmented({ options, value, onChange, size, ariaLabel, className = "" }) {
  return (
    <div className={`sc-seg ${size === "sm" ? "sc-seg-sm" : ""} ${className}`} role="tablist" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          className={`sc-seg-btn ${option.value === value ? "is-active" : ""} ${option.tone ? "has-tone" : ""}`}
          style={option.tone ? { "--seg-tone": option.tone } : undefined}
          onClick={() => onChange(option.value)}
          title={option.title}
        >
          {option.icon && <option.icon />}
          {option.label && <span className={option.hideLabelOnMobile ? "hidden sm:inline" : ""}>{option.label}</span>}
        </button>
      ))}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="sc-tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === value}
          className={`sc-tab ${tab.key === value ? "is-active" : ""}`}
          onClick={() => onChange(tab.key)}
        >
          {tab.icon && <tab.icon className="h-4 w-4" />}
          {tab.label}
          {tab.count !== undefined && tab.count !== null && <span className="sc-tab-count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled, description }) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`sc-switch mt-0.5 ${checked ? "is-on" : ""}`}
        onClick={() => onChange(!checked)}
      />
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block sc-strong text-[0.8125rem] font-semibold">{label}</span>}
          {description && <span className="block sc-subtle text-[0.75rem] mt-0.5">{description}</span>}
        </span>
      )}
    </label>
  );
}

export function ChoiceGroup({ options, value, onChange, disabled }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const item = typeof option === "string" ? { value: option, label: option } : option;
        return (
          <button
            key={item.value}
            type="button"
            className={`sc-choice ${value === item.value ? "is-on" : ""}`}
            onClick={() => onChange(item.value)}
            disabled={disabled}
            aria-pressed={value === item.value}
          >
            {item.icon && <item.icon />}
            {item.tone && <Dot tone={item.tone} />}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
