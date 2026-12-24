import React, { useEffect } from "react";
import { 
  FiUsers, FiBriefcase, FiVideo, FiZap, FiDollarSign, 
  FiPenTool, FiCode, FiTrendingUp, FiSearch, FiShoppingBag, 
  FiFileText, FiMessageCircle, FiMonitor, FiMoreVertical, 
  FiCalendar, FiRefreshCw, FiArrowUpRight, FiArrowDownRight 
} from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { getClients } from "../../../features/clients/clientslice";
import { getUsers } from "../../../features/users/userSlice";
import { getProjects } from "../../../features/projects/projectSlice";

const DashboardCards = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useSelector((state) => state.auth);
  const { clients } = useSelector((state) => state.clients);
  const { users } = useSelector((state) => state.users);
  const { projects } = useSelector((state) => state.projects);

  const deptLower = (user?.department || "").toLowerCase();
  const roleLower = (user?.role || "").toLowerCase();
  const isHr =
    roleLower === "humanresource" ||
    roleLower === "hr" ||
    deptLower.includes("hr") ||
    deptLower.includes("human resource");

  const canView = user?.role === "admin" || user?.role === "operationmanager" || isHr;

  useEffect(() => {
    if (!canView) return;
    if (!isHr && (!clients || clients.length === 0)) dispatch(getClients());
    if (!users || users.length === 0) dispatch(getUsers());
    if (!projects || projects.length === 0) dispatch(getProjects());
  }, [dispatch, canView, isHr, clients?.length, users?.length, projects?.length]);

  const activeClientsCount = (clients || []).filter(
    (c) => !c.status || c.status === "Active",
  ).length;

  const inactiveClientsCount = (clients || []).filter(
    (c) => c.status === "Inactive",
  ).length;

  const teamStrengthCount = users ? users.length : 0;

  const uniqueDepts = Array.from(
    new Set(
      (users || [])
        .map((u) => u.department)
        .filter((dept) => typeof dept === "string" && dept.trim() !== ""),
    ),
  )
    .filter((d) => {
      const lower = d.toLowerCase();
      return (
        !lower.includes("managing partner") &&
        !lower.includes("operation manager") &&
        !lower.includes("admin")
      );
    })
    .sort();

  const getDeptStyles = (deptName) => {
    const lower = deptName.toLowerCase();
    if (lower.includes("social media head") || lower.includes("smm head")) return { icon: <FiMessageCircle />, bg: "bg-orange-500", color: "text-orange-500", lightBg: "bg-orange-50" };
    if (lower.includes("cinema") || lower.includes("video")) return { icon: <FiVideo />, bg: "bg-indigo-500", color: "text-indigo-500", lightBg: "bg-indigo-50" };
    if (lower.includes("creative")) return { icon: <FiZap />, bg: "bg-purple-500", color: "text-purple-500", lightBg: "bg-purple-50" };
    if (lower.includes("finance")) return { icon: <FiDollarSign />, bg: "bg-rose-500", color: "text-rose-500", lightBg: "bg-rose-50" };
    if (lower.includes("graphic") || lower.includes("design")) return { icon: <FiPenTool />, bg: "bg-blue-500", color: "text-blue-500", lightBg: "bg-blue-50" };
    if (lower.includes("hr") || lower.includes("human")) return { icon: <FiUsers />, bg: "bg-orange-500", color: "text-orange-500", lightBg: "bg-orange-50" };
    if (lower.includes("mobile") || lower.includes("app")) return { icon: <FiCode />, bg: "bg-emerald-500", color: "text-emerald-500", lightBg: "bg-emerald-50" };
    if (lower.includes("performance") || lower.includes("market")) return { icon: <FiTrendingUp />, bg: "bg-amber-500", color: "text-amber-500", lightBg: "bg-amber-50" };
    if (lower.includes("seo")) return { icon: <FiSearch />, bg: "bg-violet-500", color: "text-violet-500", lightBg: "bg-violet-50" };
    if (lower.includes("sales")) return { icon: <FiShoppingBag />, bg: "bg-teal-500", color: "text-teal-500", lightBg: "bg-teal-50" };
    if (lower.includes("script") || lower.includes("write")) return { icon: <FiFileText />, bg: "bg-red-500", color: "text-red-500", lightBg: "bg-red-50" };
    if (lower.includes("social")) return { icon: <FiMessageCircle />, bg: "bg-pink-500", color: "text-pink-500", lightBg: "bg-pink-50" };
    if (lower.includes("web")) return { icon: <FiMonitor />, bg: "bg-blue-600", color: "text-blue-600", lightBg: "bg-blue-50" };
    
    return { icon: <FiUsers />, bg: "bg-slate-500", color: "text-slate-500", lightBg: "bg-slate-50" };
  };

  // Opens the Users page of the current panel with the table already filtered
  const openUsers = (department, status) =>
    navigate(`/${pathname.split("/")[1]}/users`, { state: { department, status } });

  if (!canView) return null;

  return (
    <div className="w-full flex flex-col xl:flex-row gap-6 max-md:gap-4 items-stretch">
      {/* LEFT SIDE: Clients Overview (Hidden for HR Department) */}
      {!isHr && (
        <div className="flex flex-col max-md:grid max-md:grid-cols-2 gap-4 max-md:gap-3 w-full xl:w-[340px] shrink-0">
          <div className="mb-2 max-md:mb-0 max-md:col-span-2 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-sm border border-blue-100 dark:border-slate-700">
              <FiUsers size={18} />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-slate-800 dark:text-white">Client Overview</h2>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Summary of client activity</p>
            </div>
          </div>

          {/* Active Clients Card */}
          <motion.div 
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="bg-[#e5faeb] border border-[#d1fae5] dark:border-emerald-800/40 rounded-[28px] p-5 sm:p-6 max-md:p-3.5 max-md:rounded-3xl shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden group flex-1 min-h-[200px] max-md:min-h-[140px] flex flex-col justify-between"
          >
            {/* Top Status Badge */}
            <div className="flex items-center gap-2.5 z-10">
              <span className="relative flex h-3.5 w-3.5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-[#16a34a] shadow-[0_0_10px_rgba(22,163,74,0.8)] ring-2 ring-[#16a34a]/20"></span>
              </span>
              <span className="text-[16px] max-md:text-[13px] sm:text-[17px] font-bold text-[#0f172a] tracking-tight">
                Active clients
              </span>
            </div>

            {/* Bottom Content: Number + Subtitle on Left, 3D Mascot on Right */}
            <div className="flex items-end justify-between mt-3 gap-2 z-10">
              <div className="flex flex-col pr-1">
                <h1 className="text-5xl max-md:text-4xl sm:text-6xl font-black text-[#0f172a] tracking-tight leading-none mb-2">
                  {activeClientsCount}
                </h1>
                <p className="text-[13px] font-medium text-black italic  leading-snug whitespace-nowrap max-md:whitespace-normal max-md:text-[11px]">
                  Currently working with you
                </p>
              </div>

              <div className="shrink-0 w-28 h-28 max-md:w-14 max-md:h-14 sm:w-32 sm:h-32 -mr-1 -mb-2 flex items-end justify-end">
                <img
                  src="/Robots/active-robot.jpg"
                  alt="Active clients mascot"
                  className="w-full h-full object-contain rounded-2xl select-none pointer-events-none transform group-hover:scale-105 group-hover:-translate-y-1 transition-all duration-300 mix-blend-multiply dark:mix-blend-normal"
                />
              </div>
            </div>
          </motion.div>

          {/* Inactive Clients Card */}
          {canView && (
            <motion.div 
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1 }}
              className="bg-[#fbe8e1] border border-[#ffe4e6] dark:border-rose-900/40 rounded-[28px] p-5 sm:p-6 max-md:p-3.5 max-md:rounded-3xl shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden group flex-1 min-h-[200px] max-md:min-h-[140px] flex flex-col justify-between"
            >
              {/* Top Status Badge */}
              <div className="flex items-center gap-2.5 z-10">
                <span className="relative flex h-3.5 w-3.5 items-center justify-center">
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#f43f5e] shadow-[0_0_10px_rgba(244,63,94,0.8)] ring-2 ring-[#f43f5e]/20"></span>
                </span>
                <span className="text-[16px] max-md:text-[13px] sm:text-[17px] font-bold text-[#0f172a] tracking-tight">
                  Inactive clients
                </span>
              </div>

              {/* Bottom Content: Number + Subtitle on Left, 3D Mascot on Right */}
              <div className="flex items-end justify-between mt-3 gap-2 z-10">
                <div className="flex flex-col pr-1">
                  <h1 className="text-5xl max-md:text-4xl sm:text-6xl font-black text-[#0f172a] tracking-tight leading-none mb-2">
                    {inactiveClientsCount}
                  </h1>
                  <p className="text-[13px] font-medium text-black italic leading-snug whitespace-nowrap max-md:whitespace-normal max-md:text-[11px]">
                    No recent activity
                  </p>
                </div>

                <div className="shrink-0 w-28 h-28 max-md:w-14 max-md:h-14 sm:w-32 sm:h-32 -mr-1 -mb-2 flex items-end justify-end">
                  <img
                    src="/Robots/inactive-robot.jpg"
                    alt="Inactive clients mascot"
                    className="w-full h-full object-contain rounded-2xl select-none pointer-events-none transform group-hover:scale-105 group-hover:-translate-y-1 transition-all duration-300 mix-blend-multiply dark:mix-blend-normal"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* RIGHT SIDE: Team Strength */}
      <div className="flex-1 sidebar-bg rounded-[24px] p-6 max-md:p-3.5 shadow-sm flex flex-col">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-white">Team Strength by Role</h2>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Overview of team members by role</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl px-3 py-1.5 p-2">
              <FiCalendar className="text-slate-400" size={14} />
              <div className="flex flex-col">
                <span className="text-[8px] uppercase font-bold text-slate-400 tracking-wider">Last Updated</span>
                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
            <button className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
              <FiRefreshCw size={14} />
            </button>
          </div>
        </div>

        {/* Roles Grid */}
        <div className={`grid grid-cols-2 sm:grid-cols-2 max-md:gap-2 ${isHr ? "lg:grid-cols-3 xl:grid-cols-4" : "lg:grid-cols-3"} gap-3 mb-6`}>
          {uniqueDepts.map((dept, index) => {
            const deptUsers = (users || []).filter((u) => u.department === dept);
            const count = deptUsers.length;
            // Same rule as the Users table status filter
            const relievedCount = deptUsers.filter(
              (u) => u.employmentStatus === "relieved" || u.accountStatus === "inactive",
            ).length;
            const activeCount = count - relievedCount;
            const styles = getDeptStyles(dept);
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                role="button"
                tabIndex={0}
                title={`Show ${dept} users`}
                onClick={() => openUsers(dept, "all")}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && e.key === "Enter") openUsers(dept, "all");
                }}
                className=" rounded-2xl p-3.5 max-md:p-2.5 flex items-center gap-3 max-md:gap-2 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all group bg-white dark:bg-slate-800/50 relative overflow-hidden cursor-pointer"
              >
                <div className="max-md:hidden absolute top-2 right-2 p-1 text-slate-300 dark:text-slate-600 group-hover:text-slate-400 transition-colors">
                  <FiMoreVertical size={12} />
                </div>
                
                {/* Background Icon Watermark */}
                <div className={`absolute -bottom-2 -right-2 text-5xl opacity-[0.03] pointer-events-none ${styles.color}`}>
                  {styles.icon}
                </div>

                <div className={`w-11 h-11 max-md:w-8 max-md:h-8 max-md:text-sm rounded-full ${styles.bg} text-white flex items-center justify-center text-lg shrink-0 shadow-sm`}>
                  {styles.icon}
                </div>
                <div className="flex-1 pr-4 max-md:pr-0 min-w-0">
                  <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-0.5 line-clamp-1">{dept}</p>
                  <h3 className={`text-xl font-black leading-none ${styles.color}`}>{count}</h3>
                  <div className="flex flex-wrap items-center gap-x-2 mt-1.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openUsers(dept, "active");
                      }}
                      className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Active {activeCount}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openUsers(dept, "relieved");
                      }}
                      className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Relieved {relievedCount}
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Total Strength Footer Bar */}
        <div className="mt-auto pt-2">
          <div className="w-full bg-[#5244e8] dark:bg-indigo-600 rounded-2xl p-4 flex items-center justify-between text-white shadow-lg shadow-indigo-600/20 relative overflow-hidden">
            {/* abstract background shape */}
            <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-white/10 to-transparent skew-x-12 translate-x-10"></div>
            
            <div className="flex items-center gap-3 z-10">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm">
                <FiUsers className="text-lg" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-indigo-100 mb-0.5">Total Team Strength</p>
                <h2 className="text-2xl font-black leading-none">{teamStrengthCount}</h2>
              </div>
            </div>
            <div className="flex flex-col items-end z-10">
              <span className="flex items-center gap-1 text-[10px] font-bold bg-white/20 px-2 py-1 rounded backdrop-blur-sm mb-1">
                <FiArrowUpRight size={12} /> +8%
              </span>
              <span className="text-[9px] text-indigo-200">vs last month</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default React.memo(DashboardCards);
