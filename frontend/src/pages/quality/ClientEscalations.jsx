import { LuSiren } from "react-icons/lu";
import QualityModulePage from "./components/QualityModulePage";
import { Badge, Stack, formatDate } from "./components/qualityUi";

// Time from escalation raised to resolved (or until now if still open)
const turnaround = (r) => {
  if (!r.date) return "—";
  const end = r.resolvedAt ? new Date(r.resolvedAt) : new Date();
  const hrs = Math.max(0, (end - new Date(r.date)) / 3600000);
  const label = hrs < 24 ? `${Math.round(hrs)}h` : `${Math.round(hrs / 24)}d`;
  return r.resolvedAt ? label : `${label} open`;
};

const config = {
  type: "escalations",
  metaKey: "escalations",
  title: "Client Escalations",
  subtitle: "Every client complaint in one place — who owns it and how fast it was resolved.",
  addLabel: "Add Escalation",
  singular: "Escalation",
  pluralLabel: "Escalations",
  icon: LuSiren,
  accent: "amber",
  emptyForm: {
    subject: "",
    date: "",
    client: "",
    channel: "Call",
    category: "Other",
    priority: "Medium",
    employee: "",
    status: "Open",
    description: "",
    resolution: "",
  },
  fields: [
    { name: "subject", label: "Subject", required: true, full: true, placeholder: "e.g. Client unhappy with reel quality" },
    { name: "client", label: "Client", type: "client" },
    { name: "date", label: "Raised On", type: "date" },
    { name: "channel", label: "Received Via", type: "select", optionsKey: "channels" },
    { name: "category", label: "Reason", type: "select", optionsKey: "categories" },
    { name: "priority", label: "Priority", type: "select", optionsKey: "priorities", pills: true, full: true, section: "Ownership" },
    { name: "employee", label: "Assigned To (resolving)", type: "employee", section: "Ownership" },
    { name: "status", label: "Status", type: "select", optionsKey: "statuses", section: "Ownership" },
    { name: "description", label: "Client Complaint", type: "textarea", full: true, section: "Complaint & Resolution" },
    { name: "resolution", label: "Resolution / Action Taken", type: "textarea", full: true, section: "Complaint & Resolution" },
  ],
  columns: [
    { key: "date", label: "Raised", render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => formatDate(r.date) },
    { key: "clientName", label: "Client", render: (r) => <Stack primary={r.clientName} secondary={r.channel} /> },
    { key: "subject", label: "Subject", render: (r) => <Stack primary={r.subject} secondary={r.category} /> },
    { key: "priority", label: "Priority", render: (r) => <Badge value={r.priority} dot /> },
    { key: "employeeName", label: "Assigned To" },
    { key: "tat", label: "TAT", render: (r) => <span className="whitespace-nowrap text-slate-500 dark:text-slate-400">{turnaround(r)}</span>, csv: turnaround },
    { key: "resolution", label: "Resolution", csvOnly: true },
    { key: "status", label: "Status", csvOnly: true },
  ],
};

const ClientEscalations = () => <QualityModulePage config={config} />;

export default ClientEscalations;
