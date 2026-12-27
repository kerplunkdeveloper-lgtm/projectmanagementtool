import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { logoutUser } from "../../features/auth/authSlice";

const date = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const SuperAdminDashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [companies, setCompanies] = useState(null);
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    axiosInstance
      .get("/superadmin/organizations")
      .then((res) => setCompanies(res.data.data))
      .catch((err) => toast.error(err.response?.data?.message || "Could not load companies"));
  }, []);

  useEffect(() => {
    if (user?.role === "superadmin") load();
  }, [user, load]);

  if (user?.role !== "superadmin") return <Navigate to="/" replace />;

  const toggle = async (company) => {
    const status = company.status === "active" ? "suspended" : "active";
    if (status === "suspended" && !window.confirm(`Suspend ${company.name}? Its users will not be able to sign in.`)) return;
    try {
      await axiosInstance.put(`/superadmin/organizations/${company._id}/status`, { status });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update the company");
    }
  };

  const logout = async () => {
    await dispatch(logoutUser());
    navigate("/");
  };

  const list = companies || [];
  const needle = search.trim().toLowerCase();
  const rows = list.filter((c) => [c.name, c.ownerName, c.ownerEmail, c.city].join(" ").toLowerCase().includes(needle));
  const stats = [
    ["Companies", list.length],
    ["Active", list.filter((c) => c.status === "active").length],
    ["Suspended", list.filter((c) => c.status === "suspended").length],
    ["Total users", list.reduce((sum, c) => sum + c.users, 0)],
  ];

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between">
        <h1 className="text-base font-bold">Super Admin</h1>
        <button onClick={logout} className="text-sm font-semibold text-slate-600 hover:text-red-600 cursor-pointer">
          Logout
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-5 space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-white border border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-500">{label}</p>
              <p className="text-2xl font-bold mt-1">{companies ? value : "-"}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold">Registered companies</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, admin, city"
              className="h-9 w-64 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                <tr>
                  {["Company", "Admin", "Phone", "City", "Users", "Registered", "Status", ""].map((h) => (
                    <th key={h} className="px-4 py-2 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c._id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold">{c.name}</td>
                    <td className="px-4 py-3">
                      <p>{c.ownerName || "-"}</p>
                      <p className="text-xs text-slate-500">{c.ownerEmail}</p>
                    </td>
                    <td className="px-4 py-3">{c.phone || "-"}</td>
                    <td className="px-4 py-3">{c.city || "-"}</td>
                    <td className="px-4 py-3">{c.users}</td>
                    <td className="px-4 py-3">{date(c.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!c.isDefault && (
                        <button onClick={() => toggle(c)} className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer">
                          {c.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      {companies ? "No companies found" : "Loading..."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};

export default SuperAdminDashboard;
