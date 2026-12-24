import React, { useEffect, useRef, useState } from "react";
import { setBaseTitle } from "../../utils/pageTitle";
import { useAccess } from "./invoiceApi";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import {
  LuLayoutDashboard, LuUsers, LuPackage, LuFileText, LuReceiptIndianRupee, LuRepeat, LuReceiptText, LuWallet,
  LuFolderKanban, LuClock, LuReceipt, LuChartColumn, LuSettings2, LuTruck, LuPiggyBank, LuPlus, LuLogOut,
  LuPanelLeftClose, LuPanelLeftOpen, LuMenu, LuX, LuSun, LuMoon, LuCircleHelp, LuChevronDown, LuArrowLeft, LuLandmark,
} from "react-icons/lu";
import { logoutUser, exitImpersonation } from "../../features/auth/authSlice";
import { useTheme } from "../../context/ThemeContext";
import { clearProfile } from "../../features/profile/profileSlice";
import { apiSlice } from "../../features/api/apiSlice";

export const NAV = [
  { label: "Overview", items: [{ name: "Dashboard", to: "/invoiceuser", icon: LuLayoutDashboard, end: true }] },
  {
    label: "Sales",
    items: [
      { name: "Customers", to: "/invoiceuser/customers", icon: LuUsers },
      { name: "Items", to: "/invoiceuser/items", icon: LuPackage },
      { name: "Quotes", to: "/invoiceuser/quotes", icon: LuFileText },
      { name: "Invoices", to: "/invoiceuser/invoices", icon: LuReceiptIndianRupee },
      { name: "Recurring Invoices", to: "/invoiceuser/recurring", icon: LuRepeat },
      { name: "Retainers", to: "/invoiceuser/retainers", icon: LuPiggyBank },
      { name: "Delivery Challans", to: "/invoiceuser/challans", icon: LuTruck },
      { name: "Payments Received", to: "/invoiceuser/payments", icon: LuWallet },
      { name: "Credit Notes", to: "/invoiceuser/credit-notes", icon: LuReceiptText },
    ],
  },
  {
    label: "Time & costs",
    items: [
      { name: "Projects", to: "/invoiceuser/projects", icon: LuFolderKanban },
      { name: "Timesheet", to: "/invoiceuser/timesheet", icon: LuClock },
      { name: "Expenses", to: "/invoiceuser/expenses", icon: LuReceipt },
    ],
  },
  { label: "Insights", items: [{ name: "Reports", to: "/invoiceuser/reports", icon: LuChartColumn }, { name: "GST returns", to: "/invoiceuser/gst", icon: LuLandmark }] },
  { label: "Account", items: [{ name: "Business Settings", to: "/invoiceuser/business-settings", icon: LuSettings2 }, { name: "Help & guide", to: "/invoiceuser/help", icon: LuCircleHelp }] },
];

// Which part of the account each page belongs to (staff roles see only what they are allowed to)
const AREA = { customers: "sales", items: "sales", quotes: "sales", invoices: "sales", recurring: "sales", challans: "sales", retainers: "money", payments: "money", "credit-notes": "money", expenses: "money", projects: "time", timesheet: "time", reports: "reports", gst: "reports" };
const areaOfPath = (to) => AREA[String(to).replace("/invoiceuser/", "").split("?")[0].split("/")[0]];

