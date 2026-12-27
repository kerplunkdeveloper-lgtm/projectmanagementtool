import React from "react";
import { useLocation } from "react-router-dom";
import AppRoutes from "./routes/AppRoutes";
import ThemeSettingsPanel from "./components/common/ThemeSettingsPanel";
import Preloader from "./components/common/Preloader";
import OfficeHoursPausedPopup from "./components/common/OfficeHoursPausedPopup";
import ResumePausedTasksPopup from "./components/common/ResumePausedTasksPopup";
import LunchBreakPopup from "./components/common/LunchBreakPopup";
import WaterReminderManager from "./components/common/WaterReminderManager";

const App = () => {
  // The invoice workspace has its own fixed design, so the theme builder is not offered there
  const { pathname } = useLocation();
  const inInvoice = /^\/invoice(\/|$)/.test(pathname);
  // Registration and the super admin have no company, so no team popups or theme builder
  const platformPage = /^\/(register|superadmin)(\/|$)/.test(pathname);
  if (platformPage) {
    return (
      <>
        <Preloader />
        <AppRoutes />
      </>
    );
  }
  return (
    <>
      <Preloader />
      <AppRoutes />
      {!inInvoice && <ThemeSettingsPanel />}
      <OfficeHoursPausedPopup />
      <ResumePausedTasksPopup />
      <LunchBreakPopup />
      <WaterReminderManager />
    </>
  );
};

export default App;
