import { LeaveGuard, askToLeave } from "./guard";
import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  LuHouse, LuUser, LuShoppingBag, LuCalculator, LuFileText, LuTruck, LuCircleArrowDown, LuReceipt, LuTimer, LuChartColumn,
  LuSettings, LuSearch, LuLogOut, LuArrowLeft, LuArrowLeftToLine, LuArrowRightToLine, LuMenu, LuPlus, LuSparkles, LuChevronRight,
} from "react-icons/lu";
import { logoutUser, exitImpersonation } from "../../features/auth/authSlice";
import { clearProfile } from "../../features/profile/profileSlice";
import { apiSlice } from "../../features/api/apiSlice";
import { setBaseTitle } from "../../utils/pageTitle";
import { useLoad } from "./api";
import "./invoice.css";

const NAV = [
  [["", "Home", LuHouse], ["customers", "Customers", LuUser], ["items", "Items", LuShoppingBag]],
  [["quotes", "Quotes", LuCalculator, "quotes"], ["invoices", "Invoices", LuFileText], ["challans", "Delivery Challans", LuTruck, "challans"], ["payments", "Payments Received", LuCircleArrowDown]],
  [["expenses", "Expenses", LuReceipt, "expenses"]],
  [["time", "Time Tracking", LuTimer, "time"], ["reports", "Reports", LuChartColumn]],
];
const SEARCHABLE = ["customers", "items", "quotes", "invoices", "challans", "payments", "expenses", "time"];

const Shell = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, originalAdminUser } = useSelector((s) => s.auth);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchRef = useRef(null);
  const settings = useLoad("/settings");
  const section = pathname.split("/")[2] || "";
  const label = NAV.flat().find((n) => n[0] === section)?.[1] || (section === "settings" ? "Configure Features" : section === "getting-started" ? "Getting Started" : "Home");
  const features = settings.data?.settings.features || {};

  useEffect(() => { setSearch(""); setOpen(false); }, [section]);
  useEffect(() => { setBaseTitle(`${label} · Invoice`); }, [label]);
  useEffect(() => {
    const h = (e) => {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && searchRef.current) { e.preventDefault(); searchRef.current.focus(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const logout = async () => {
    await dispatch(logoutUser());
    dispatch(clearProfile());
    navigate("/");
  };
  const switchBack = () => {
    dispatch(exitImpersonation());
    dispatch(apiSlice.util.resetApiState());
    navigate("/admin");
  };

  return (
    <div className={`inv${collapsed ? " collapsed" : ""}${open ? " open" : ""}`}>
      {open && <div className="inv-shade" onClick={() => setOpen(false)} />}
      <aside className="inv-side">
        <div className="inv-brand"><LuFileText size={20} /><b>Invoice</b></div>
        <nav>
          <NavLink to="/invoiceuser/getting-started" className="inv-start" title="Getting Started">
            <LuSparkles size={16} />
            <span>Getting Started<i><b style={{ width: `${(Math.min(3, settings.data?.settings.setupDone.length || 0) / 3) * 100}%` }} /></i></span>
            <LuChevronRight size={15} />
          </NavLink>
          {NAV.map((group, i) => (
            <div key={i} className="inv-group">
              {group.filter((n) => !n[3] || features[n[3]] !== false).map(([to, name, Icon]) => (
                <div key={to} className="inv-navrow">
                  <NavLink to={`/invoiceuser${to ? `/${to}` : ""}`} end={!to} title={name}><Icon size={16} /><span>{name}</span></NavLink>
                  {["customers", "items", "quotes", "invoices", "challans"].includes(to) && section === to && <Link className="inv-quick" to={`/invoiceuser/${to}${["quotes", "invoices", "challans"].includes(to) ? "/new" : "?new=1"}`} aria-label={`New ${name}`}><LuPlus size={14} /></Link>}
                </div>
              ))}
            </div>
          ))}
          <div className="inv-group"><NavLink to="/invoiceuser/settings" title="Configure Features"><LuSettings size={16} /><span>Configure Features</span></NavLink></div>
        </nav>
        <button type="button" className="inv-collapse" onClick={() => setCollapsed((c) => !c)} aria-label="Toggle sidebar">{collapsed ? <LuArrowRightToLine size={16} /> : <LuArrowLeftToLine size={16} />}</button>
      </aside>

      <LeaveGuard />
      <div className="inv-main">
        {originalAdminUser && (
          <div className="inv-banner">Viewing as <b>{user?.name}</b><button type="button" onClick={() => askToLeave(switchBack)}><LuArrowLeft size={13} /> Switch back</button></div>
        )}
        <header className="inv-top">
          <button type="button" className="inv-icon inv-menu" onClick={() => setOpen(true)} aria-label="Open menu"><LuMenu size={20} /></button>
          <div className="inv-search">
            <LuSearch size={15} />
            <input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} disabled={!SEARCHABLE.includes(section)} placeholder={SEARCHABLE.includes(section) ? `Search in ${label} ( / )` : "Search"} aria-label="Search" />
          </div>
          <span className="inv-user">{user?.name}</span>
          <button type="button" className="inv-btn" onClick={() => askToLeave(logout)}><LuLogOut size={15} /> Logout</button>
        </header>
        <main className="inv-content"><Outlet context={{ search, settings }} /></main>
      </div>
    </div>
  );
};

export default Shell;