// Pages are loaded as separate files. Warming the next one on hover (and the busy ones when the browser is idle) makes clicks feel instant.
const PREFETCH = {
  "": () => import("./InvoiceDashboard.jsx"), customers: () => import("./Customers.jsx"), items: () => import("./Items.jsx"), quotes: () => import("./Quotes.jsx"),
  invoices: () => import("./Invoices.jsx"), recurring: () => import("./Recurring.jsx"), retainers: () => import("./Retainers.jsx"), challans: () => import("./Challans.jsx"),
  payments: () => import("./Payments.jsx"), "credit-notes": () => import("./CreditNotes.jsx"), projects: () => import("./Projects.jsx"), timesheet: () => import("./Timesheet.jsx"),
  expenses: () => import("./Expenses.jsx"), reports: () => import("./Reports.jsx"), gst: () => import("./GstReturns.jsx"), "business-settings": () => import("./InvoiceSettings.jsx"), help: () => import("./Help.jsx"),
};
const warmed = new Set();
const prefetch = (to) => {
  const k = String(to).replace(/^\/invoiceuser\/?/, "").split("?")[0].split("/")[0];
  if (warmed.has(k) || !PREFETCH[k]) return;
  warmed.add(k);
  PREFETCH[k]().catch(() => warmed.delete(k));
};

const QUICK = [
  { name: "New invoice", to: "/invoiceuser/invoices/new" },
  { name: "New quote", to: "/invoiceuser/quotes/new" },
  { name: "New credit note", to: "/invoiceuser/credit-notes/new" },
  { name: "New delivery challan", to: "/invoiceuser/challans?new=1" },
  { name: "New retainer", to: "/invoiceuser/retainers?new=1" },
  { name: "Customers", to: "/invoiceuser/customers?new=1" },
];

// Heading of the top bar, worked out from the address: [section, title]
const SECTIONS = [
  ["invoices", "Sales", "Invoices", "invoice"], ["quotes", "Sales", "Quotes", "quote"], ["credit-notes", "Sales", "Credit notes", "credit note"],
  ["recurring", "Sales", "Recurring invoices", "recurring profile"], ["customers", "Sales", "Customers"], ["items", "Sales", "Items"],
  ["retainers", "Sales", "Retainers"], ["challans", "Sales", "Delivery challans"], ["payments", "Sales", "Payments received"],
  ["projects", "Time & costs", "Projects", "project"], ["timesheet", "Time & costs", "Timesheet"], ["expenses", "Time & costs", "Expenses"],
  ["reports", "Insights", "Reports"], ["gst", "Insights", "GST returns"], ["business-settings", "Account", "Business settings"], ["help", "Account", "Help & guide"],
];
const headingFor = (pathname) => {
  const parts = pathname.replace(/^\/invoiceuser\/?/, "").split("/").filter(Boolean);
  if (!parts.length) return ["Overview", "Dashboard"];
  const hit = SECTIONS.find((x) => x[0] === parts[0]);
  if (!hit) return ["Invoicing", "Workspace"];
  const [, section, label, one] = hit;
  if (parts[1] === "new") return [label, `New ${one || label.toLowerCase()}`];
  if (parts[2] === "edit") return [label, `Edit ${one || label.toLowerCase()}`];
  if (parts[1] && one) return [label, `${one[0].toUpperCase()}${one.slice(1)} details`];
  return [section, label];
};
const initials = (n) => (n || "U").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

const NavItem = ({ item, collapsed, onNavigate }) => (
  <NavLink
    to={item.to}
    end={item.end}
    onClick={onNavigate}
    onMouseEnter={() => prefetch(item.to)}
    onFocus={() => prefetch(item.to)}
    title={collapsed ? item.name : undefined}
    className={({ isActive }) =>
      `inv-nav-link group flex items-center gap-3 rounded-xl text-[13px] font-semibold transition-all ${collapsed ? "justify-center p-1.5" : "px-2 py-1.5"} ${isActive ? "is-active" : ""}`
    }
  >
    <span className="inv-nav-icon shrink-0 h-8 w-8 rounded-lg flex items-center justify-center transition-colors"><item.icon size={16} strokeWidth={2} /></span>
    {!collapsed && <span className="truncate">{item.name}</span>}
  </NavLink>
);

