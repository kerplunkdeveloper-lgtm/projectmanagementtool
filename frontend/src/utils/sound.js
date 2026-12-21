// Utility for playing high-quality notification sounds
import notificationSoundFile from "../assets/notification.mp3";
import drinkWaterSoundFile from "../assets/drinkwater.mp3";

let sharedAudioCtx = null;
let lastPlayTimestamp = 0;
let userHasInteracted = false;

const getAudioContext = () => {
  if (typeof window === "undefined") return null;
  // Comply with browser autoplay policy: only initialize/resume after user gesture
  if (!userHasInteracted) return null;

  if (!sharedAudioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      sharedAudioCtx = new AudioContextClass();
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

let isWaterAudioPending = false;

// Global interaction unlocker
const unlockAudio = () => {
  if (typeof navigator !== "undefined" && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
    return;
  }
  userHasInteracted = true;
  try {
    if (!sharedAudioCtx && typeof window !== "undefined") {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        sharedAudioCtx = new AudioContextClass();
      }
    }
    if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().then(() => {
        cleanupListeners();
      }).catch(() => {});
    } else if (sharedAudioCtx && sharedAudioCtx.state === "running") {
      cleanupListeners();
    }
  } catch (_) {}

  // If water audio was blocked by autoplay policy, start it immediately on first interaction
  if (isWaterAudioPending && waterAudio) {
    waterAudio.play().then(() => {
      isWaterAudioPending = false;
    }).catch(() => {});
  }
};

const cleanupListeners = () => {
  if (typeof window !== "undefined") {
    window.removeEventListener("click", unlockAudio);
    window.removeEventListener("keydown", unlockAudio);
    window.removeEventListener("touchend", unlockAudio);
  }
};

if (typeof window !== "undefined") {
  window.addEventListener("click", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio, { passive: true });
  window.addEventListener("touchend", unlockAudio, { passive: true });
}

const isSoundEnabled = () => {
  if (typeof window === "undefined") return false;
  const soundSetting = localStorage.getItem("soundEnabled");
  return soundSetting !== "false";
};

// Throttle sound calls within 150ms to prevent double-play stutter
const canPlaySoundNow = () => {
  const now = Date.now();
  if (now - lastPlayTimestamp < 150) {
    return false;
  }
  lastPlayTimestamp = now;
  return true;
};

const CUSTOM_SOUNDS_KEY = "custom_notification_sounds";

const readCachedCustomSounds = () => {
  if (typeof window === "undefined") {
    return { systemSoundUrl: "", messageSoundUrl: "", waterSoundUrl: "" };
  }
  try {
    const raw = localStorage.getItem(CUSTOM_SOUNDS_KEY);
    if (!raw) return { systemSoundUrl: "", messageSoundUrl: "", waterSoundUrl: "" };
    const parsed = JSON.parse(raw);
    return {
      systemSoundUrl: parsed?.systemSoundUrl || "",
      messageSoundUrl: parsed?.messageSoundUrl || "",
      waterSoundUrl: parsed?.waterSoundUrl || "",
    };
  } catch {
    return { systemSoundUrl: "", messageSoundUrl: "", waterSoundUrl: "" };
  }
};

let customSoundConfig = readCachedCustomSounds();

export const getCustomSounds = () => ({ ...customSoundConfig });

let notificationAudio = null;
let notificationAudioSrc = "";
let systemAudio = null;
let systemAudioSrc = "";
let waterAudio = null;
let waterAudioSrc = "";
let previewAudio = null;

export const setCustomSounds = (config = {}) => {
  const next = {
    systemSoundUrl: config?.systemSoundUrl || "",
    messageSoundUrl: config?.messageSoundUrl || "",
    waterSoundUrl: config?.waterSoundUrl || "",
  };
  customSoundConfig = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(next));
    } catch {}
  }
  if (notificationAudio && notificationAudioSrc !== (next.messageSoundUrl || notificationSoundFile)) {
    notificationAudio = null;
    notificationAudioSrc = "";
  }
  if (systemAudio && systemAudioSrc !== next.systemSoundUrl) {
    systemAudio = null;
    systemAudioSrc = "";
  }
  if (waterAudio && waterAudioSrc !== (next.waterSoundUrl || drinkWaterSoundFile)) {
    try {
      waterAudio.pause();
    } catch {}
    waterAudio = null;
    waterAudioSrc = "";
  }
};

