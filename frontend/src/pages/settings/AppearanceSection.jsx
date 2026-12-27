import { FiCheck, FiMonitor, FiMoon, FiSun } from "react-icons/fi";
import { useTheme } from "../../context/ThemeContext";
import { Row, Section, Segmented } from "./ui";

// id, name, gradient in light mode, gradient in dark mode
const COLORS = [
  ["default", "Ocean Blue", "#3b82f6, #6366f1", "#3b82f6, #60a5fa"],
  ["emerald", "Emerald Green", "#10b981, #34d399", "#34d399, #6ee7b7"],
  ["neon-green", "Cyber Neon Green", "#00b018, #00f721", "#00f721, #52ff6b"],
  ["volt", "Volt Lime", "#ccf141, #b4d92a", "#ccf141, #dcfb77"],
  ["violet", "Royal Purple", "#7c3aed, #a78bfa", "#a78bfa, #c4b5fd"],
  ["amber", "Sunset Orange", "#f59e0b, #fb923c", "#fbbf24, #fcd34d"],
  ["rose", "Hot Pink", "#f43f5e, #fb7185", "#fb7185, #fda4af"],
  ["cyan", "Electric Cyan", "#06b6d4, #22d3ee", "#22d3ee, #67e8f9"],
  ["lime", "Neon Lime", "#84cc16, #a3e635", "#84cc16, #a3e635"],
  ["fuchsia", "Fuchsia Glow", "#d946ef, #e879f9", "#e879f9, #f0abfc"],
  ["teal", "Deep Teal", "#0d9488, #2dd4bf", "#2dd4bf, #5eead4"],
  ["red", "Crimson Red", "#dc2626, #f87171", "#f87171, #fca5a5"],
  ["indigo", "Deep Indigo", "#4f46e5, #818cf8", "#818cf8, #a5b4fc"],
  ["gold", "Luxury Gold", "#b45309, #d97706", "#f59e0b, #fcd34d"],
];

const MODES = [
  { value: "light", label: "Light", icon: FiSun },
  { value: "dark", label: "Dark", icon: FiMoon },
  { value: "system", label: "System", icon: FiMonitor },
];

const AppearanceSection = () => {
  const { theme, setTheme, accentColor, setAccentColor } = useTheme();
  const current = COLORS.find(([id]) => id === accentColor)?.[1];

  return (
    <Section title="Appearance" description="Only your own account changes.">
      <Row label="Theme" hint="System follows your device.">
        <Segmented label="Theme" options={MODES} value={theme} onChange={setTheme} />
      </Row>
      <Row label="Accent colour" hint={current ? `Buttons and highlights. Now: ${current}.` : "Buttons and highlights."}>
        <div className="grid grid-cols-7 gap-2.5">
          {COLORS.map(([id, name, light, dark]) => {
            const active = accentColor === id;
            return (
              <button
                key={id}
                type="button"
                title={name}
                aria-label={name}
                aria-pressed={active}
                onClick={() => setAccentColor(id)}
                className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                style={{
                  background: `linear-gradient(135deg, ${theme === "dark" ? dark : light})`,
                  boxShadow: active ? "0 0 0 2px var(--color-white), 0 0 0 4px var(--accent-color)" : undefined,
                }}
              >
                {active && <FiCheck size={14} color="#ffffff" style={{ filter: "drop-shadow(0 0 1px rgba(0,0,0,.6))" }} />}
              </button>
            );
          })}
        </div>
      </Row>
    </Section>
  );
};

export default AppearanceSection;
