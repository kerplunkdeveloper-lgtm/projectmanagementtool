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
    employee: "",
    category: "Other",
    severity: "Medium",
    caughtBy: "Internal",
    status: "Open",
    description: "",
    rootCause: "",
    correctiveAction: "",
  },
  fields: [
    { name: "title", label: "Error Title", required: true, full: true, placeholder: "e.g. Wrong logo used in Diwali post" },
    { name: "deliverable", label: "Task / Deliverable", full: true, placeholder: "e.g. Diwali offer carousel – Instagram post" },
    { name: "client", label: "Client", type: "client" },
    { name: "employee", label: "Responsible Team Member", type: "employee" },
    { name: "category", label: "Category", type: "select", optionsKey: "categories" },
    { name: "date", label: "Date", type: "date" },
    { name: "severity", label: "Severity", type: "select", optionsKey: "severities", pills: true, full: true, section: "Classification" },
    { name: "caughtBy", label: "Caught By", type: "select", optionsKey: "caughtBy", pills: true, section: "Classification" },
    { name: "status", label: "Status", type: "select", optionsKey: "statuses", pills: true, section: "Classification" },
    { name: "description", label: "What happened?", type: "textarea", full: true, section: "Analysis" },
    { name: "rootCause", label: "Root Cause", type: "textarea", full: true, placeholder: "Why did it happen?", section: "Analysis" },
    { name: "correctiveAction", label: "Corrective / Preventive Action", type: "textarea", full: true, section: "Analysis" },
  ],
  columns: [
    { key: "date", label: "Date", render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => formatDate(r.date) },
    { key: "title", label: "Error", render: (r) => <Stack primary={r.title} secondary={r.category} /> },
    {
      key: "deliverable",
      label: "Task / Deliverable",
      render: (r) =>
        r.deliverable ? (
          <span className="inline-flex max-w-[220px] items-center px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/5 text-xs font-medium text-slate-700 dark:text-slate-200 truncate" title={r.deliverable}>
            {r.deliverable}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    { key: "clientName", label: "Client" },
    { key: "employeeName", label: "Team Member", render: (r) => <Stack primary={r.employeeName} secondary={r.department} /> },
    { key: "severity", label: "Severity", render: (r) => <Badge value={r.severity} dot /> },
    { key: "caughtBy", label: "Caught By", render: (r) => <Badge value={r.caughtBy} /> },
    { key: "rootCause", label: "Root Cause", render: (r) => <span className="line-clamp-2 max-w-[260px] text-slate-500 dark:text-slate-400">{r.rootCause || "—"}</span> },
    { key: "correctiveAction", label: "Corrective Action", csvOnly: true },
    { key: "status", label: "Status", csvOnly: true },
  ],
};

const ErrorLog = () => <QualityModulePage config={config} />;

export default ErrorLog;