const playNotificationAudioFile = () => {
  if (typeof window === "undefined") return false;
  try {
    const src = customSoundConfig.messageSoundUrl || notificationSoundFile;
    if (!notificationAudio || notificationAudioSrc !== src) {
      notificationAudio = new Audio(src);
      notificationAudio.preload = "auto";
      notificationAudioSrc = src;
    }
    notificationAudio.currentTime = 0;
    const playPromise = notificationAudio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Fallback to web audio synthesis if browser blocks audio element
        playDirectMessageSoundSynth();
      });
    }
    return true;
  } catch (err) {
    return false;
  }
};

let lastSentTimestamp = 0;

/**
 * Soft "pop" played when YOU send a message (distinct from the incoming chime).
 */
export const playMessageSentSound = () => {
  if (!isSoundEnabled()) return;
  const now = Date.now();
  if (now - lastSentTimestamp < 120) return;
  lastSentTimestamp = now;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.07);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  } catch {
    /* audio not available */
  }
};

/**
 * Play notification.mp3 for Direct Messages
 */
export const playDirectMessageSound = () => {
  if (!isSoundEnabled() || !canPlaySoundNow()) return;

  const played = playNotificationAudioFile();
  if (!played) {
    playDirectMessageSoundSynth();
  }
};

// Web audio fallback synthesizer for direct messages
const playDirectMessageSoundSynth = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const playTone = (freq, startTime, duration, startVol, endVol, type = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(startVol, startTime);
      gain.gain.exponentialRampToValueAtTime(endVol, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    playTone(880, now, 0.35, 0.25, 0.001, "sine");
    playTone(1318.51, now + 0.08, 0.5, 0.3, 0.001, "sine");
  } catch (err) {
    console.error("Direct Message audio fallback error:", err);
  }
};

/**
 * Play notification.mp3 for Group Messages
 */
export const playGroupMessageSound = () => {
  if (!isSoundEnabled() || !canPlaySoundNow()) return;

  const played = playNotificationAudioFile();
  if (!played) {
    playGroupMessageSoundSynth();
  }
};

// Web audio fallback synthesizer for group messages
const playGroupMessageSoundSynth = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const playTone = (freq, startTime, duration, startVol, endVol, type = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(startVol, startTime);
      gain.gain.exponentialRampToValueAtTime(endVol, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    playTone(523.25, now, 0.25, 0.2, 0.001, "sine");
    playTone(783.99, now + 0.06, 0.3, 0.25, 0.001, "sine");
    playTone(1046.50, now + 0.12, 0.45, 0.28, 0.001, "sine");
  } catch (err) {
    console.error("Group Message audio fallback error:", err);
  }
};

const playSystemNotificationSynth = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const playTone = (freq, startTime, duration, vol) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    // Crisp 3-note ascending task alert chime: C6 (1046.5Hz) -> E6 (1318.51Hz) -> G6 (1567.98Hz)
    playTone(1046.5, now, 0.35, 0.25);
    playTone(1318.51, now + 0.07, 0.4, 0.22);
    playTone(1567.98, now + 0.14, 0.55, 0.2);
  } catch (err) {
    console.error("Task Notification audio playback error:", err);
  }
};

/**
 * Task & System Notification sound (uses custom sound if configured, otherwise 3-note chime)
 */
export const playNotificationSound = (type = "default") => {
  if (!isSoundEnabled() || !canPlaySoundNow()) return;

  if (customSoundConfig.systemSoundUrl && typeof window !== "undefined") {
    try {
      const src = customSoundConfig.systemSoundUrl;
      if (!systemAudio || systemAudioSrc !== src) {
        systemAudio = new Audio(src);
        systemAudio.preload = "auto";
        systemAudioSrc = src;
      }
      systemAudio.currentTime = 0;
      const p = systemAudio.play();
      if (p !== undefined) {
        p.catch(() => playSystemNotificationSynth());
      }
      return;
    } catch {
      playSystemNotificationSynth();
      return;
    }
  }

  playSystemNotificationSynth();
};

