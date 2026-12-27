import { useCallback, useEffect, useState } from "react";
import { NavLink, Navigate, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { FiBriefcase, FiGrid, FiLogOut, FiSettings, FiUsers } from "react-icons/fi";
import axiosInstance from "../../services/axiosInstance";
import { logoutUser } from "../../features/auth/authSlice";
import sortedLogo from "../../assets/sorted.png";
import Overview from "./Overview";
import Companies from "./Companies";
import Users from "./Users";
import Account from "./Account";
import CompanyDrawer from "./CompanyDrawer";
import AddCompanyModal from "./AddCompanyModal";
import { Button, Message } from "./ui";

const SECTIONS = [
  { to: "/superadmin", label: "Overview", icon: FiGrid },
  { to: "/superadmin/companies", label: "Companies", icon: FiBriefcase },
  { to: "/superadmin/users", label: "Users", icon: FiUsers },
  { to: "/superadmin/settings", label: "Settings", icon: FiSettings },
];

const Nav = ({ className, itemClass }) => (
  <nav aria-label="Super admin" className={className}>
    {SECTIONS.map(({ to, label, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        end
        className={({ isActive }) =>
          `flex items-center gap-2.5 rounded-xl px-3 h-10 text-sm font-semibold whitespace-nowrap ${itemClass} ${
            isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"
          }`
        }
      >
        <Icon size={16} /> {label}
      </NavLink>
    ))}
  </nav>
);

const Console = ({ user }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { section } = useParams();
  const [companies, setCompanies] = useState(null);
  const [overview, setOverview] = useState(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([axiosInstance.get("/superadmin/organizations"), axiosInstance.get("/superadmin/overview")])
        .then(([list, summary]) => {
          setCompanies(list.data.data);
          setOverview(summary.data.data);
          setFailed(false);
        })
        .catch((err) => {
          setFailed(true);
          toast.error(err.response?.data?.message || "Could not load the dashboard");
        }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const logout = async () => {
    await dispatch(logoutUser());
    navigate("/");
  };

  const open = (id) => setOpenId(id);
  const add = () => setAdding(true);

  const page = () => {
    if (section === "settings") return <Account email={user.email} />;
    if (!companies || !overview) {
      return failed ? (
        <Message>
          Could not load the dashboard. <Button variant="secondary" onClick={load} className="ml-2">Try again</Button>
        </Message>
      ) : (
        <Message>Loading...</Message>
      );
    }
    if (section === "companies") return <Companies companies={companies} onOpen={open} onAdd={add} />;
    if (section === "users") return <Users companies={companies} />;
    return <Overview companies={companies} overview={overview} onOpen={open} onAdd={add} />;
  };

  return (
    <div className="h-[100dvh] flex bg-slate-50 text-slate-900">
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="px-5 py-4 border-b border-slate-200">
          <img src={sortedLogo} alt="Sorted" className="h-9 w-auto object-contain" />
          <p className="mt-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">Super Admin</p>
        </div>
        <Nav className="flex-1 p-3 space-y-1" itemClass="" />
        <div className="p-3 border-t border-slate-200">
          <p className="px-3 pb-2 text-xs text-slate-500 truncate" title={user.email}>{user.email}</p>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 rounded-xl px-3 h-10 text-sm font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
          >
            <FiLogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Small screens: the sidebar becomes a top bar */}
        <header className="lg:hidden bg-white border-b border-slate-200 shrink-0">
          <div className="flex items-center justify-between px-4 py-2.5">
            <img src={sortedLogo} alt="Sorted" className="h-8 w-auto object-contain" />
            <button type="button" onClick={logout} aria-label="Logout" className="text-slate-600 p-2 cursor-pointer">
              <FiLogOut size={18} />
            </button>
          </div>
          <Nav className="flex gap-1 px-3 pb-2 overflow-x-auto" itemClass="shrink-0" />
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto p-4 lg:p-8 space-y-5">{page()}</div>
        </main>
      </div>

      {openId && <CompanyDrawer key={openId} id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
      {adding && (
        <AddCompanyModal
          onClose={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            load();
            setOpenId(id);
          }}
        />
      )}
    </div>
  );
};

const SuperAdminDashboard = () => {
  const { user } = useSelector((state) => state.auth);
  if (user?.role !== "superadmin") return <Navigate to="/" replace />;
  return <Console user={user} />;
};

export default SuperAdminDashboard;
