// The browser tab title of the current page. Notification code that flashes the tab (chat, announcements) must put back
// THIS title, not a copy it took earlier, or the tab keeps showing the page the user has already left.
let base = typeof document !== "undefined" ? document.title : "";

export const getBaseTitle = () => base || "Project Management Tool";

export const setBaseTitle = (title) => {
  base = title;
  // While the tab is flashing, the flasher shows the new base title on its next tick
  if (typeof window !== "undefined" && !window.titleFlashInterval) document.title = title;
};