/**
 * Dedicated MOM point alert: a bell-like "ding-ding-dong" that is clearly different
 * from the task / chat chimes. Overdue MOMs get an urgent double-pulse instead.
 */
const playMomSoundSynth = (overdue = false) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    // Bell timbre = fundamental + inharmonic partials with a fast attack and long decay
    const bell = (freq, start, dur, vol) => {
      [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(([mult, amp]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * mult, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol * amp, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.05);
      });
    };

    const t = ctx.currentTime;
    if (overdue) {
      // urgent: two sharp high pulses, repeated
      [0, 0.18, 0.5, 0.68].forEach((o) => bell(1760, t + o, 0.22, 0.28));
    } else {
      bell(784, t, 0.9, 0.3); // G5
      bell(988, t + 0.16, 0.9, 0.3); // B5
      bell(659, t + 0.34, 1.2, 0.34); // E5 (resolving "dong")
    }
  } catch (err) {
    console.error("MOM notification audio error:", err);
  }
};

export const playMomSound = (type = "") => {
  if (!isSoundEnabled() || !canPlaySoundNow()) return;
  playMomSoundSynth(type === "mom_overdue");
};

/**
 * Play drinkwater.mp3 (or custom water reminder sound) for Water Break Reminder Popup
 */
export const playWaterReminderSound = () => {
  if (typeof window === "undefined") return null;
  if (!isSoundEnabled()) return null;

  try {
    const src = customSoundConfig.waterSoundUrl || drinkWaterSoundFile;
    if (!waterAudio || waterAudioSrc !== src) {
      waterAudio = new Audio(src);
      waterAudio.preload = "auto";
      waterAudio.loop = true;
      waterAudioSrc = src;
    }
    waterAudio.currentTime = 0;
    waterAudio.volume = 0.85;
    const playPromise = waterAudio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          isWaterAudioPending = false;
        })
        .catch((err) => {
          // If browser policy blocked unmuted autoplay without prior interaction, queue it
          isWaterAudioPending = true;
          console.warn("Water audio autoplay waiting for user gesture:", err);
        });
    }
    return waterAudio;
  } catch (err) {
    console.error("Water reminder audio error:", err);
    return null;
  }
};

export const stopPreviewSound = () => {
  try {
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.currentTime = 0;
      previewAudio = null;
    }
  } catch {}
};

export const previewSound = (url, fallbackType = "system", onEnded) => {
  stopPreviewSound();
  if (typeof window === "undefined") return;

  const src =
    url ||
    (fallbackType === "message"
      ? notificationSoundFile
      : fallbackType === "water"
        ? drinkWaterSoundFile
        : "");

  if (!src) {
    playSystemNotificationSynth();
    if (onEnded) setTimeout(onEnded, 650);
    return;
  }

  try {
    previewAudio = new Audio(src);
    previewAudio.volume = 0.85;
    previewAudio.onended = () => {
      previewAudio = null;
      if (onEnded) onEnded();
    };
    previewAudio.play().catch(() => {
      previewAudio = null;
      if (fallbackType === "system") playSystemNotificationSynth();
      if (onEnded) onEnded();
    });
  } catch {
    if (onEnded) onEnded();
  }
};

/**
 * Stop drinkwater.mp3
 */
export const stopWaterReminderSound = () => {
  isWaterAudioPending = false;
  try {
    if (waterAudio) {
      waterAudio.pause();
      waterAudio.currentTime = 0;
    }
  } catch (err) {}
};

/**
 * Toggle mute / unmute for water audio
 */
export const toggleWaterReminderMute = (isMuted) => {
  try {
    if (waterAudio) {
      waterAudio.muted = isMuted;
    }
  } catch (err) {}
};

