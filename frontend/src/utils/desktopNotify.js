/**
 * desktopNotify.js
 * OS-level desktop notifications for when the user is on another tab / app.
 * Only fires while this tab is hidden or unfocused; the in-app toast covers the visible case.
 */

const SNOOZE_KEY = "notifPromptSnoozedUntil";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const supported = () => typeof window !== "undefined" && "Notification" in window;

export const getDesktopPermission = () => (supported() ? Notification.permission : "unsupported");

export const isTabInBackground = () =>
  typeof document !== "undefined" && (document.hidden || !document.hasFocus());

export const requestDesktopPermission = async () => {
  if (!supported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
};

export const shouldShowPermissionPrompt = () => {
  if (getDesktopPermission() !== "default") return false;
  const until = Number(localStorage.getItem(SNOOZE_KEY) || 0);
  return Date.now() > until;
};

export const snoozePermissionPrompt = () => localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));

const open = new Map(); // tag -> Notification

/**
 * @param {object} o
 * @param {string} o.title
 * @param {string} o.body
 * @param {string} [o.icon]      sender avatar or logo
 * @param {string} [o.tag]       same tag replaces the previous toast (no spam per chat)
 * @param {boolean} [o.sticky]   stay on screen until clicked (mentions / important)
 * @param {Function} [o.onClick] runs after the window is focused
 * @returns {Notification|null}
 */
export const showDesktopNotification = ({ title, body, icon, tag, sticky = false, onClick } = {}) => {
  if (!supported() || Notification.permission !== "granted") return null;
  if (!isTabInBackground()) return null;

  try {
    if (tag && open.has(tag)) open.get(tag).close();

    const n = new Notification(title || "Kerplunk", {
      body: (body || "").slice(0, 180),
      icon: icon || "/logo.png",
      badge: "/favicon.png",
      tag,
      renotify: Boolean(tag), // re-alert (sound) even when replacing
      requireInteraction: sticky,
      silent: false,
    });
    if (tag) open.set(tag, n);

    n.onclick = () => {
      try {
        window.focus();
      } catch {
        /* ignore */
      }
      n.close();
      onClick?.();
    };
    n.onclose = () => {
      if (tag && open.get(tag) === n) open.delete(tag);
    };
    return n;
  } catch {
    return null;
  }
};

// Drop pending toasts once the user is back in the app
if (typeof window !== "undefined" && !window.__desktopNotifyListener) {
  window.__desktopNotifyListener = true;
  window.addEventListener("focus", () => {
    open.forEach((n) => n.close());
    open.clear();
  });
}
