import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getUsers } from "../../features/users/userSlice";
import DailyWorkScheduleTab from "../socialmedia/DailyWorkScheduleTab";
import { HR_DAILY_CONFIG, isHrLeadership } from "./dailyTask/hrDailyConfig";

// HR "Daily Task": the 8-hour HR checklist. HR members tick their own day (late ticks are flagged
// automatically) and submit the day with a reason for anything pending. Admin / Operation Manager
// can pick any HR member, watch progress and reopen a submitted day.
const HrDailyTask = () => {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth?.user);
  const users = useSelector((state) => state.users?.users) || [];
  const isLeadership = isHrLeadership(user);

  useEffect(() => {
    if (isLeadership && users.length === 0) dispatch(getUsers());
  }, [dispatch, isLeadership, users.length]);

  return (
    <div className="p-3 sm:p-4 lg:p-5 max-w-[1440px] mx-auto">
      <DailyWorkScheduleTab user={user} users={users} config={HR_DAILY_CONFIG} />
    </div>
  );
};

export default HrDailyTask;