const SidebarBody = ({ collapsed, onNavigate, onToggle, user, onLogout, can = () => true, roleLabel = "" }) => (
  <div className="h-full flex flex-col">
    <div className={`flex items-center ${collapsed ? "justify-center" : "justify-between"} gap-2 px-3 pt-4 pb-3`}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inv-mark shrink-0 h-9 w-9 rounded-xl flex items-center justify-center shadow-sm"><LuReceiptIndianRupee size={18} /></span>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">Invoicing</p>
            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">Billing workspace</p>
          </div>
        )}
      </div>
      {onToggle && !collapsed && (
        <button type="button" onClick={onToggle} className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Collapse sidebar"><LuPanelLeftClose size={16} /></button>
      )}
    </div>
    {onToggle && collapsed && (
      <button type="button" onClick={onToggle} className="hidden lg:flex mx-auto mb-1 h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Expand sidebar"><LuPanelLeftOpen size={16} /></button>
    )}

    <nav className="flex-1 overflow-y-auto px-2 pb-3 space-y-4" aria-label="Invoicing">
      {NAV.map((g) => ({ ...g, items: g.items.filter((it) => { const a = areaOfPath(it.to); return !a || can(a, "r"); }) })).filter((g) => g.items.length).map((g) => (
        <div key={g.label}>
          {!collapsed ? <p className="px-2.5 mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{g.label}</p> : <div className="mx-3 mb-1 h-px bg-slate-200/70 dark:bg-white/10" />}
          <div className="space-y-0.5">{g.items.map((it) => <NavItem key={it.to} item={it} collapsed={collapsed} onNavigate={onNavigate} />)}</div>
        </div>
      ))}
    </nav>

    <div className="p-2.5 border-t border-slate-200/60 dark:border-white/10">
      <div className={`flex items-center gap-2.5 rounded-xl ${collapsed ? "justify-center p-1" : "px-2 py-1.5 bg-white/50 dark:bg-white/5"}`}>
        <span className="inv-mark shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-black">{initials(user?.name)}</span>
        {!collapsed && (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.name || "Invoice user"}</p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">{roleLabel || user?.email}</p>
          </div>
        )}
        {!collapsed && <button type="button" onClick={onLogout} className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10" aria-label="Log out" title="Log out"><LuLogOut size={15} /></button>}
      </div>
      {collapsed && <button type="button" onClick={onLogout} className="mt-1 mx-auto h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10" aria-label="Log out" title="Log out"><LuLogOut size={15} /></button>}
    </div>
  </div>
);

