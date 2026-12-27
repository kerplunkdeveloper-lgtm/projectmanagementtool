import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { Button, Card, Message, PageHeader, SearchInput, StatusPill, TableHead } from "./ui";
import { ROLES, formatDate, formatNumber, userState } from "./format";

const Users = ({ companies }) => {
  const [query, setQuery] = useState({ q: "", company: "", role: "", page: 1 });
  const [result, setResult] = useState(null);
  const [loaded, setLoaded] = useState(null);

  // A new filter starts again at the first page
  const filter = (change) => setQuery((old) => ({ ...old, page: 1, ...change }));

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      axiosInstance
        .get("/superadmin/users", { params: query })
        .then((res) => {
          if (!current) return;
          setResult(res.data.data);
          setLoaded(query);
        })
        .catch((err) => current && toast.error(err.response?.data?.message || "Could not load users"));
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const users = result?.users || [];
  const first = result ? (result.page - 1) * result.pageSize + 1 : 0;

  return (
    <>
      <PageHeader title="Users" subtitle="Everyone who has an account, in every company" />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={query.q} onChange={(q) => filter({ q })} placeholder="Search name or email" />
        <select value={query.company} onChange={(e) => filter({ company: e.target.value })} aria-label="Company" className="app-field h-10 text-sm">
          <option value="">All companies</option>
          {companies.map((company) => (
            <option key={company._id} value={company._id}>{company.name}</option>
          ))}
        </select>
        <select value={query.role} onChange={(e) => filter({ role: e.target.value })} aria-label="Role" className="app-field h-10 text-sm">
          <option value="">All roles</option>
          {Object.entries(ROLES).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {/* The previous page stays, faded, while the next one loads */}
      <Card className={`overflow-hidden ${result && loaded !== query ? "opacity-60" : ""}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <TableHead columns={[["Name"], ["Company"], ["Role"], ["Status"], ["Joined"]]} />
            <tbody>
              {users.map((user) => (
                <tr key={user._id}>
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-900">{user.name}</p>
                    <p className="text-xs text-slate-500">{user.email}</p>
                  </td>
                  <td className="px-5 py-3">{user.company}</td>
                  <td className="px-5 py-3">{ROLES[user.role] || user.role}</td>
                  <td className="px-5 py-3"><StatusPill status={userState(user)} /></td>
                  <td className="px-5 py-3 whitespace-nowrap">{formatDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!users.length && <Message>{result ? "No user matches these filters" : "Loading..."}</Message>}
        {result && result.total > 0 && (
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              {formatNumber(first)}-{formatNumber(first + users.length - 1)} of {formatNumber(result.total)} users
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={result.page <= 1} onClick={() => setQuery((old) => ({ ...old, page: old.page - 1 }))}>
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={result.page * result.pageSize >= result.total}
                onClick={() => setQuery((old) => ({ ...old, page: old.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
};

export default Users;
