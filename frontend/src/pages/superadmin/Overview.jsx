import { Link } from "react-router-dom";
import { FiBriefcase, FiCheckSquare, FiFolder, FiPlus, FiUsers } from "react-icons/fi";
import OrganizationLogo from "../../components/common/OrganizationLogo";
import SignupsChart from "./SignupsChart";
import { Button, Card, Message, PageHeader, StatusPill } from "./ui";
import { formatDate, formatNumber } from "./format";

const StatTile = ({ icon: Icon, label, value, added, note }) => (
  <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5">
    <div className="flex items-center justify-between">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
        <Icon size={17} />
      </span>
    </div>
    <p className="mt-2 text-3xl font-semibold text-slate-900">{value}</p>
    <p className="mt-1 text-xs text-slate-500">
      {added > 0 && <span className="font-semibold text-emerald-700">+{formatNumber(added)} in 30 days · </span>}
      {note}
    </p>
  </div>
);

const Overview = ({ companies, overview, onOpen, onAdd }) => {
  const total = (field) => companies.reduce((sum, company) => sum + company[field], 0);
  const suspended = companies.filter((company) => company.status === "suspended").length;
  const newest = [...companies].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  const largest = [...companies].sort((a, b) => b.users - a.users).slice(0, 5);
  const most = largest[0]?.users || 1;

  return (
    <>
      <PageHeader title="Overview" subtitle="Everything across all companies on the platform">
        <Button onClick={onAdd}>
          <FiPlus size={15} /> Add company
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile
          icon={FiBriefcase}
          label="Companies"
          value={formatNumber(companies.length)}
          added={overview.newCompanies}
          note={`${companies.length - suspended} active, ${suspended} suspended`}
        />
        <StatTile icon={FiUsers} label="Users" value={formatNumber(total("users"))} added={overview.newUsers} note="all companies" />
        <StatTile icon={FiFolder} label="Projects" value={formatNumber(total("projects"))} note="all companies" />
        <StatTile icon={FiCheckSquare} label="Tasks" value={formatNumber(total("tasks"))} note="all companies" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SignupsChart title="New companies" months={overview.months} field="companies" />
        <SignupsChart title="New users" months={overview.months} field="users" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card
          title="Recently registered"
          action={
            <Link to="/superadmin/companies" className="text-xs font-semibold text-blue-600 hover:underline">
              View all
            </Link>
          }
        >
          <ul className="pb-2">
            {newest.map((company) => (
              <li key={company._id}>
                <button
                  type="button"
                  onClick={() => onOpen(company._id)}
                  className="w-full flex items-center gap-3 px-5 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
                >
                  <OrganizationLogo url={company.logoUrl} name={company.name} className="w-9 h-9 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{company.name}</span>
                    <span className="block text-xs text-slate-500 truncate">
                      {company.ownerEmail || "Platform owner"} · {formatDate(company.createdAt)}
                    </span>
                  </span>
                  <StatusPill status={company.status} />
                </button>
              </li>
            ))}
          </ul>
          {!newest.length && <Message>No companies yet</Message>}
        </Card>

        <Card title="Largest companies" subtitle="By number of users">
          <ul className="px-5 pb-5 space-y-3">
            {largest.map((company) => (
              <li key={company._id} title={`${company.name}: ${company.users} users`}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="truncate text-slate-700">{company.name}</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{formatNumber(company.users)}</span>
                </div>
                <div className="mt-1.5 h-2">
                  <div className="h-full rounded-r bg-[#257de0]" style={{ width: `${(company.users / most) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
};

export default Overview;
