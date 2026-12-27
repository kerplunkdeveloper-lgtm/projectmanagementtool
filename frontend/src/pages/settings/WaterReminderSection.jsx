import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { FiBell, FiCheck, FiDroplet, FiEye } from "react-icons/fi";
import { updateUser, logWaterBreak } from "../../features/users/userSlice";
import { triggerWaterReminderPreview } from "../../components/common/WaterReminderManager.jsx";
import WaterReminderToast from "../../components/common/WaterReminderToast.jsx";
import {
  WATER_ALLOWED_INTERVALS,
  WATER_MAX_LOGS_PER_DAY,
  WATER_DAILY_GOAL,
  normalizeWaterInterval,
} from "../../hooks/useWaterReminder.jsx";
import {
  requestNotificationPermission,
  getNotificationPermission,
  showWaterDesktopNotification,
} from "../../utils/browserNotification";
import { Button, Row, Section, Segmented, Toggle } from "./ui";

const ALERT_HINTS = {
  granted: "You are reminded even while you work in another tab.",
  denied: "Blocked in your browser settings. Sound and the tab title still work.",
  default: "Get the reminder even while you are in another tab.",
};

// Personal hydration reminder of the signed-in user
const WaterReminderSection = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((s) => s.auth);
  const saved = user?.waterReminder;

  const [enabled, setEnabled] = useState(saved?.enabled !== false);
  const [minutes, setMinutes] = useState(normalizeWaterInterval(saved?.interval));
  const [start, setStart] = useState(saved?.workingHours?.start || "09:00");
  const [end, setEnd] = useState(saved?.workingHours?.end || "18:00");
  const [saving, setSaving] = useState(false);
  const [logging, setLogging] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [permission, setPermission] = useState(() => getNotificationPermission());

  // Follow the server's copy when it changes (adjusting state while rendering, no effect needed)
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    if (saved) {
      if (saved.enabled !== undefined) setEnabled(saved.enabled !== false);
      setMinutes(normalizeWaterInterval(saved.interval));
      if (saved.workingHours?.start) setStart(saved.workingHours.start);
      if (saved.workingHours?.end) setEnd(saved.workingHours.end);
    }
  }

  const today = new Date().toLocaleDateString("en-CA");
  const glasses = (saved?.logs || []).filter((log) => log.date === today).length;

  const askPermission = async () => {
    const granted = await requestNotificationPermission();
    setPermission(getNotificationPermission());
    return granted;
  };

  const handleEnableAlerts = async () => {
    if (await askPermission()) {
      toast.success("Desktop alerts enabled! You'll be reminded even in other tabs 💧");
      showWaterDesktopNotification({
        title: "💧 Water Reminder Active!",
        body: "You'll receive desktop alerts like this one when it's time for a water break.",
      });
    } else {
      toast.error("Notification permission not granted");
    }
  };

  const handlePlayPopup = async () => {
    if (permission === "default") await askPermission();
    triggerWaterReminderPreview();
  };

  const store = async (waterReminder, message) => {
    await dispatch(updateUser({ id: "me", userData: { waterReminder } })).unwrap();
    const uid = user?._id || user?.id;
    // Remove old local interval override (used by the removed 1-min test option)
    if (uid) localStorage.removeItem(`water_reminder_interval_${uid}`);
    window.dispatchEvent(new CustomEvent("water-reminder-reset-timer"));
    toast.success(message);
  };

  const handleSave = async () => {
    if (enabled) {
      if (!WATER_ALLOWED_INTERVALS.includes(Number(minutes))) return toast.error("Please choose a valid reminder interval");
      if (!start || !end) return toast.error("Please set both reminder start and end time");
      if (start === end) return toast.error("Reminder start and end time cannot be the same");
    }
    setSaving(true);
    try {
      if (enabled && permission === "default") await askPermission();
      await store(
        enabled ? { enabled: true, interval: Number(minutes), workingHours: { start, end } } : { enabled: false },
        "Water reminder settings saved!",
      );
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Failed to save water reminder settings");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  // The switch saves at once, so turning reminders off takes effect right away
  const handleToggle = async () => {
    const next = !enabled;
    setEnabled(next);
    setSaving(true);
    try {
      await store({ enabled: next }, next ? "Water reminders turned on 💧" : "Water reminders turned off");
    } catch (err) {
      setEnabled(!next);
      toast.error(typeof err === "string" ? err : "Failed to update water reminder");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleLogGlass = async () => {
    if (logging) return;
    if (glasses >= WATER_MAX_LOGS_PER_DAY) {
      toast.error(`Daily limit reached (${WATER_MAX_LOGS_PER_DAY} glasses)`);
      return;
    }
    setLogging(true);
    try {
      await dispatch(logWaterBreak()).unwrap();
      toast.success("Glass of water logged! 💧");
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Failed to log glass of water");
      console.error(err);
    } finally {
      setLogging(false);
    }
  };

  return (
    <Section
      title="Water reminder"
      badge="Personal"
      description="Sorted reminds you to drink water while you work."
      icon={
        <img
          src="/assets/water-mascot.png"
          alt=""
          className="w-11 h-11 object-contain shrink-0"
          onError={(e) => {
            e.currentTarget.src = "/Robots/robot-1.png";
          }}
        />
      }
      footer={
        enabled && (
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            <FiCheck size={13} />
            {saving ? "Saving..." : "Save preferences"}
          </Button>
        )
      }
    >
      <Row label="Reminders" hint="A popup with sound during your active hours.">
        <Toggle label="Water reminders" checked={enabled} onChange={handleToggle} disabled={saving} />
      </Row>

      {enabled && (
        <>
          <Row label="Desktop alerts" hint={ALERT_HINTS[permission] || "This browser cannot show desktop alerts."}>
            {permission === "granted" && <span className="text-xs font-bold text-emerald-600!">Active ✓</span>}
            {(permission === "default" || permission === "denied") && (
              <Button onClick={handleEnableAlerts}>
                <FiBell size={13} />
                Enable alerts
              </Button>
            )}
          </Row>

          <Row label="Remind me every" hint="60 minutes is recommended.">
            <Segmented
              label="Reminder interval"
              value={minutes}
              onChange={setMinutes}
              options={[
                { value: 30, label: "30 min" },
                { value: 60, label: "60 min" },
                { value: 90, label: "90 min" },
              ]}
            />
          </Row>

          <Row label="Active hours" hint="Reminders pause outside these hours.">
            <input type="time" aria-label="Reminder start" value={start} onChange={(e) => setStart(e.target.value)} className="app-field h-9 w-32 text-xs font-semibold" />
            <span className="text-xs theme-text-secondary">to</span>
            <input type="time" aria-label="Reminder end" value={end} onChange={(e) => setEnd(e.target.value)} className="app-field h-9 w-32 text-xs font-semibold" />
          </Row>

          <Row label="Today" hint={`${glasses} of ${WATER_DAILY_GOAL} glasses${glasses >= WATER_DAILY_GOAL ? " - goal reached 🎉" : ""}`}>
            <span className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: WATER_DAILY_GOAL }, (_, i) => (
                <span key={i} className={`w-2.5 h-5 rounded-full ${i < glasses ? "bg-emerald-400" : "bg-slate-100"}`} />
              ))}
            </span>
            <Button onClick={handleLogGlass} disabled={logging}>
              <FiDroplet size={13} />
              {logging ? "Logging..." : "Log a glass"}
            </Button>
          </Row>

          <Row label="Preview" hint="See what the reminder looks like.">
            <Button onClick={() => setShowPreview((v) => !v)}>{showPreview ? "Hide" : "Show here"}</Button>
            <Button onClick={handlePlayPopup}>
              <FiEye size={13} />
              Play popup
            </Button>
          </Row>

          {showPreview && (
            <div className="flex justify-center px-5 py-4 bg-slate-50">
              <WaterReminderToast
                onLog={handleLogGlass}
                onSnooze={() => toast.success("Snoozed 30 mins (preview) ⏰")}
                onClose={() => setShowPreview(false)}
                todayCount={glasses}
                dailyGoal={WATER_DAILY_GOAL}
                isLogging={logging}
              />
            </div>
          )}
        </>
      )}
    </Section>
  );
};

export default WaterReminderSection;
