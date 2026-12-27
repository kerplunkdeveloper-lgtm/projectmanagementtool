import { useCallback, useEffect, useState } from "react";
import axiosInstance from "../../services/axiosInstance";
import { FiUsers, FiStar } from "react-icons/fi";
import InfluencerTab from "./InfluencerTab";
import ModalArtistTab from "./ModalArtistTab";

const TAB_KEY = "influencerTab";
const TABS = [
  { key: "influencer", label: "Influencer", Icon: FiUsers },
  { key: "model", label: "Model Artist Data", Icon: FiStar },
];

// Page: owns only the tab bar; each tab's content is its own component.
const Influencers = () => {
  const [tab, setTab] = useState(() => (localStorage.getItem(TAB_KEY) === "model" ? "model" : "influencer"));
  const [counts, setCounts] = useState(null);
  const refreshCounts = useCallback(() => {
    axiosInstance.get("/influencers/counts").then(({ data }) => setCounts(data.data)).catch(() => {});
  }, []);
  useEffect(() => { refreshCounts(); }, [refreshCounts]);
  const choose = (t) => { localStorage.setItem(TAB_KEY, t); setTab(t); };

  const tabs = (
    <div className="flex gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm dark:border-[rgba(255,255,255,0.12)] sm:w-fit">
      {TABS.map(({ key, label, Icon }) => (
        <button key={key} onClick={() => choose(key)}
          className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-[11px] font-semibold transition ${tab === key ? "text-[#fff] shadow-sm" : "text-gray-600 hover:bg-gray-100 dark:text-[#cbd5e1] dark:hover:bg-[rgba(255,255,255,0.08)]"}`}
          style={tab === key ? { background: "var(--accent-color)" } : undefined}>
          <Icon size={14} /> {label}
          {counts && (
            <span className={`rounded-full px-1.5 py-px text-[9px] font-bold tabular-nums ${tab === key ? "bg-white/25" : "bg-gray-200 text-gray-600 dark:bg-[rgba(255,255,255,0.12)] dark:text-[#cbd5e1]"}`}>
              {counts[key] ?? 0}
            </span>
          )}
        </button>
      ))}
    </div>
  );

  return tab === "model" ? <ModalArtistTab tabs={tabs} onChanged={refreshCounts} /> : <InfluencerTab tabs={tabs} onChanged={refreshCounts} />;
};

export default Influencers;