// Dedicated layout of the invoicing account: glass sidebar, slim top bar, page area
const InvoiceShell = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { user, originalAdminUser } = useSelector((s) => s.auth);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("invSidebarCollapsed") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const quickRef = useRef(null);
  const mainRef = useRef(null);
  const { access, can, isOwner } = useAccess();
  const roleLabel = access && !isOwner ? `${access.label} · ${user?.email || ""}` : "";
  const quick = QUICK.filter((q) => { const a = areaOfPath(q.to); return !a || can(a, "rw"); });
  // When the browser is idle, load the pages used most, plus the invoice editor and detail page
  useEffect(() => {
    const run = () => { ["invoices", "customers", "items", "quotes", "payments"].forEach((k) => prefetch(`/invoiceuser/${k}`)); import("./InvoiceEditor.jsx").catch(() => {}); import("./InvoiceView.jsx").catch(() => {}); };
    const id = "requestIdleCallback" in window ? window.requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 2500);
    return () => { if ("cancelIdleCallback" in window) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);
  const [crumb, heading] = headingFor(location.pathname);
  useEffect(() => { setBaseTitle(`${heading} · Invoicing`); }, [heading]);

  // Lets the stylesheet map this workspace's emerald utility classes onto the theme accent
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-workspace", "invoice");
    return () => root.removeAttribute("data-workspace");
  }, []);

  useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [location.pathname]);
  useEffect(() => { localStorage.setItem("invSidebarCollapsed", collapsed ? "1" : "0"); }, [collapsed]);
  useEffect(() => {
    if (!quickOpen) return undefined;
    const h = (e) => { if (quickRef.current && !quickRef.current.contains(e.target)) setQuickOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [quickOpen]);
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const h = (e) => { if (e.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [mobileOpen]);

  const logout = async () => {
    await dispatch(logoutUser());
    dispatch(clearProfile());
    toast.success("Logged out");
    navigate("/");
  };
  const switchBack = () => {
    dispatch(exitImpersonation());
    dispatch(apiSlice.util.resetApiState());
    toast.success("Returned to Admin account");
    navigate("/admin");
  };

  return (
    <div className="h-dvh overflow-hidden relative bg-[#f4f6f8] dark:bg-[#0b0c0e]">
      <div className="inv-backdrop pointer-events-none absolute inset-0" aria-hidden="true" />

      {/* desktop sidebar */}
      <aside className={`inv-glass hidden lg:block fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ${collapsed ? "w-[72px]" : "w-64"}`}>
        <SidebarBody collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} user={user} onLogout={logout} can={can} roleLabel={roleLabel} />
      </aside>

      {/* mobile off-canvas */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside className="inv-glass relative h-full w-[17rem] max-w-[85vw] shadow-2xl bg-white/80 dark:bg-[#111]/90">
            <button type="button" onClick={() => setMobileOpen(false)} className="absolute top-3.5 right-3 z-10 h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close menu"><LuX size={17} /></button>
            <SidebarBody collapsed={false} onNavigate={() => setMobileOpen(false)} user={user} onLogout={logout} can={can} roleLabel={roleLabel} />
          </aside>
        </div>
      )}

      <div className={`relative z-10 h-dvh flex flex-col transition-[margin] duration-200 ${collapsed ? "lg:ml-[72px]" : "lg:ml-64"}`}>
        {originalAdminUser && (
          <div className="shrink-0 bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200 px-4 py-1.5 text-xs flex items-center justify-between gap-3">
            <span className="truncate">Viewing as <b>{user?.name}</b> from {originalAdminUser?.name}'s account</span>
            <button type="button" onClick={switchBack} className="shrink-0 inline-flex items-center gap-1 font-bold underline"><LuArrowLeft size={12} />Switch back</button>
          </div>
        )}
        <header className="inv-topbar relative z-40 shrink-0 h-14 px-3 md:px-6 flex items-center justify-between gap-3 border-b border-slate-200/60 dark:border-white/10 bg-white/55 dark:bg-black/30 backdrop-blur-xl">
          <div className="flex items-center gap-2 min-w-0">
            <button type="button" onClick={() => setMobileOpen(true)} className="lg:hidden h-9 w-9 flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300" aria-label="Open menu"><LuMenu size={18} /></button>
            <div className="min-w-0 leading-tight">
              <p className="hidden sm:block text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">{crumb}</p>
              <h1 className="text-[15px] sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">{heading}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className={`relative ${quick.length ? "" : "hidden"}`} ref={quickRef}>
              <button type="button" onClick={() => setQuickOpen((o) => !o)} className="inv-mark inline-flex items-center gap-1.5 h-9 pl-3 pr-2.5 rounded-xl text-[13px] font-bold shadow-sm hover:brightness-95 active:translate-y-px transition" aria-haspopup="menu" aria-expanded={quickOpen}>
                <LuPlus size={15} /> <span className="hidden sm:inline">New</span> <LuChevronDown size={13} className="opacity-70" />
              </button>
              {quickOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-52 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] shadow-xl p-1.5 z-50">
                  {quick.map((q) => (
                    <button key={q.to} type="button" role="menuitem" onClick={() => { setQuickOpen(false); navigate(q.to); }} className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10">{q.name}</button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="h-9 w-9 flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10" aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>
              {theme === "dark" ? <LuSun size={16} /> : <LuMoon size={16} />}
            </button>
            <button type="button" onClick={logout} className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-[13px] font-semibold text-slate-700 dark:text-slate-200 hover:text-red-500 hover:border-red-500/40 hover:bg-red-500/10 transition" aria-label="Log out" title="Log out">
              <LuLogOut size={15} /> <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default InvoiceShell;
