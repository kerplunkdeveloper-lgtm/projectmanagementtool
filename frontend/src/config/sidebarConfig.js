import {
  LuBuilding2,
  LuFolderKanban,
  LuLayoutTemplate,
  LuUsers,
  LuHandshake,
  LuMessagesSquare,
  LuClipboardCheck,
  LuFolderOpen,
  LuActivity,
  LuStickyNote,
  LuPhoneCall,
  LuCalendarDays,
  LuCalendarCheck,
  LuPalette,
  LuVideo,
  LuBriefcase,
  LuCalendarRange,
  LuListTodo,
  LuListChecks,
  LuSprout,
  LuTarget,
  LuContact,
  LuDoorOpen,
  LuShieldCheck,
  LuBug,
  LuSiren,
  LuBadgeCheck,
  LuChartColumn,
  LuBellRing,
  LuMegaphone,
  LuSearchCheck,
  LuLayoutDashboard,
  LuKeyRound,
  LuFileText,
  LuPlug,
  LuGauge,
  LuPackage,
  
  
  
  
  
  
  
} from "react-icons/lu";
import { TbPencilHeart } from "react-icons/tb";
import { FiBarChart2, FiUser, FiHome, FiBell, FiSettings, FiFileText, FiKey, FiTrendingUp } from "react-icons/fi";

// Quality dropdown (Error Log, Client Escalations, QC Review, Reports)
const qualityMenu = (base) => ({
  name: "Quality",
  path: `/${base}/quality/error-log`,
  icon: LuShieldCheck,
  children: [
    { name: "Error Log", path: `/${base}/quality/error-log`, icon: LuBug },
    { name: "Client Escalations", path: `/${base}/quality/escalations`, icon: LuSiren },
    { name: "QC Review", path: `/${base}/quality/qc-review`, icon: LuBadgeCheck },
    { name: "Reports", path: `/${base}/quality/reports`, icon: LuChartColumn },
  ],
});

// CRM dropdown (Leads)
const crmMenu = (base) => ({
  name: "Sales CRM",
  path: `/${base}/crm/leads`,
  icon: LuTarget,
  children: [
    { name: "Leads", path: `/${base}/crm/leads`, icon: LuContact },
    { name: "Sales Pipeline", path: `/${base}/crm/sales-pipeline`, icon: FiTrendingUp },
    { name: "Deals", path: `/${base}/crm/deals`, icon: LuHandshake },
    { name: "Contacts", path: `/${base}/crm/contacts`, icon: LuUsers },
  ],
});

// SEO workspace (Overview, Projects, Tasks). Team users only see it when in the SEO department.
const seoMenu = (base) => ({
  name: "SEO",
  path: `/${base}/seo/overview`,
  icon: LuSearchCheck,
  children: [
    { name: "Overview", path: `/${base}/seo/overview`, icon: LuLayoutDashboard },
    { name: "SEO Projects", path: `/${base}/seo/projects`, icon: LuFolderKanban },
    { name: "SEO Tasks", path: `/${base}/seo/tasks`, icon: LuListTodo },
    { name: "Keyword Tracking", path: `/${base}/seo/keywords`, icon: LuKeyRound },
    { name: "Goals & Targets", path: `/${base}/seo/goals`, icon: LuTarget },
    { name: "Audits & Issues", path: `/${base}/seo/issues`, icon: LuBug },
    { name: "Reports", path: `/${base}/seo/reports`, icon: LuFileText },
    { name: "Integrations", path: `/${base}/seo/integrations`, icon: LuPlug },
    { name: "Team KPI", path: `/${base}/seo/kpi`, icon: LuGauge },
  ],
});

