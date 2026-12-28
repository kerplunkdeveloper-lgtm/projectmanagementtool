// One-off effects drawn over the page with the Web Animations API. No library, and each
// piece removes itself when it has played.
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLOURS = ["#22c55e", "#facc15", "#fb7185", "#38bdf8", "#a78bfa", "#fb923c"];
const between = (min, max) => min + Math.random() * (max - min);

const piece = (styles, text = "") => {
  const node = document.createElement("span");
  node.className = "ht-fx";
  node.setAttribute("aria-hidden", "true");
  node.textContent = text;
  Object.assign(node.style, { position: "fixed", zIndex: "1200", pointerEvents: "none", ...styles });
  document.body.appendChild(node);
  return node;
};

const play = (node, frames, options) => {
  const done = () => node.remove();
  const animation = node.animate(frames, { fill: "both", ...options });
  animation.onfinish = done;
  animation.oncancel = done;
};

// Sparks and a copy of the habit's emoji from the spot that was ticked, plus the points earned
export const tickBurst = (element, { emoji, points } = {}) => {
  if (!element || still()) return;
  const box = element.getBoundingClientRect();
  const x = box.left + Math.min(box.width / 2, 26);
  const y = box.top + box.height / 2;
  // The habit tracker's accent, which follows the Theme Builder
  const accent = getComputedStyle(element).getPropertyValue("--ht-done").trim() || "#22c55e";

  const ring = piece({ left: `${x - 14}px`, top: `${y - 14}px`, width: "28px", height: "28px", border: `2px solid ${accent}`, borderRadius: "999px" });
  play(ring, [{ transform: "scale(0.4)", opacity: 0.9 }, { transform: "scale(2.2)", opacity: 0 }], { duration: 450, easing: "ease-out" });

  for (let i = 0; i < 12; i += 1) {
    const angle = (Math.PI * 2 * i) / 12 + between(-0.2, 0.2);
    const far = between(24, 46);
    const dot = piece({ left: `${x - 3}px`, top: `${y - 3}px`, width: "6px", height: "6px", borderRadius: i % 2 ? "999px" : "1px", background: COLOURS[i % COLOURS.length] });
    play(
      dot,
      [
        { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far + 10}px) scale(0.3) rotate(180deg)`, opacity: 0 },
      ],
      { duration: between(450, 700), easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
    );
  }

  if (emoji) {
    const flying = piece({ left: `${x - 12}px`, top: `${y - 16}px`, fontSize: "22px", lineHeight: "28px" }, emoji);
    play(
      flying,
      [
        { transform: "translateY(0) scale(0.6) rotate(0deg)", opacity: 0 },
        { transform: "translateY(-26px) scale(1.5) rotate(-14deg)", opacity: 1, offset: 0.35 },
        { transform: "translateY(-58px) scale(1) rotate(12deg)", opacity: 0 },
      ],
      { duration: 900, easing: "ease-out" },
    );
  }

  if (points) {
    const label = piece({ left: `${x + 8}px`, top: `${y - 10}px`, font: "800 14px system-ui", color: accent, textShadow: "0 1px 2px rgb(0 0 0 / 0.35)" }, `+${points} XP`);
    play(label, [{ transform: "translateY(0)", opacity: 0 }, { transform: "translateY(-14px)", opacity: 1, offset: 0.25 }, { transform: "translateY(-38px)", opacity: 0 }], { duration: 1100, easing: "ease-out" });
  }
};

// Confetti falling across the whole window, for a finished day or a new badge
export const confettiRain = (amount = 110) => {
  if (still()) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  for (let i = 0; i < amount; i += 1) {
    const size = between(6, 11);
    const bit = piece({ left: `${between(0, width)}px`, top: "-14px", width: `${size}px`, height: `${size * 0.55}px`, background: COLOURS[i % COLOURS.length], borderRadius: "2px" });
    play(
      bit,
      [
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${between(-90, 90)}px, ${height + 30}px) rotate(${between(360, 1080)}deg)`, opacity: 0.85 },
      ],
      { duration: between(1500, 2800), delay: between(0, 500), easing: "cubic-bezier(0.3, 0.1, 0.6, 1)" },
    );
  }
};
