import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import toast from "react-hot-toast";
import { updateUser } from "../../features/users/userSlice";
import { motion, AnimatePresence } from "framer-motion";
import { FiDroplet, FiArrowRight, FiSettings, FiX, FiMoon, FiSun, FiMonitor, FiLayout, FiSidebar } from "react-icons/fi";
import { useTheme } from "../../context/ThemeContext";

const SHOW_SIDEBAR_LAYOUT = false;

const ThemeSettingsPanel = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const canGoToSettings = user?.role === "admin" || user?.role === "operationmanager";
  const [isOpen, setIsOpen] = useState(false);
  const dispatch = useDispatch();
  const [savingWater, setSavingWater] = useState(false);
  const waterOn = user?.waterReminder?.enabled !== false;

  const toggleWaterReminder = async () => {
    if (savingWater) return;
    const next = !waterOn;
    const wr = user?.waterReminder || {};
    const payload = next
      ? {
          enabled: true,
          ...(wr.interval ? { interval: wr.interval } : {}),
          ...(wr.workingHours?.start && wr.workingHours?.end ? { workingHours: wr.workingHours } : {}),
        }
      : { enabled: false };
    setSavingWater(true);
    try {
      await dispatch(updateUser({ id: "me", userData: { waterReminder: payload } })).unwrap();
      window.dispatchEvent(new CustomEvent("water-reminder-reset-timer"));
      toast.success(next ? "Water reminder on" : "Water reminder off");
    } catch (err) {
      toast.error(typeof err === "string" ? err : "Failed to update water reminder");
    } finally {
      setSavingWater(false);
    }
  };
  const {
    theme,
    setTheme,
    accentColor,
    setAccentColor,
    fontFamily,
    setFontFamily,
    sidebarLayout,
    setSidebarLayout,
  } = useTheme();

  // Hide theme builder / light & dark mode option on login page or when not logged in
  const isPublicQrPage = /^\/(candidate-apply|interview-feedback|shoot-commitment|shoot-non-commitment)(\/|$)/.test(
    location.pathname,
  );
  if (location.pathname === "/" || location.pathname === "/login" || !user || isPublicQrPage) {
    return null;
  }

  const colors = [
    { id: "default", hex: "#3b82f6", name: "Ocean Blue" },
    { id: "emerald", hex: "#10b981", name: "Emerald Green" },
    { id: "neon-green", hex: "#00f721", name: "Cyber Neon Green" },
    { id: "volt", hex: "#ccf141", name: "Volt Lime" },
    { id: "violet", hex: "#7c3aed", name: "Royal Purple" },
    { id: "amber", hex: "#f59e0b", name: "Sunset Orange" },
    { id: "rose", hex: "#f43f5e", name: "Hot Pink" },
    { id: "cyan", hex: "#06b6d4", name: "Electric Cyan" },
    { id: "lime", hex: "#84cc16", name: "Neon Lime" },
    { id: "fuchsia", hex: "#d946ef", name: "Fuchsia Glow" },
    { id: "teal", hex: "#0d9488", name: "Deep Teal" },
    { id: "red", hex: "#dc2626", name: "Crimson Red" },
    { id: "indigo", hex: "#4f46e5", name: "Deep Indigo" },
    { id: "gold", hex: "#b45309", name: "Luxury Gold" },
  ];

  const fonts = [
    { id: "inter", name: "Inter", class: "fp-inter" },
    { id: "poppins", name: "Poppins", class: "fp-poppins" },
    { id: "roboto", name: "Roboto", class: "fp-roboto" },
    { id: "outfit", name: "Outfit", class: "fp-outfit" },
    { id: "jakarta", name: "Plus Jakarta", class: "fp-jakarta" },
    { id: "fira", name: "Fira Sans", class: "fp-fira" },
    { id: "geist", name: "Geist", class: "fp-geist" },
    { id: "satoshi", name: "Satoshi", class: "fp-satoshi" },
    { id: "manrope", name: "Manrope", class: "fp-manrope" },
    { id: "plex", name: "IBM Plex Sans", class: "fp-plex" },
  ];

  return (
    <>
      {/* Floating Action Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(true)}
        className="fixed right-0 top-35 -translate-y-1/2 z-40 bg-white dark:bg-[#0f172a] p-3 rounded-l-xl shadow-lg border-y border-l border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors group"
      >
        <FiSettings className="w-5 h-5 animate-[spin_4s_linear_infinite]" />
      </motion.button>

      {/* Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-white/5 dark:bg-black/20 backdrop-blur-sm z-50"
          />
        )}
      </AnimatePresence>

      {/* Offcanvas Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-[26rem] max-w-[94vw] bg-white/80 dark:bg-[#0b1120]/80 backdrop-blur-3xl border-l border-white/50 dark:border-white/10 z-50 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 p-4 border-b border-slate-100 dark:border-white/5">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                <FiSettings className="w-4 h-4 theme-text-accent" /> Theme Builder
              </h3>
              <div className="flex items-center gap-1.5">
                {canGoToSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      navigate(`/${user.role}/settings?tab=appearance`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Go to settings
                    <FiArrowRight className="w-3 h-3" />
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 transition-colors"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-8 sidebar-scrollbar">
              
              {/* Theme Mode */}
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Color Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "light", icon: FiSun, label: "Light" },
                    { id: "dark", icon: FiMoon, label: "Dark" },
                    { id: "system", icon: FiMonitor, label: "System" }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      onClick={() => setTheme(mode.id)}
                      className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border transition-all ${
                        theme === mode.id 
                          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400" 
                          : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20"
                      }`}
                    >
                      <mode.icon className="w-4 h-4" />
                      <span className="text-[9px] font-bold">{mode.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Accent Color */}
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Accent Color</label>
                <div className="flex flex-wrap gap-2.5 mt-4">
                  {colors.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setAccentColor(c.id)}
                      title={c.name}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                        accentColor === c.id ? "ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#0b1120] ring-current scale-110 shadow-lg" : "hover:scale-110 shadow-sm"
                      }`}
                      style={{ backgroundColor: c.hex, color: c.hex }}
                    >
                      {accentColor === c.id && (
                        <div
                          className={`w-2.5 h-2.5 rounded-full shadow-sm ${
                            c.hex === "#00f721" || c.hex === "#ccf141" ? "bg-slate-950" : "bg-white"
                          }`}
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>





 {/* Water Reminder quick toggle */}
              <button
                type="button"
                onClick={toggleWaterReminder}
                disabled={savingWater}
                role="switch"
                aria-checked={waterOn}
                className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer disabled:opacity-60"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  <FiDroplet className="w-4 h-4 text-sky-500" /> Water Reminder
                </span>
                <span className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${waterOn ? "bg-sky-500" : "bg-slate-300 dark:bg-white/20"}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${waterOn ? "left-4.5" : "left-0.5"}`} />
                </span>
              </button>

              {/* Sidebar Layout (hidden for now — set SHOW_SIDEBAR_LAYOUT to true to bring it back) */}
              {SHOW_SIDEBAR_LAYOUT && (
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Sidebar Layout</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "vertical", icon: FiSidebar, label: "Vertical" },
                    { id: "horizontal", icon: FiLayout, label: "Horizontal" }
                  ].map((layout) => (
                    <button
                      key={layout.id}
                      onClick={() => setSidebarLayout(layout.id)}
                      className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border transition-all cursor-pointer ${
                        sidebarLayout === layout.id
                          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                          : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20"
                      }`}
                    >
                      <layout.icon className="w-4 h-4" />
                      <span className="text-[9px] font-bold">{layout.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              )}




              {/* Typography */}
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Typography</label>
                <div className="grid grid-cols-2 gap-2">
                  {fonts.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFontFamily(f.id)}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                        fontFamily === f.id
                          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400" 
                          : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-650 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-100 dark:hover:bg-white/10"
                      } ${f.class}`}
                    >
                      <span className="text-sm font-medium">{f.name}</span>
                      <span className="text-[9px] font-black tracking-wider opacity-60">Abc</span>
                    </button>
                  ))}
                </div>
              </div>

             

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default ThemeSettingsPanel;
