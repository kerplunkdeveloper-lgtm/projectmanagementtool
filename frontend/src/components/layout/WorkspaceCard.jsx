import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { FiChevronRight } from "react-icons/fi";
import OrganizationLogo from "../common/OrganizationLogo";
import { useWorkspace } from "../../features/organization/organizationApi";

// Top of the sidebar: whose workspace this is. Admins go to Settings from here, others to their dashboard.
const WorkspaceCard = ({ role }) => {
  const navigate = useNavigate();
  const isAdmin = useSelector((state) => state.auth.user?.role === "admin");
  const { name, logoUrl } = useWorkspace();

  return (
    <button
      type="button"
      onClick={() => navigate(isAdmin ? `/${role}/settings?tab=organization` : `/${role}`)}
      title={isAdmin ? `${name} - workspace settings` : name}
      // 1px less padding than before the 2px animated border, so the content has the same room
      className="spin-border w-full min-w-0 flex items-center gap-2.5 px-[calc(0.5rem-1px)] py-[calc(0.375rem-1px)] rounded-xl text-left cursor-pointer"
    >
      <OrganizationLogo url={logoUrl} name={name} className="w-9 h-9 text-xs" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 min-w-0">
          {/* A long name wraps to a second line instead of being cut off */}
          <span className="line-clamp-2 break-words text-[12.5px] leading-tight font-bold theme-text-primary">{name}</span>
          <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-emerald-500" />
        </span>
        <span className="block mt-0.5 text-[9.5px] font-bold uppercase tracking-wider theme-text-secondary">
          Workspace
        </span>
      </span>
      {isAdmin && <FiChevronRight size={14} className="shrink-0 text-slate-400" />}
    </button>
  );
};

export default WorkspaceCard;
