import React, { Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import ScrollToTop from "../components/common/ScrollToTop";

// Synchronous core wrappers
import ProtectedRoute from "../components/common/ProtectedRoute.jsx";

// Helper to retry dynamic imports when chunks fail to load (e.g., after a new deployment)
const lazyWithRetry = (importFn) => {
  return React.lazy(async () => {
    try {
      const module = await importFn();
      window.sessionStorage.removeItem("lazy-retry-failed");
      return module;
    } catch (error) {
      // Check if we have already retried to prevent infinite reloads
      const hasRetried = window.sessionStorage.getItem("lazy-retry-failed");
      if (!hasRetried) {
        window.sessionStorage.setItem("lazy-retry-failed", "true");
        window.location.reload();
        return new Promise(() => {}); // Return a pending promise to avoid rendering broken state before reload
      }
      throw error;
    }
  });
};

// Core layout & pages for instant dashboard transition
const Login = lazyWithRetry(() => import("../pages/auth/Login.jsx"));
const CandidateApply = lazyWithRetry(() => import("../pages/hrTasks/CandidateApply.jsx"));
const InterviewFeedbackForm = lazyWithRetry(() => import("../pages/hrTasks/InterviewFeedbackForm.jsx"));
import DashboardLayout from "../components/layout/DashboardLayout.jsx";
import Dashboardmain from "../pages/Dashboard/Dashboardmain.jsx";
const Project = lazyWithRetry(() => import("../pages/projects/Project.jsx"));
const DesignerTasks = lazyWithRetry(
  () => import("../pages/projects/DesignerTasks.jsx"),
);
const CinematographerTasks = lazyWithRetry(
  () => import("../pages/projects/CinematographerTasks.jsx"),
);
const AdminUsers = lazyWithRetry(() => import("../pages/admin/AdminUsers.jsx"));
const PartnerHub = lazyWithRetry(
  () => import("../pages/admin/partnerhub/PartnerHub.jsx"),
);
const Profile = lazyWithRetry(() => import("../pages/profile/Profile.jsx"));
const Settings = lazyWithRetry(() => import("../pages/settings/Settings.jsx"));
const OperationHome = lazyWithRetry(
  () => import("../pages/OperationMananger/OperationHome.jsx"),
);
const OperationProjects = lazyWithRetry(
  () => import("../pages/OperationMananger/OperationProjects.jsx"),
);
const TeamHome = lazyWithRetry(() => import("../pages/team/TeamHome.jsx"));
const EodReports = lazyWithRetry(() => import("../pages/team/EodReports.jsx"));
const AdminEodReports = lazyWithRetry(
  () => import("../pages/admin/AdminEodReports.jsx"),
);
const Templatelib = lazyWithRetry(
  () => import("../pages/admin/templatelibrary/Templatelib.jsx"),
);
const Clients = lazyWithRetry(
  () => import("../pages/admin/clients/Clients.jsx"),
);
const ClientSplit = lazyWithRetry(
  () => import("../pages/admin/clients/ClientSplit.jsx"),
);
const Notifications = lazyWithRetry(
  () => import("../pages/notifications/Notifications.jsx"),
);
const Task = lazyWithRetry(() => import("../pages/tasks/Task.jsx"));
const ChatPage = lazyWithRetry(() => import("../pages/chat/ChatPage.jsx"));
const Rooms = lazyWithRetry(() => import("../pages/rooms/Rooms.jsx"));
const RoomDetail = lazyWithRetry(() => import("../pages/rooms/RoomDetail.jsx"));
const JoinRoomRedirect = lazyWithRetry(() => import("../pages/rooms/JoinRoomRedirect.jsx"));
const Portfolio = lazyWithRetry(
  () => import("../pages/admin/portfolio/Portfolio.jsx"),
);
const Workload = lazyWithRetry(() => import("../pages/workload/Workload.jsx"));
const Announcements = lazyWithRetry(
  () => import("../pages/announcements/Announcements.jsx"),
);
const Stickynotes = lazyWithRetry(
  () => import("../pages/admin/Stickynotes.jsx"),
);
const SocialAccounts = lazyWithRetry(
  () => import("../pages/socialAccounts/SocialAccounts.jsx"),
);
const Influencers = lazyWithRetry(
  () => import("../pages/influencers/Influencers.jsx"),
);
const ClientCalls = lazyWithRetry(
  () => import("../pages/client-calls/ClientCalls.jsx"),
);
const MomPoints = lazyWithRetry(
  () => import("../pages/mom/MomPoints.jsx"),
);
const AllCalendar = lazyWithRetry(
  () => import("../pages/calendar/AllCalendar.jsx"),
);

const EventCalendar = lazyWithRetry(
  () => import("../pages/calendar/EventCalendar.jsx"),
);
const ShootCommitmentPage = lazyWithRetry(
  () => import("../pages/calendar/shoot/ShootCommitmentPage.jsx"),
);
const ShootNonCommitmentPage = lazyWithRetry(
  () => import("../pages/calendar/shoot/ShootNonCommitmentPage.jsx"),
);

const SmTasks = lazyWithRetry(
  () => import("../pages/socialmedia/SmTasks.jsx"),
);

const ContentCalendar = lazyWithRetry(
  () => import("../pages/socialmedia/ContentCalendar.jsx"),
);
const ContentCalendarReport = lazyWithRetry(
  () => import("../pages/socialmedia/ContentCalendarReport.jsx"),
);
const HrTasks = lazyWithRetry(
  () => import("../pages/hrTasks/HrTasksTabs.jsx"),
);
const HrDailyTask = lazyWithRetry(
  () => import("../pages/hrTasks/HrDailyTask.jsx"),
);
const HrDailyReport = lazyWithRetry(
  () => import("../pages/hrTasks/HrDailyReport.jsx"),
);
const StatusOverview = lazyWithRetry(
  () => import("../pages/tasks/StatusOverview.jsx"),
);
const Leads = lazyWithRetry(() => import("../pages/crm/Leads.jsx"));
const SalesPipeline = lazyWithRetry(() => import("../pages/crm/SalesPipeline.jsx"));
const Deals = lazyWithRetry(() => import("../pages/crm/Deals.jsx"));
const Contacts = lazyWithRetry(() => import("../pages/crm/Contacts.jsx"));
const FollowUps = lazyWithRetry(() => import("../pages/crm/FollowUps.jsx"));
const ErrorLog = lazyWithRetry(() => import("../pages/quality/ErrorLog.jsx"));
const ClientEscalations = lazyWithRetry(() => import("../pages/quality/ClientEscalations.jsx"));
const QcReview = lazyWithRetry(() => import("../pages/quality/QcReview.jsx"));
const QualityReports = lazyWithRetry(() => import("../pages/quality/QualityReports.jsx"));
const ResourceModule = lazyWithRetry(() => import("../pages/resources/ResourceModule.jsx"));
const InvoiceDashboard = lazyWithRetry(() => import("../pages/invoice/InvoiceDashboard.jsx"));
const InvoiceCustomers = lazyWithRetry(() => import("../pages/invoice/Customers.jsx"));
const InvoiceItems = lazyWithRetry(() => import("../pages/invoice/Items.jsx"));
const InvoiceList = lazyWithRetry(() => import("../pages/invoice/Invoices.jsx"));
const InvoiceEditor = lazyWithRetry(() => import("../pages/invoice/InvoiceEditor.jsx"));
const InvoiceView = lazyWithRetry(() => import("../pages/invoice/InvoiceView.jsx"));
const InvoicePayments = lazyWithRetry(() => import("../pages/invoice/Payments.jsx"));
const InvoiceSettings = lazyWithRetry(() => import("../pages/invoice/InvoiceSettings.jsx"));
const InvoiceQuotes = lazyWithRetry(() => import("../pages/invoice/Quotes.jsx"));
const InvoiceQuoteView = lazyWithRetry(() => import("../pages/invoice/QuoteView.jsx"));
const InvoiceCreditNotes = lazyWithRetry(() => import("../pages/invoice/CreditNotes.jsx"));
const InvoiceCreditNoteView = lazyWithRetry(() => import("../pages/invoice/CreditNoteView.jsx"));
const InvoiceRecurring = lazyWithRetry(() => import("../pages/invoice/Recurring.jsx"));
const InvoiceExpenses = lazyWithRetry(() => import("../pages/invoice/Expenses.jsx"));
const InvoiceReports = lazyWithRetry(() => import("../pages/invoice/Reports.jsx"));
const InvoiceGst = lazyWithRetry(() => import("../pages/invoice/GstReturns.jsx"));
const InvoiceProjects = lazyWithRetry(() => import("../pages/invoice/Projects.jsx"));
const InvoiceProjectView = lazyWithRetry(() => import("../pages/invoice/ProjectView.jsx"));
const InvoiceTimesheet = lazyWithRetry(() => import("../pages/invoice/Timesheet.jsx"));
const InvoiceRetainers = lazyWithRetry(() => import("../pages/invoice/Retainers.jsx"));
const InvoiceChallans = lazyWithRetry(() => import("../pages/invoice/Challans.jsx"));
const InvoiceHelp = lazyWithRetry(() => import("../pages/invoice/Help.jsx"));
const InvoiceShell = lazyWithRetry(() => import("../pages/invoice/InvoiceShell.jsx"));
const PortalInvoice = lazyWithRetry(() => import("../pages/invoice/portal/Portal.jsx").then((m) => ({ default: m.PortalInvoice })));
const PortalQuote = lazyWithRetry(() => import("../pages/invoice/portal/Portal.jsx").then((m) => ({ default: m.PortalQuote })));
const PortalCustomer = lazyWithRetry(() => import("../pages/invoice/portal/Portal.jsx").then((m) => ({ default: m.PortalCustomer })));
const SeoModule = lazyWithRetry(() => import("../pages/seo/SeoModule.jsx"));

// Dictionary of route preloading functions for hover-intent preloading
export const routePreloaders = {
  dashboard: () => import("../pages/Dashboard/Dashboardmain.jsx"),
  projects: () => import("../pages/projects/Project.jsx"),
  designerTasks: () => import("../pages/projects/DesignerTasks.jsx"),
  cinematographerTasks: () => import("../pages/projects/CinematographerTasks.jsx"),
  clients: () => import("../pages/admin/clients/Clients.jsx"),
  clientSplit: () => import("../pages/admin/clients/ClientSplit.jsx"),
  users: () => import("../pages/admin/AdminUsers.jsx"),
  tasks: () => import("../pages/tasks/Task.jsx"),
  settings: () => import("../pages/settings/Settings.jsx"),
  profile: () => import("../pages/profile/Profile.jsx"),
  notifications: () => import("../pages/notifications/Notifications.jsx"),
  portfolio: () => import("../pages/admin/portfolio/Portfolio.jsx"),
  eodReports: () => import("../pages/admin/AdminEodReports.jsx"),
  stickyNotes: () => import("../pages/admin/Stickynotes.jsx"),
  socialAccounts: () => import("../pages/socialAccounts/SocialAccounts.jsx"),
  clientCalls: () => import("../pages/client-calls/ClientCalls.jsx"),
  momPoints: () => import("../pages/mom/MomPoints.jsx"),
  chat: () => import("../pages/chat/ChatPage.jsx"),
  rooms: () => import("../pages/rooms/Rooms.jsx"),
  workload: () => import("../pages/workload/Workload.jsx"),
  calendar: () => import("../pages/calendar/AllCalendar.jsx"),

  eventCalendar: () => import("../pages/calendar/EventCalendar.jsx"),
  smTasks: () => import("../pages/socialmedia/SmTasks.jsx"),
  contentCalendar: () => import("../pages/socialmedia/ContentCalendar.jsx"),
  hrTasks: () => import("../pages/hrTasks/HrTasksTabs.jsx"),
  statusOverview: () => import("../pages/tasks/StatusOverview.jsx"),
  leads: () => import("../pages/crm/Leads.jsx"),
  salesPipeline: () => import("../pages/crm/SalesPipeline.jsx"),
  deals: () => import("../pages/crm/Deals.jsx"),
  contacts: () => import("../pages/crm/Contacts.jsx"),
  followUps: () => import("../pages/crm/FollowUps.jsx"),
  errorLog: () => import("../pages/quality/ErrorLog.jsx"),
  clientEscalations: () => import("../pages/quality/ClientEscalations.jsx"),
  qcReview: () => import("../pages/quality/QcReview.jsx"),
  qualityReports: () => import("../pages/quality/QualityReports.jsx"),
};

export const preloadRoute = (path) => {
  if (!path) return;
  const p = path.toLowerCase();
  if (p.endsWith("/projects")) routePreloaders.projects?.();
  else if (p.endsWith("/designer-tasks")) routePreloaders.designerTasks?.();
  else if (p.endsWith("/cinematographer-tasks")) routePreloaders.cinematographerTasks?.();
  else if (p.endsWith("/status-overview")) routePreloaders.statusOverview?.();
  else if (p.endsWith("/crm/leads")) routePreloaders.leads?.();
  else if (p.endsWith("/crm/sales-pipeline")) routePreloaders.salesPipeline?.();
  else if (p.endsWith("/crm/deals")) routePreloaders.deals?.();
  else if (p.endsWith("/crm/contacts")) routePreloaders.contacts?.();
  else if (p.endsWith("/crm/follow-ups")) routePreloaders.followUps?.();
  else if (p.endsWith("/quality/error-log")) routePreloaders.errorLog?.();
  else if (p.endsWith("/quality/escalations")) routePreloaders.clientEscalations?.();
  else if (p.endsWith("/quality/qc-review")) routePreloaders.qcReview?.();
  else if (p.endsWith("/quality/reports")) routePreloaders.qualityReports?.();
  else if (p.endsWith("/sm-tasks") || p.endsWith("/sm-task")) routePreloaders.smTasks?.();
  else if (p.endsWith("/content-calendar") || p.endsWith("/content-calendor")) routePreloaders.contentCalendar?.();
  else if (p.endsWith("/hr-tasks") || p.endsWith("/hr-task")) routePreloaders.hrTasks?.();
  else if (p.endsWith("/hr-daily-task")) import("../pages/hrTasks/HrDailyTask.jsx");
  else if (p.endsWith("/clients")) routePreloaders.clients?.();
  else if (p.endsWith("/client-split")) routePreloaders.clientSplit?.();
  else if (p.endsWith("/users")) routePreloaders.users?.();
  else if (p.endsWith("/tasks")) routePreloaders.tasks?.();
  else if (p.endsWith("/settings")) routePreloaders.settings?.();
  else if (p.endsWith("/profile")) routePreloaders.profile?.();
  else if (p.endsWith("/notifications")) routePreloaders.notifications?.();
  else if (p.endsWith("/portfolio")) routePreloaders.portfolio?.();
  else if (p.endsWith("/reports") || p.endsWith("/my-reports")) routePreloaders.eodReports?.();
  else if (p.endsWith("/stickynotes")) routePreloaders.stickyNotes?.();
  else if (p.endsWith("/social-accounts")) routePreloaders.socialAccounts?.();
  else if (p.endsWith("/client-calls")) routePreloaders.clientCalls?.();
  else if (p.endsWith("/mom-points")) routePreloaders.momPoints?.();
  else if (p.endsWith("/chat")) routePreloaders.chat?.();
  else if (p.endsWith("/rooms")) routePreloaders.rooms?.();
  else if (p.endsWith("/workload")) routePreloaders.workload?.();
  else if (
    p.endsWith("/calendar") ||
    p.endsWith("/all-calendar") ||
    p.endsWith("/shootcalendor") ||
    p.endsWith("/shoot-calendar") ||
    p.endsWith("/shootcalendar")
  )
    routePreloaders.calendar?.();

  else if (p.endsWith("/event-calendar"))
    routePreloaders.eventCalendar?.();
  else routePreloaders.dashboard?.(); // Fallback for root paths like /admin, /team
};

// Elegant, premium animated page loader
const PageLoader = () => (
  <div className="fixed inset-0 bg-slate-50 dark:bg-[#020710] flex flex-col items-center justify-center z-[9999]">
    <div className="relative w-12 h-12 flex items-center justify-center">
      <div className="absolute inset-0 rounded-full border-[3px] border-slate-200 dark:border-slate-800/80" />
      <div className="absolute inset-0 rounded-full border-[3px] border-indigo-500 dark:border-indigo-400 border-t-transparent animate-spin" />
    </div>
    <span className="mt-4 text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-widest uppercase animate-pulse select-none">
      Loading...
    </span>
  </div>
);



const ShootCalendarRedirect = () => {
  const { user } = useSelector((state) => state.auth);
  const role = user?.role || "admin";
  return <Navigate to={`/${role}/Shootcalendor`} replace />;
};

const AppRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <ScrollToTop />
      <Routes>
        {/* LOGIN */}
        <Route path="/" element={<Login />} />

        {/* PUBLIC CANDIDATE REGISTRATION (QR code target) */}
        <Route path="/candidate-apply" element={<CandidateApply />} />
        {/* Customer portal of the invoicing workspace: private links, no sign-in */}
        <Route path="/portal/i/:token" element={<PortalInvoice />} />
        <Route path="/portal/q/:token" element={<PortalQuote />} />
        <Route path="/portal/c/:token" element={<PortalCustomer />} />
        <Route path="/portal/c/:token/i/:id" element={<PortalInvoice />} />
        {/* PUBLIC INTERVIEW FEEDBACK (QR code target) */}
        <Route path="/interview-feedback" element={<InterviewFeedbackForm />} />
        {/* PUBLIC SHOOT COMMITMENT FORM (QR code target) */}
        <Route path="/shoot-commitment/:id" element={<ShootCommitmentPage />} />
        {/* PUBLIC SHOOT NON-COMMITMENT FORM (QR code target) */}
        <Route path="/shoot-non-commitment/:id" element={<ShootNonCommitmentPage />} />

        {/* SORTED ROOMS INVITE LINK (code in URL fragment) */}
        <Route path="/rooms/join" element={<JoinRoomRedirect />} />



        {/* DIRECT SHOOT CALENDAR REDIRECT */}
        <Route
          path="/shoot-calendar"
          element={
            <ProtectedRoute>
              <ShootCalendarRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/shootcalendar"
          element={
            <ProtectedRoute>
              <ShootCalendarRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/Shootcalendor"
          element={
            <ProtectedRoute>
              <ShootCalendarRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/shootcalendor"
          element={
            <ProtectedRoute>
              <ShootCalendarRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/all-calendar"
          element={
            <ProtectedRoute>
              <ShootCalendarRedirect />
            </ProtectedRoute>
          }
        />

        {/* ADMIN ROUTES */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <DashboardLayout role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboardmain />} />

          <Route
            path="social-accounts"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <SocialAccounts />
              </ProtectedRoute>
            }
          />
          <Route path="influencers" element={<Navigate to="../influencers&modalData" replace />} />
          <Route
            path="influencers&modalData"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Influencers />
              </ProtectedRoute>
            }
          />

          <Route path="crm/leads" element={<Leads />} />
          <Route path="crm/sales-pipeline" element={<SalesPipeline />} />
          <Route path="crm/deals" element={<Deals />} />
          <Route path="crm/contacts" element={<Contacts />} />
          <Route path="crm/follow-ups" element={<FollowUps />} />
          <Route path="sm-tasks" element={<SmTasks />} />
          <Route path="sm-task" element={<SmTasks />} />
          <Route path="content-calendar" element={<ContentCalendar />} />
          <Route path="content-calendor" element={<ContentCalendar />} />
          <Route
            path="content-calendar-report"
            element={
              <ProtectedRoute allowedRoles={["admin", "operationmanager"]}>
                <ContentCalendarReport />
              </ProtectedRoute>
            }
          />

          <Route
            path="clients"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Clients />
              </ProtectedRoute>
            }
          />

          <Route
            path="client-split"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <ClientSplit />
              </ProtectedRoute>
            }
          />

          <Route
            path="portfolio"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Portfolio />
              </ProtectedRoute>
            }
          />

          <Route
            path="projects"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <Project />
              </ProtectedRoute>
            }
          />

          <Route
            path="designer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <DesignerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="status-overview"
            element={
              <ProtectedRoute>
                <StatusOverview />
              </ProtectedRoute>
            }
          />

          <Route
            path="cinematographer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <CinematographerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="tasks"
            element={
              <ProtectedRoute requiredPermission="manage_tasks">
                <Task />
              </ProtectedRoute>
            }
          />

          <Route path="hr-tasks" element={<HrTasks />} />
          <Route path="hr-task" element={<HrTasks />} />
          <Route path="hr-daily-task" element={<HrDailyTask />} />
          <Route path="hr-daily-report" element={<HrDailyReport />} />

          <Route
            path="users"
            element={
              <ProtectedRoute requiredPermission="manage_users">
                <AdminUsers />
              </ProtectedRoute>
            }
          />



          <Route path="workload" element={<Workload />} />

          <Route
            path="eod-reports"
            element={
              <ProtectedRoute requiredPermission="view_reports">
                <AdminEodReports />
              </ProtectedRoute>
            }
          />

          <Route path="profile" element={<Profile />} />

          <Route path="settings" element={<Settings />} />

          <Route
            path="template-library"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Templatelib />
              </ProtectedRoute>
            }
          />

          <Route
            path="partnerhub"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <PartnerHub />
              </ProtectedRoute>
            }
          />

          <Route path="notifications" element={<Notifications />} />

          <Route path="announcements" element={<Announcements />} />
          <Route path="stickynotes" element={<Stickynotes />} />

          <Route path="all-calendar" element={<AllCalendar />} />
          <Route path="Shootcalendor" element={<AllCalendar />} />
          <Route path="shootcalendor" element={<AllCalendar />} />
          <Route path="shoot-calendar" element={<AllCalendar />} />

          <Route path="event-calendar" element={<EventCalendar />} />

          <Route path="chat" element={<ChatPage />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="resources" element={<ResourceModule />} />
          <Route path="rooms/:roomId" element={<RoomDetail />} />
          <Route path="client-calls" element={<ClientCalls />} />
          <Route path="quality/error-log" element={<ErrorLog />} />
          <Route path="quality/escalations" element={<ClientEscalations />} />
          <Route path="quality/qc-review" element={<QcReview />} />
          <Route path="quality/reports" element={<QualityReports />} />
          <Route path="seo" element={<SeoModule page="overview" />} />
          <Route path="seo/overview" element={<SeoModule page="overview" />} />
          <Route path="seo/projects" element={<SeoModule page="projects" />} />
          <Route path="seo/templates" element={<SeoModule page="templates" />} />
          <Route path="seo/projects/:projectId" element={<SeoModule page="workspace" />} />
          <Route path="seo/projects/:projectId/:tab" element={<SeoModule page="workspace" />} />
          <Route path="seo/tasks" element={<SeoModule page="tasks" />} />
          <Route path="seo/issues" element={<SeoModule page="issues" />} />
          <Route path="seo/keywords" element={<SeoModule page="keywords" />} />
          <Route path="seo/goals" element={<SeoModule page="goals" />} />
          <Route path="seo/integrations" element={<SeoModule page="integrations" />} />
          <Route path="seo/reports" element={<SeoModule page="reports" />} />
          <Route path="seo/kpi" element={<SeoModule page="kpi" />} />
          <Route path="mom-points" element={<MomPoints />} />
        </Route>

        {/* OPERATION MANAGER ROUTES */}
        <Route
          path="/operationmanager"
          element={
            <ProtectedRoute allowedRoles={["operationmanager"]}>
              <DashboardLayout role="operationmanager" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboardmain />} />

          <Route path="announcements" element={<Announcements />} />
          <Route path="stickynotes" element={<Stickynotes />} />

          <Route path="all-calendar" element={<AllCalendar />} />
          <Route path="Shootcalendor" element={<AllCalendar />} />
          <Route path="shootcalendor" element={<AllCalendar />} />
          <Route path="shoot-calendar" element={<AllCalendar />} />

          <Route path="event-calendar" element={<EventCalendar />} />

          <Route
            path="social-accounts"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <SocialAccounts />
              </ProtectedRoute>
            }
          />
          <Route path="influencers" element={<Navigate to="../influencers&modalData" replace />} />
          <Route
            path="influencers&modalData"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Influencers />
              </ProtectedRoute>
            }
          />

          <Route path="sm-tasks" element={<SmTasks />} />
          <Route path="sm-task" element={<SmTasks />} />
          <Route path="content-calendar" element={<ContentCalendar />} />
          <Route path="content-calendor" element={<ContentCalendar />} />
          <Route
            path="content-calendar-report"
            element={
              <ProtectedRoute allowedRoles={["admin", "operationmanager"]}>
                <ContentCalendarReport />
              </ProtectedRoute>
            }
          />

          <Route
            path="clients"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Clients />
              </ProtectedRoute>
            }
          />

          <Route
            path="client-split"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <ClientSplit />
              </ProtectedRoute>
            }
          />

          <Route
            path="portfolio"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Portfolio />
              </ProtectedRoute>
            }
          />

          <Route
            path="projects"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <Project />
              </ProtectedRoute>
            }
          />

          <Route
            path="designer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <DesignerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="status-overview"
            element={
              <ProtectedRoute>
                <StatusOverview />
              </ProtectedRoute>
            }
          />

          <Route
            path="cinematographer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <CinematographerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="tasks"
            element={
              <ProtectedRoute requiredPermission="manage_tasks">
                <Task />
              </ProtectedRoute>
            }
          />

          <Route path="hr-tasks" element={<HrTasks />} />
          <Route path="hr-task" element={<HrTasks />} />
          <Route path="hr-daily-task" element={<HrDailyTask />} />
          <Route path="hr-daily-report" element={<HrDailyReport />} />

          <Route
            path="eod-reports"
            element={
              <ProtectedRoute requiredPermission="view_reports">
                <AdminEodReports />
              </ProtectedRoute>
            }
          />

          <Route path="profile" element={<Profile />} />

          <Route path="settings" element={<Settings />} />

          <Route
            path="template-library"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Templatelib />
              </ProtectedRoute>
            }
          />

          <Route
            path="users"
            element={
              <ProtectedRoute requiredPermission="manage_users">
                <AdminUsers />
              </ProtectedRoute>
            }
          />



          <Route path="workload" element={<Workload />} />

          <Route path="notifications" element={<Notifications />} />

          <Route path="chat" element={<ChatPage />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="resources" element={<ResourceModule />} />
          <Route path="rooms/:roomId" element={<RoomDetail />} />
          <Route path="client-calls" element={<ClientCalls />} />
          <Route path="quality/error-log" element={<ErrorLog />} />
          <Route path="quality/escalations" element={<ClientEscalations />} />
          <Route path="quality/qc-review" element={<QcReview />} />
          <Route path="quality/reports" element={<QualityReports />} />
          <Route path="seo" element={<SeoModule page="overview" />} />
          <Route path="seo/overview" element={<SeoModule page="overview" />} />
          <Route path="seo/projects" element={<SeoModule page="projects" />} />
          <Route path="seo/templates" element={<SeoModule page="templates" />} />
          <Route path="seo/projects/:projectId" element={<SeoModule page="workspace" />} />
          <Route path="seo/projects/:projectId/:tab" element={<SeoModule page="workspace" />} />
          <Route path="seo/tasks" element={<SeoModule page="tasks" />} />
          <Route path="seo/issues" element={<SeoModule page="issues" />} />
          <Route path="seo/keywords" element={<SeoModule page="keywords" />} />
          <Route path="seo/goals" element={<SeoModule page="goals" />} />
          <Route path="seo/integrations" element={<SeoModule page="integrations" />} />
          <Route path="seo/reports" element={<SeoModule page="reports" />} />
          <Route path="seo/kpi" element={<SeoModule page="kpi" />} />
          <Route path="mom-points" element={<MomPoints />} />
        </Route>

        {/* TEAM ROUTES */}
        <Route
          path="/team"
          element={
            <ProtectedRoute allowedRoles={["team"]}>
              <DashboardLayout role="team" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboardmain />} />

          <Route path="crm/leads" element={<Leads />} />
          <Route path="crm/sales-pipeline" element={<SalesPipeline />} />
          <Route path="crm/deals" element={<Deals />} />
          <Route path="crm/contacts" element={<Contacts />} />
          <Route path="crm/follow-ups" element={<FollowUps />} />

          <Route path="announcements" element={<Announcements />} />
          <Route path="stickynotes" element={<Stickynotes />} />

          <Route
            path="all-calendar"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="Shootcalendor"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="shootcalendor"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="shoot-calendar"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />

          <Route path="event-calendar" element={<EventCalendar />} />

          <Route
            path="social-accounts"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <SocialAccounts />
              </ProtectedRoute>
            }
          />
          <Route path="influencers" element={<Navigate to="../influencers&modalData" replace />} />
          <Route
            path="influencers&modalData"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Influencers />
              </ProtectedRoute>
            }
          />

          <Route path="sm-tasks" element={<SmTasks />} />
          <Route path="sm-task" element={<SmTasks />} />
          <Route path="content-calendar" element={<ContentCalendar />} />
          <Route path="content-calendor" element={<ContentCalendar />} />

          <Route
            path="clients"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Clients />
              </ProtectedRoute>
            }
          />

          <Route
            path="portfolio"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Portfolio />
              </ProtectedRoute>
            }
          />

          <Route
            path="projects"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <Project />
              </ProtectedRoute>
            }
          />

          <Route
            path="designer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <DesignerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="status-overview"
            element={
              <ProtectedRoute>
                <StatusOverview />
              </ProtectedRoute>
            }
          />

          <Route
            path="cinematographer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <CinematographerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="tasks"
            element={
              <ProtectedRoute requiredPermission="manage_tasks">
                <Task />
              </ProtectedRoute>
            }
          />

          <Route path="hr-tasks" element={<HrTasks />} />
          <Route path="hr-task" element={<HrTasks />} />

          <Route
            path="eod-reports"
            element={
              <ProtectedRoute requiredPermission="view_reports">
                <EodReports />
              </ProtectedRoute>
            }
          />

          <Route
            path="users"
            element={
              <ProtectedRoute requiredPermission="manage_users">
                <AdminUsers />
              </ProtectedRoute>
            }
          />

          <Route path="profile" element={<Profile />} />

          <Route path="settings" element={<Settings />} />

          <Route path="notifications" element={<Notifications />} />

          <Route path="chat" element={<ChatPage />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="resources" element={<ResourceModule />} />
          <Route path="rooms/:roomId" element={<RoomDetail />} />
          <Route path="client-calls" element={<ClientCalls />} />
          <Route path="quality/error-log" element={<ErrorLog />} />
          <Route path="quality/escalations" element={<ClientEscalations />} />
          <Route path="quality/qc-review" element={<QcReview />} />
          <Route path="quality/reports" element={<QualityReports />} />
          <Route path="seo" element={<SeoModule page="overview" />} />
          <Route path="seo/overview" element={<SeoModule page="overview" />} />
          <Route path="seo/projects" element={<SeoModule page="projects" />} />
          <Route path="seo/templates" element={<SeoModule page="templates" />} />
          <Route path="seo/projects/:projectId" element={<SeoModule page="workspace" />} />
          <Route path="seo/projects/:projectId/:tab" element={<SeoModule page="workspace" />} />
          <Route path="seo/tasks" element={<SeoModule page="tasks" />} />
          <Route path="seo/issues" element={<SeoModule page="issues" />} />
          <Route path="seo/keywords" element={<SeoModule page="keywords" />} />
          <Route path="seo/goals" element={<SeoModule page="goals" />} />
          <Route path="seo/integrations" element={<SeoModule page="integrations" />} />
          <Route path="seo/reports" element={<SeoModule page="reports" />} />
          <Route path="seo/kpi" element={<SeoModule page="kpi" />} />
          <Route path="mom-points" element={<MomPoints />} />

          <Route path="workload" element={<Workload />} />
        </Route>

        {/* HUMAN RESOURCE ROUTES */}
        <Route
          path="/humanresource"
          element={
            <ProtectedRoute allowedRoles={["humanresource"]}>
              <DashboardLayout role="humanresource" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboardmain />} />

          <Route path="announcements" element={<Announcements />} />
          <Route path="stickynotes" element={<Stickynotes />} />

          <Route
            path="all-calendar"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="Shootcalendor"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="shootcalendor"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />
          <Route
            path="shoot-calendar"
            element={
              <ProtectedRoute requiredPermission="manage_shoots">
                <AllCalendar />
              </ProtectedRoute>
            }
          />

          <Route path="event-calendar" element={<EventCalendar />} />

          <Route
            path="social-accounts"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <SocialAccounts />
              </ProtectedRoute>
            }
          />

          <Route path="sm-tasks" element={<SmTasks />} />
          <Route path="sm-task" element={<SmTasks />} />
          <Route path="content-calendar" element={<ContentCalendar />} />
          <Route path="content-calendor" element={<ContentCalendar />} />

          <Route
            path="clients"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Clients />
              </ProtectedRoute>
            }
          />

          <Route
            path="portfolio"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Portfolio />
              </ProtectedRoute>
            }
          />

          <Route
            path="projects"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <Project />
              </ProtectedRoute>
            }
          />

          <Route
            path="designer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <DesignerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="status-overview"
            element={
              <ProtectedRoute>
                <StatusOverview />
              </ProtectedRoute>
            }
          />

          <Route
            path="cinematographer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <CinematographerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="tasks"
            element={
              <ProtectedRoute requiredPermission="manage_tasks">
                <Task />
              </ProtectedRoute>
            }
          />

          <Route path="hr-tasks" element={<HrTasks />} />
          <Route path="hr-task" element={<HrTasks />} />
          <Route path="hr-daily-task" element={<HrDailyTask />} />
          <Route path="hr-daily-report" element={<HrDailyReport />} />

          <Route
            path="eod-reports"
            element={
              <ProtectedRoute requiredPermission="view_reports">
                <EodReports />
              </ProtectedRoute>
            }
          />

          <Route
            path="users"
            element={
              <ProtectedRoute requiredPermission="manage_users">
                <AdminUsers />
              </ProtectedRoute>
            }
          />

          <Route path="profile" element={<Profile />} />

          <Route path="settings" element={<Settings />} />

          <Route path="notifications" element={<Notifications />} />

          <Route path="chat" element={<ChatPage />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="resources" element={<ResourceModule />} />
          <Route path="rooms/:roomId" element={<RoomDetail />} />
          <Route path="client-calls" element={<ClientCalls />} />
          <Route path="mom-points" element={<MomPoints />} />

          <Route path="workload" element={<Workload />} />
        </Route>

        {/* SOCIAL MEDIA MANAGER ROUTES */}
        <Route
          path="/socialmediamanager"
          element={
            <ProtectedRoute allowedRoles={["socialmediamanager"]}>
              <DashboardLayout role="socialmediamanager" />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboardmain />} />

          <Route path="announcements" element={<Announcements />} />
          <Route path="stickynotes" element={<Stickynotes />} />

          <Route path="all-calendar" element={<AllCalendar />} />
          <Route path="Shootcalendor" element={<AllCalendar />} />
          <Route path="shootcalendor" element={<AllCalendar />} />
          <Route path="shoot-calendar" element={<AllCalendar />} />

          <Route path="event-calendar" element={<EventCalendar />} />

          <Route
            path="social-accounts"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <SocialAccounts />
              </ProtectedRoute>
            }
          />
          <Route path="influencers" element={<Navigate to="../influencers&modalData" replace />} />
          <Route
            path="influencers&modalData"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Influencers />
              </ProtectedRoute>
            }
          />

          <Route path="sm-tasks" element={<SmTasks />} />
          <Route path="sm-task" element={<SmTasks />} />
          <Route path="content-calendar" element={<ContentCalendar />} />
          <Route path="content-calendor" element={<ContentCalendar />} />

          <Route
            path="clients"
            element={
              <ProtectedRoute requiredPermission="manage_clients">
                <Clients />
              </ProtectedRoute>
            }
          />

          <Route
            path="portfolio"
            element={
              <ProtectedRoute requiredPermission="manage_settings">
                <Portfolio />
              </ProtectedRoute>
            }
          />

          <Route
            path="projects"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <Project />
              </ProtectedRoute>
            }
          />

          <Route
            path="designer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <DesignerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="status-overview"
            element={
              <ProtectedRoute>
                <StatusOverview />
              </ProtectedRoute>
            }
          />

          <Route
            path="cinematographer-tasks"
            element={
              <ProtectedRoute requiredPermission="manage_projects">
                <CinematographerTasks />
              </ProtectedRoute>
            }
          />

          <Route
            path="tasks"
            element={
              <ProtectedRoute requiredPermission="manage_tasks">
                <Task />
              </ProtectedRoute>
            }
          />

          <Route
            path="eod-reports"
            element={
              <ProtectedRoute requiredPermission="view_reports">
                <AdminEodReports />
              </ProtectedRoute>
            }
          />

          <Route path="profile" element={<Profile />} />

          <Route path="settings" element={<Settings />} />

          <Route
            path="users"
            element={
              <ProtectedRoute requiredPermission="manage_users">
                <AdminUsers />
              </ProtectedRoute>
            }
          />

          <Route path="workload" element={<Workload />} />

          <Route path="notifications" element={<Notifications />} />

          <Route path="chat" element={<ChatPage />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="resources" element={<ResourceModule />} />
          <Route path="rooms/:roomId" element={<RoomDetail />} />
          <Route path="client-calls" element={<ClientCalls />} />
          <Route path="quality/error-log" element={<ErrorLog />} />
          <Route path="quality/escalations" element={<ClientEscalations />} />
          <Route path="quality/qc-review" element={<QcReview />} />
          <Route path="quality/reports" element={<QualityReports />} />
          <Route path="mom-points" element={<MomPoints />} />
        </Route>

        {/* INVOICE WORKSPACE (separate "invoiceuser" account) */}
        <Route
          path="/invoiceuser"
          element={
            <ProtectedRoute allowedRoles={["invoiceuser"]}>
              <InvoiceShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<InvoiceDashboard />} />
          <Route path="customers" element={<InvoiceCustomers />} />
          <Route path="items" element={<InvoiceItems />} />
          <Route path="invoices" element={<InvoiceList />} />
          <Route path="invoices/new" element={<InvoiceEditor kind="invoice" />} />
          <Route path="invoices/:id" element={<InvoiceView />} />
          <Route path="invoices/:id/edit" element={<InvoiceEditor kind="invoice" />} />
          <Route path="quotes" element={<InvoiceQuotes />} />
          <Route path="quotes/new" element={<InvoiceEditor kind="quote" />} />
          <Route path="quotes/:id" element={<InvoiceQuoteView />} />
          <Route path="quotes/:id/edit" element={<InvoiceEditor kind="quote" />} />
          <Route path="credit-notes" element={<InvoiceCreditNotes />} />
          <Route path="credit-notes/new" element={<InvoiceEditor kind="credit" />} />
          <Route path="credit-notes/:id" element={<InvoiceCreditNoteView />} />
          <Route path="credit-notes/:id/edit" element={<InvoiceEditor kind="credit" />} />
          <Route path="recurring" element={<InvoiceRecurring />} />
          <Route path="recurring/new" element={<InvoiceEditor kind="recurring" />} />
          <Route path="recurring/:id/edit" element={<InvoiceEditor kind="recurring" />} />
          <Route path="payments" element={<InvoicePayments />} />
          <Route path="projects" element={<InvoiceProjects />} />
          <Route path="projects/:id" element={<InvoiceProjectView />} />
          <Route path="timesheet" element={<InvoiceTimesheet />} />
          <Route path="retainers" element={<InvoiceRetainers />} />
          <Route path="challans" element={<InvoiceChallans />} />
          <Route path="help" element={<InvoiceHelp />} />
          <Route path="expenses" element={<InvoiceExpenses />} />
          <Route path="reports" element={<InvoiceReports />} />
          <Route path="gst" element={<InvoiceGst />} />
          <Route path="business-settings" element={<InvoiceSettings />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="notifications" element={<Notifications />} />
        </Route>

        {/* ALIAS REDIRECTS FOR SOCIAL MEDIA HEAD / MANAGER */}
        <Route path="/social-media-manager/*" element={<Navigate to="/socialmediamanager" replace />} />
        <Route path="/social-media-manager" element={<Navigate to="/socialmediamanager" replace />} />
        <Route path="/socialmediahead/*" element={<Navigate to="/socialmediamanager" replace />} />
        <Route path="/socialmediahead" element={<Navigate to="/socialmediamanager" replace />} />
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
