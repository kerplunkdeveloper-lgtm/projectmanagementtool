import { useState } from "react";
import { FiChevronRight, FiDownload, FiPlus } from "react-icons/fi";
import OrganizationLogo from "../../components/common/OrganizationLogo";
import { Button, Card, Message, PageHeader, SearchInput, StatusPill, TableHead } from "./ui";
import { downloadCsv, formatDate, formatNumber } from "./format";

const SORTS = {
  newest: ["Newest first", (a, b) => new Date(b.createdAt) - new Date(a.createdAt)],
  oldest: ["Oldest first", (a, b) => new Date(a.createdAt) - new Date(b.createdAt)],
  users: ["Most users", (a, b) => b.users - a.users],
  name: ["Name A-Z", (a, b) => a.name.localeCompare(b.name)],
};

const exportRows = (companies) =>
  downloadCsv(`companies-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Company", "Admin", "Email", "Phone", "City", "Users", "Projects", "Tasks", "Status", "Registered"],
    ...companies.map((c) => [
      c.name, c.ownerName, c.ownerEmail, c.phone, c.city, c.users, c.projects, c.tasks, c.status, formatDate(c.createdAt),
    ]),
  ]);

const Companies = ({ companies, onOpen, onAdd }) => {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("newest");

  const needle = search.trim().toLowerCase();
  const rows = companies
    .filter((c) => status === "all" || c.status === status)
    .filter((c) => [c.name, c.ownerName, c.ownerEmail, c.city, c.phone].join(" ").toLowerCase().includes(needle))
    .sort(SORTS[sort][1]);

  return (
    <>
      <PageHeader title="Companies" subtitle="Every company workspace on the platform">
        <Button variant="secondary" onClick={() => exportRows(rows)} disabled={!rows.length}>
          <FiDownload size={15} /> Export CSV
        </Button>
        <Button onClick={onAdd}>
          <FiPlus size={15} /> Add company
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search company, admin, city" />
        <div role="group" aria-label="Status" className="inline-flex p-1 rounded-xl bg-slate-100">
          {["all", "active", "suspended"].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => setStatus(value)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                status === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
              }`}
            >
              {value}
            </button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="app-field h-10 text-sm">
          {Object.entries(SORTS).map(([value, [label]]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <TableHead
              columns={[["Company"], ["Admin"], ["Users", "text-right"], ["Projects", "text-right"], ["Tasks", "text-right"], ["Registered"], ["Status"], [" "]]}
            />
            <tbody>
              {rows.map((c) => (
                <tr key={c._id} onClick={() => onOpen(c._id)} className="cursor-pointer hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3 min-w-[180px]">
                      <OrganizationLogo url={c.logoUrl} name={c.name} className="w-9 h-9 text-xs" />
                      <div className="min-w-0">
                        <button type="button" className="font-semibold text-slate-900 cursor-pointer text-left">{c.name}</button>
                        <p className="text-xs text-slate-500">{c.city || "-"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <p>{c.ownerName || "-"}</p>
                    <p className="text-xs text-slate-500">{c.ownerEmail}</p>
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatNumber(c.users)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatNumber(c.projects)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatNumber(c.tasks)}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{formatDate(c.createdAt)}</td>
                  <td className="px-5 py-3"><StatusPill status={c.status} /></td>
                  <td className="px-3 py-3 text-right"><FiChevronRight className="text-slate-400" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Message>No company matches these filters</Message>}
        <p className="px-5 py-3 border-t border-slate-100 text-xs text-slate-500">
          Showing {rows.length} of {companies.length} companies
        </p>
      </Card>
    </>
  );
};

export default Companies;
