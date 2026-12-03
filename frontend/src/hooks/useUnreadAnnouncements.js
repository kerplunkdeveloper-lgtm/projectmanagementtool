import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { getAnnouncementsAPI } from "../features/announcements/announcementApi";
import { useSocketContext } from "../context/SocketContext";

export const ANNOUNCEMENTS_CHANGED_EVENT = "pmt:announcements-changed";

// Number of delivered, not-yet-acknowledged announcements addressed to the current user
// (same 72h window as the popup). Used for the "New" badge in the sidebar.
const useUnreadAnnouncements = () => {
  const { socket } = useSocketContext() || {};
  const { user, originalAdminUser } = useSelector((s) => s.auth);
  const myId = user?._id || user?.id;
  const impersonating = Boolean(
    originalAdminUser ||
      (typeof window !== "undefined" && localStorage.getItem("originalAdminUser")),
  );
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!myId || impersonating) {
      setCount(0);
      return;
    }
    try {
      const list = await getAnnouncementsAPI({ sinceHours: 72, limit: 50, mine: true });
      setCount(list.length);
    } catch {
      /* keep previous value */
    }
  }, [myId, impersonating]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    window.addEventListener(ANNOUNCEMENTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(ANNOUNCEMENTS_CHANGED_EVENT, refresh);
  }, [refresh]);

  useEffect(() => {
    if (!socket) return undefined;
    const events = ["new_announcement", "announcement_deleted"];
    events.forEach((e) => socket.on(e, refresh));
    return () => events.forEach((e) => socket.off(e, refresh));
  }, [socket, refresh]);

  return count;
};

export default useUnreadAnnouncements;
