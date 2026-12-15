import { LuBug } from "react-icons/lu";
import QualityModulePage from "./components/QualityModulePage";
import { Badge, Stack, formatDate } from "./components/qualityUi";

const config = {
  type: "errors",
  metaKey: "errors",
  title: "Error Log",
  subtitle: "Track internal mistakes, find the root cause and make sure they don't repeat.",
  addLabel: "Log Error",
  singular: "Error",
  pluralLabel: "Errors",
  icon: LuBug,
  accent: "red",
  emptyForm: {
    title: "",
    deliverable: "",
    date: "",
    client: "",
    employees: [],
    category: "Other",
    severity: "Medium",
    caughtBy: "Internal",
    status: "Open",
    description: "",
    rootCause: "",
    correctiveAction: "",
  },
  fields: [
    { name: "title", label: "Error Title", required: true, span: 8, placeholder: "e.g. Wrong logo used in Diwali post" },
    { name: "date", label: "Date", type: "date", span: 4 },
    { name: "deliverable", label: "Task / Deliverable", span: 8, placeholder: "e.g. Diwali offer carousel – Instagram post" },
    { name: "client", label: "Client", type: "client", span: 4 },
    { name: "employees", label: "Responsible Team Members", type: "employees", span: 8 },
    { name: "category", label: "Category", type: "select", optionsKey: "categories", span: 4 },
    { name: "severity", label: "Severity", type: "select", optionsKey: "severities", pills: true, span: 4, section: "Classification" },
    { name: "caughtBy", label: "Caught By", type: "select", optionsKey: "caughtBy", pills: true, span: 3, section: "Classification" },
    { name: "status", label: "Status", type: "select", optionsKey: "statuses", pills: true, span: 5, section: "Classification" },
    { name: "description", label: "What happened?", type: "textarea", span: 4, section: "Analysis" },
    { name: "rootCause", label: "Root Cause", type: "textarea", span: 4, placeholder: "Why did it happen?", section: "Analysis" },
    { name: "correctiveAction", label: "Corrective / Preventive Action", type: "textarea", span: 4, section: "Analysis" },
  ],
  columns: [
    { key: "date", label: "Date", render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => formatDate(r.date) },
    { key: "title", label: "Error", render: (r) => <Stack primary={r.title} secondary={r.category} /> },
    {
      key: "deliverable",
      label: "Task / Deliverable",
      render: (r) =>
        r.deliverable ? (
          <span className="inline-flex max-w-[150px] items-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-[10px] font-medium text-slate-700 dark:text-slate-200 truncate" title={r.deliverable}>
            {r.deliverable}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    { key: "clientName", label: "Client" },
    { key: "employeeName", label: "Team Members", render: (r) => {
        const names = r.employeeNames?.length ? r.employeeNames : r.employeeName ? [r.employeeName] : [];
        if (!names.length) return <span className="text-slate-400">—</span>;
        return <Stack primary={names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]} secondary={names.length > 1 ? names.slice(1).join(", ") : r.department} />;
      },
      csv: (r) => (r.employeeNames?.length ? r.employeeNames.join("; ") : r.employeeName || "") },
    { key: "severity", label: "Severity", render: (r) => <Badge value={r.severity} dot /> },
    { key: "caughtBy", label: "Caught By", render: (r) => <Badge value={r.caughtBy} /> },
    { key: "rootCause", label: "Root Cause", render: (r) => <span className="line-clamp-1 max-w-[170px] text-slate-500 dark:text-slate-400">{r.rootCause || "—"}</span> },
    { key: "correctiveAction", label: "Corrective Action", csvOnly: true },
    { key: "status", label: "Status", csvOnly: true },
  ],
};

const ErrorLog = () => <QualityModulePage config={config} />;

export default ErrorLog;
