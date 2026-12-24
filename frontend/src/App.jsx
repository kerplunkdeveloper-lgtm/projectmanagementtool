import React from "react";
import { useSelector } from "react-redux";
import AppRoutes from "./routes/AppRoutes";
import ThemeSettingsPanel from "./components/common/ThemeSettingsPanel";
import Preloader from "./components/common/Preloader";
import OfficeHoursPausedPopup from "./components/common/OfficeHoursPausedPopup";
import ResumePausedTasksPopup from "./components/common/ResumePausedTasksPopup";
import LunchBreakPopup from "./components/common/LunchBreakPopup";
import WaterReminderManager from "./components/common/WaterReminderManager";

const App = () => {
  const role = useSelector((state) => state.auth?.user?.role);
  // The invoicing account is not part of the team's office routine, so it gets no lunch, office-hours or water reminders
  const teamReminders = role !== "invoiceuser";
  return (
    <>
      <Preloader />
      <AppRoutes />
      {role !== "invoiceuser" && <ThemeSettingsPanel />}
      {teamReminders && (
        <>
          <OfficeHoursPausedPopup />
          <ResumePausedTasksPopup />
          <LunchBreakPopup />
          <WaterReminderManager />
        </>
      )}
    </>
  );
};

export default App;
