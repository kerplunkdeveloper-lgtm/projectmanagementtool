import { LuBadgeCheck } from "react-icons/lu";
import { FiExternalLink } from "react-icons/fi";
import QualityModulePage from "./components/QualityModulePage";
import { ScoreRing, Stack, formatDate } from "./components/qualityUi";

const config = {
  type: "qc-reviews",
  metaKey: "qc",
  title: "QC Review",
  subtitle: "Score every deliverable before it reaches the client.",
  addLabel: "New QC Review",
  singular: "QC Review",
  pluralLabel: "Reviews",
  icon: LuBadgeCheck,
  accent: "green",
  emptyForm: {
    title: "",
    date: "",
    client: "",
    deliverableType: "Post",
    link: "",
    employee: "",
    scores: { brand: 5, content: 5, design: 5, grammar: 5, timeliness: 5 },
    status: "Pass",
    feedback: "",
  },
  fields: [
    { name: "title", label: "Deliverable", required: true, full: true, placeholder: "e.g. Pongal offer carousel" },
    { name: "client", label: "Client", type: "client" },
    { name: "deliverableType", label: "Type", type: "select", optionsKey: "deliverables" },
    { name: "employee", label: "Created By", type: "employee" },
    { name: "date", label: "Review Date", type: "date" },
    { name: "link", label: "File / Drive Link", full: true, placeholder: "https://…" },
    { name: "scores", label: "Checklist (1 = poor, 5 = excellent)", type: "scores", full: true, section: "Scorecard" },
    { name: "status", label: "Result", type: "select", optionsKey: "statuses", pills: true, full: true, section: "Verdict" },
    { name: "feedback", label: "Feedback for the creator", type: "textarea", full: true, section: "Verdict" },
  ],
  columns: [
    { key: "date", label: "Date", render: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>, csv: (r) => formatDate(r.date) },
    {
      key: "title",
      label: "Deliverable",
      render: (r) => (
        <div className="flex items-start gap-1.5">
          <Stack primary={r.title} secondary={r.deliverableType} />
          {r.link && (
            <a href={r.link} target="_blank" rel="noopener noreferrer" className="mt-0.5 text-slate-400 hover:text-emerald-600" title="Open link">
              <FiExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      ),
    },
    { key: "clientName", label: "Client" },
    { key: "employeeName", label: "Created By" },
    {
      key: "overallScore",
      label: "Score",
      render: (r) => <ScoreRing value={r.overallScore} size={32} />,
      csv: (r) => r.overallScore,
    },
    { key: "feedback", label: "Feedback", render: (r) => <span className="line-clamp-2 max-w-[280px] text-slate-500 dark:text-slate-400">{r.feedback || "—"}</span> },
    { key: "link", label: "Link", csvOnly: true },
    { key: "status", label: "Result", csvOnly: true },
  ],
};

const QcReview = () => <QualityModulePage config={config} />;

export default QcReview;
