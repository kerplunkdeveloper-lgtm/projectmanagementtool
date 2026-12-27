import { useCallback } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { FiBriefcase, FiClock, FiDroplet, FiMusic, FiUser } from "react-icons/fi";
import { LuMegaphone, LuPaintbrush } from "react-icons/lu";
import useUnreadAnnouncements from "../../hooks/useUnreadAnnouncements";
import Announcements from "../announcements/Announcements.jsx";
import AppearanceSection from "./AppearanceSection.jsx";
import NotificationSoundsCard from "./NotificationSoundsCard.jsx";
import OfficeHoursSection from "./OfficeHoursSection.jsx";
import OrganizationCard from "./OrganizationCard.jsx";
import ProfileSection from "./ProfileSection.jsx";
import WaterReminderSection from "./WaterReminderSection.jsx";

// The left-hand list. The open section is kept in the address (?tab=) so it can be linked to.
const GROUPS = [
  {
    title: "Account",
    items: [
      { id: "profile", label: "Profile", hint: "Your photo, role and team", icon: FiUser, Panel: ProfileSection },
      { id: "appearance", label: "Appearance", hint: "Theme and accent colour", icon: LuPaintbrush, Panel: AppearanceSection },
    ],
  },
  {
    title: "Notifications",
    items: [
      { id: "announcements", label: "Announcements", hint: "Messages to the team", icon: LuMegaphone, Panel: Announcements },
      { id: "water", label: "Water reminder", hint: "Hydration break alerts", icon: FiDroplet, Panel: WaterReminderSection },
      { id: "sounds", label: "Notification sounds", hint: "Chimes and ringtones", icon: FiMusic, Panel: NotificationSoundsCard, for: "managers" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { id: "organization", label: "Organization", hint: "Company logo and name", icon: FiBriefcase, Panel: OrganizationCard, for: "admin" },
      { id: "hours", label: "Office hours", hint: "Workday and lunch timings", icon: FiClock, Panel: OfficeHoursSection },
    ],
  },
];

const Settings = () => {
  const role = useSelector((s) => s.auth.user?.role);
  const [params, setParams] = useSearchParams();
  const unread = useUnreadAnnouncements();

  const allowed = { admin: role === "admin", managers: role === "admin" || role === "operationmanager" };
  const groups = GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => !item.for || allowed[item.for]) }));
  const items = groups.flatMap((group) => group.items);
  const current = items.find((item) => item.id === params.get("tab")) || items[0];
  const Panel = current.Panel;

  // On phones the list scrolls sideways: bring the open section into view
  const showOpen = useCallback((node) => node?.scrollIntoView({ block: "nearest", inline: "nearest" }), []);

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 py-4 sm:py-6 animate-fadeIn">
        <div className="mb-5">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">Settings</h1>
          <p className="text-xs theme-text-secondary mt-1">Your account, notifications and workspace.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)] gap-5 items-start">
          {/* Phones: one line that scrolls sideways. Desktop: grouped list. */}
          <nav aria-label="Settings sections" className="theme-bg-card border theme-border rounded-2xl shadow-sm p-2 min-w-0 lg:sticky lg:top-20">
            <div className="flex gap-1 overflow-x-auto lg:block">
              {groups.map((group) => (
                <div key={group.title} className="flex gap-1 lg:block lg:mb-1.5 lg:last:mb-0">
                  <p className="hidden lg:block px-2.5 pt-2 pb-1 text-[10px] font-black uppercase tracking-widest theme-text-secondary">
                    {group.title}
                  </p>
                  {group.items.map(({ id, label, hint, icon: Icon }) => {
                    const open = id === current.id;
                    return (
                      <button
                        key={id}
                        ref={open ? showOpen : undefined}
                        type="button"
                        aria-current={open ? "page" : undefined}
                        onClick={() => setParams({ tab: id }, { replace: true })}
                        className={`shrink-0 lg:w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left cursor-pointer ${
                          open ? "theme-bg-accent-subtle" : "hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${
                            open ? "theme-bg-accent text-white" : "bg-slate-100 theme-text-secondary"
                          }`}
                        >
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-bold whitespace-nowrap lg:truncate">{label}</span>
                          <span className="hidden lg:block text-[11px] theme-text-secondary truncate">{hint}</span>
                        </span>
                        {id === "announcements" && unread > 0 && (
                          <span className="shrink-0 min-w-5 h-5 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-black flex items-center justify-center">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </nav>

          <div className="min-w-0">
            <Panel key={current.id} {...(current.id === "announcements" ? { embedded: true } : {})} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