export const sidebarConfig = {
  admin: [
    { name: "Home", path: "/admin", icon: FiHome },
    { name: "Sticky Notes", path: "/admin/stickynotes", icon: TbPencilHeart },
    { name: "Habit Tracker", path: "/admin/habits", icon: LuSprout },
    { name: "Announcements", path: "/admin/announcements", icon: LuMegaphone },
    { name: "Clients", path: "/admin/clients", icon: LuBuilding2, permissionKey: "manage_clients" },
    { name: "Projects", path: "/admin/projects", icon: LuFolderKanban, permissionKey: "manage_projects" },
    {
      name: "Tasks",
      path: "/admin/tasks",
      icon: LuListTodo,
      children: [
        { name: "Status Overview", path: "/admin/status-overview", icon: LuListChecks },
        { name: "SM Tasks", path: "/admin/sm-tasks", icon: LuListTodo },
        { name: "Designer Tasks", path: "/admin/designer-tasks", icon: LuPalette, permissionKey: "manage_projects" },
        { name: "Cinematographer Tasks", path: "/admin/cinematographer-tasks", icon: LuVideo, permissionKey: "manage_projects" },
      ],
    },
    { name: "HR", path: "/admin/hr-tasks", icon: LuBriefcase, permissionKey: "manage_tasks" },
    {
      name: "All Calendar",
      path: "/admin/Shootcalendor",
      icon: LuCalendarDays,
      children: [
        { name: "Shoot Calendar", path: "/admin/Shootcalendor", icon: LuCalendarDays },
        { name: "Content Calendar", path: "/admin/content-calendar", icon: LuCalendarRange },
        { name: "Content Report", path: "/admin/content-calendar-report", icon: LuChartColumn },
        { name: "Calendar", path: "/admin/event-calendar", icon: LuCalendarCheck },
      ],
    },
    {
      name: "Sales CRM",
      path: "/admin/crm/leads",
      icon: LuTarget,
      children: [
        { name: "Leads", path: "/admin/crm/leads", icon: LuContact },
        { name: "Sales Pipeline", path: "/admin/crm/sales-pipeline", icon: FiTrendingUp },
        { name: "Deals", path: "/admin/crm/deals", icon: LuHandshake },
        { name: "Contacts", path: "/admin/crm/contacts", icon: LuUsers },
      ],
    },
    qualityMenu("admin"),
    seoMenu("admin"),
    { name: "Workload", path: "/admin/workload", icon: LuActivity },
    { name: "Chat", path: "/admin/chat", icon: LuMessagesSquare },
    { name: "Rooms", path: "/admin/rooms", icon: LuDoorOpen },
    { name: "MOM / Client Calls", path: "/admin/mom-points", icon: LuStickyNote },
    { name: "Users", path: "/admin/users", icon: LuUsers, permissionKey: "manage_users" },
    { name: "SM Credentials", path: "/admin/social-accounts", icon: FiKey, permissionKey: "manage_clients" },
    { name: "Influencer / Model Data", path: "/admin/influencers&modalData", icon: LuUsers, permissionKey: "manage_clients" },
    { name: "Reports", path: "/admin/eod-reports", icon: FiBarChart2, permissionKey: "view_reports" },
    { name: "Portfolio", path: "/admin/portfolio", icon: LuFolderOpen, permissionKey: "manage_portfolios" },
    // { name: "Template", path: "/admin/template-library", icon: LuLayoutTemplate, permissionKey: "manage_settings" },
    { name: "PartnerHub", path: "/admin/partnerhub", icon: LuHandshake, permissionKey: "manage_settings" },
    { name: "Assets Request", path: "/admin/resources", icon: LuPackage },
    { name: "Profile", path: "/admin/profile", icon: FiUser },
    { name: "Settings", path: "/admin/settings", icon: FiSettings },
  ],

  operationmanager: [
    { name: "Home", path: "/operationmanager", icon: FiHome },
    { name: "Sticky Notes", path: "/operationmanager/stickynotes", icon: TbPencilHeart },
    { name: "Habit Tracker", path: "/operationmanager/habits", icon: LuSprout },
    { name: "Announcements", path: "/operationmanager/announcements", icon: LuMegaphone },
    { name: "Clients", path: "/operationmanager/clients", icon: LuBuilding2, permissionKey: "manage_clients" },
    { name: "Projects", path: "/operationmanager/projects", icon: LuFolderKanban, permissionKey: "manage_projects" },
    {
      name: "Tasks",
      path: "/operationmanager/tasks",
      icon: LuListTodo,
      children: [
        { name: "Status Overview", path: "/operationmanager/status-overview", icon: LuListChecks },
        { name: "SM Tasks", path: "/operationmanager/sm-tasks", icon: LuListTodo },
        { name: "Designer Tasks", path: "/operationmanager/designer-tasks", icon: LuPalette, permissionKey: "manage_projects" },
        { name: "Cinematographer Tasks", path: "/operationmanager/cinematographer-tasks", icon: LuVideo, permissionKey: "manage_projects" },
      ],
    },
    { name: "HR", path: "/operationmanager/hr-tasks", icon: LuBriefcase, permissionKey: "manage_tasks" },
    {
      name: "All Calendar",
      path: "/operationmanager/Shootcalendor",
      icon: LuCalendarDays,
      children: [
        { name: "Shoot Calendar", path: "/operationmanager/Shootcalendor", icon: LuCalendarDays },
        { name: "Content Calendar", path: "/operationmanager/content-calendar", icon: LuCalendarRange },
        { name: "Content Report", path: "/operationmanager/content-calendar-report", icon: LuChartColumn },
        { name: "Calendar", path: "/operationmanager/event-calendar", icon: LuCalendarCheck },
      ],
    },
    qualityMenu("operationmanager"),
    seoMenu("operationmanager"),
    { name: "Workload", path: "/operationmanager/workload", icon: LuActivity },
    { name: "Chat", path: "/operationmanager/chat", icon: LuMessagesSquare },
    { name: "Rooms", path: "/operationmanager/rooms", icon: LuDoorOpen },
    { name: "MOM / Client Calls", path: "/operationmanager/mom-points", icon: LuStickyNote },
    { name: "Users", path: "/operationmanager/users", icon: LuUsers, permissionKey: "manage_users" },
    { name: "SM Credentials", path: "/operationmanager/social-accounts", icon: FiKey, permissionKey: "manage_clients" },
    { name: "Influencer / Model Data", path: "/operationmanager/influencers&modalData", icon: LuUsers, permissionKey: "manage_clients" },
    { name: "Reports", path: "/operationmanager/eod-reports", icon: FiBarChart2, permissionKey: "view_reports" },
    { name: "Portfolio", path: "/operationmanager/portfolio", icon: LuFolderOpen, permissionKey: "manage_portfolios" },
    // { name: "Template Library", path: "/operationmanager/template-library", icon: LuLayoutTemplate, permissionKey: "manage_settings" },
    { name: "Assets Request", path: "/operationmanager/resources", icon: LuPackage },
    { name: "Profile", path: "/operationmanager/profile", icon: FiUser },
    { name: "Settings", path: "/operationmanager/settings", icon: FiSettings },
  ],

  team: [
    { name: "Home", path: "/team", icon: FiHome },
    { name: "Sticky Notes", path: "/team/stickynotes", icon: TbPencilHeart },
    { name: "Habit Tracker", path: "/team/habits", icon: LuSprout },
    { name: "Announcements", path: "/team/announcements", icon: LuMegaphone },
    { name: "Clients", path: "/team/clients", icon: LuBuilding2, permissionKey: "manage_clients" },
    { name: "Projects", path: "/team/projects", icon: LuFolderKanban, permissionKey: "manage_projects" },
    {
      name: "Tasks",
      path: "/team/tasks",
      icon: LuListTodo,
      children: [
        { name: "Status Overview", path: "/team/status-overview", icon: LuListChecks },
        { name: "SM Tasks", path: "/team/sm-tasks", icon: LuListTodo },
        { name: "Designer Tasks", path: "/team/designer-tasks", icon: LuPalette, permissionKey: "manage_projects" },
        { name: "Cinematographer Tasks", path: "/team/cinematographer-tasks", icon: LuVideo, permissionKey: "manage_projects" },
        { name: "Assigned Tasks", path: "/team/tasks", icon: LuClipboardCheck, permissionKey: "manage_tasks" },
      ],
    },
    {
      name: "All Calendar",
      path: "/team/Shootcalendor",
      icon: LuCalendarDays,
      children: [
        { name: "Shoot Calendar", path: "/team/Shootcalendor", icon: LuCalendarDays, permissionKey: "manage_shoots" },
        { name: "Content Calendar", path: "/team/content-calendar", icon: LuCalendarRange },
        { name: "Calendar", path: "/team/event-calendar", icon: LuCalendarCheck },
      ],
    },
    crmMenu("team"),
    qualityMenu("team"),
    seoMenu("team"),
    { name: "Workload", path: "/team/workload", icon: LuActivity },
    { name: "Chat", path: "/team/chat", icon: LuMessagesSquare },
    { name: "Rooms", path: "/team/rooms", icon: LuDoorOpen },
    { name: "MOM / Client Calls", path: "/team/mom-points", icon: LuStickyNote },
    { name: "SM Credentials", path: "/team/social-accounts", icon: FiKey, permissionKey: "manage_clients" },
    { name: "Influencer / Model Data", path: "/team/influencers&modalData", icon: LuUsers, permissionKey: "manage_clients" },
    { name: "My Reports", path: "/team/eod-reports", icon: FiBarChart2, permissionKey: "view_reports" },
    { name: "Portfolio", path: "/team/portfolio", icon: LuFolderOpen, permissionKey: "manage_portfolios" },
    { name: "Users", path: "/team/users", icon: LuUsers, permissionKey: "manage_users" },
    { name: "Assets Request", path: "/team/resources", icon: LuPackage },
    { name: "Profile", path: "/team/profile", icon: FiUser },
    { name: "Settings", path: "/team/settings", icon: FiSettings },
  ],

  humanresource: [
    { name: "Home", path: "/humanresource", icon: FiHome },
    { name: "Sticky Notes", path: "/humanresource/stickynotes", icon: TbPencilHeart },
    { name: "Habit Tracker", path: "/humanresource/habits", icon: LuSprout },
    { name: "Announcements", path: "/humanresource/announcements", icon: LuMegaphone },
    { name: "Projects", path: "/humanresource/projects", icon: LuFolderKanban, permissionKey: "manage_projects" },
    { name: "HR", path: "/humanresource/hr-tasks", icon: LuListTodo },
    {
      name: "All Calendar",
      path: "/humanresource/Shootcalendor",
      icon: LuCalendarDays,
      children: [
        { name: "Shoot Calendar", path: "/humanresource/Shootcalendor", icon: LuCalendarDays, permissionKey: "manage_shoots" },
        { name: "Content Calendar", path: "/humanresource/content-calendar", icon: LuCalendarRange },
        { name: "Calendar", path: "/humanresource/event-calendar", icon: LuCalendarCheck },
      ],
    },
    { name: "Chat", path: "/humanresource/chat", icon: LuMessagesSquare },
    { name: "Rooms", path: "/humanresource/rooms", icon: LuDoorOpen },
    { name: "MOM / Client Calls", path: "/humanresource/mom-points", icon: LuStickyNote },
    // { name: "Workload", path: "/humanresource/workload", icon: LuActivity },
    { name: "SM Credentials", path: "/humanresource/social-accounts", icon: FiKey, permissionKey: "manage_clients" },
    { name: "Portfolio", path: "/humanresource/portfolio", icon: LuFolderOpen, permissionKey: "manage_portfolios" },
    { name: "Users", path: "/humanresource/users", icon: LuUsers, permissionKey: "manage_users" },
    { name: "Assets Request", path: "/humanresource/resources", icon: LuPackage },
    { name: "Profile", path: "/humanresource/profile", icon: FiUser },
    { name: "Settings", path: "/humanresource/settings", icon: FiSettings },
  ],

  socialmediamanager: [
    { name: "Home", path: "/socialmediamanager", icon: FiHome },
    { name: "Sticky Notes", path: "/socialmediamanager/stickynotes", icon: TbPencilHeart },
    { name: "Habit Tracker", path: "/socialmediamanager/habits", icon: LuSprout },
    { name: "Announcements", path: "/socialmediamanager/announcements", icon: LuMegaphone },
    { name: "Clients", path: "/socialmediamanager/clients", icon: LuBuilding2, permissionKey: "manage_clients" },
    { name: "Projects", path: "/socialmediamanager/projects", icon: LuFolderKanban, permissionKey: "manage_projects" },
    {
      name: "Tasks",
      path: "/socialmediamanager/tasks",
      icon: LuListTodo,
      children: [
        { name: "Status Overview", path: "/socialmediamanager/status-overview", icon: LuListChecks },
        { name: "SM Tasks", path: "/socialmediamanager/sm-tasks", icon: LuListTodo },
        { name: "Designer Tasks", path: "/socialmediamanager/designer-tasks", icon: LuPalette },
        { name: "Cinematographer Tasks", path: "/socialmediamanager/cinematographer-tasks", icon: LuVideo },
      ],
    },
    {
      name: "All Calendar",
      path: "/socialmediamanager/Shootcalendor",
      icon: LuCalendarDays,
      children: [
        { name: "Shoot Calendar", path: "/socialmediamanager/Shootcalendor", icon: LuCalendarDays },
        { name: "Content Calendar", path: "/socialmediamanager/content-calendar", icon: LuCalendarRange },
        { name: "Calendar", path: "/socialmediamanager/event-calendar", icon: LuCalendarCheck },
      ],
    },
    qualityMenu("socialmediamanager"),
    { name: "Chat", path: "/socialmediamanager/chat", icon: LuMessagesSquare },
    { name: "Rooms", path: "/socialmediamanager/rooms", icon: LuDoorOpen },
    { name: "MOM / Client Calls", path: "/socialmediamanager/mom-points", icon: LuStickyNote },
    { name: "SM Credentials", path: "/socialmediamanager/social-accounts", icon: FiKey, permissionKey: "manage_clients" },
    { name: "Influencer / Model Data", path: "/socialmediamanager/influencers&modalData", icon: LuUsers, permissionKey: "manage_clients" },
    { name: "Reports", path: "/socialmediamanager/eod-reports", icon: FiBarChart2, permissionKey: "view_reports" },
    { name: "Assets Request", path: "/socialmediamanager/resources", icon: LuPackage },
    { name: "Profile", path: "/socialmediamanager/profile", icon: FiUser },
    { name: "Settings", path: "/socialmediamanager/settings", icon: FiSettings },
  ],
};

// Invoice workspace has its own layout (pages/invoice/Shell.jsx)


sidebarConfig.hr = sidebarConfig.humanresource;
sidebarConfig.socialmediahead = sidebarConfig.socialmediamanager;
