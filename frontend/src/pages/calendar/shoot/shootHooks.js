import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export const useMediaQuery = (query) => {
  const subscribe = useCallback(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
};

export const useDebouncedValue = (value, delay = 300) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
};

// Stack of open overlays: Escape closes only the top one, and the page stays
// locked while any overlay is open.
const overlayStack = [];
let savedOverflow = "";

export const useOverlay = (open, onClose) => {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;
    const token = {};
    if (overlayStack.length === 0) savedOverflow = document.body.style.overflow;
    overlayStack.push(token);
    document.body.style.overflow = "hidden";

    const onKey = (event) => {
      if (event.key !== "Escape" || overlayStack[overlayStack.length - 1] !== token) return;
      event.stopPropagation();
      closeRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const index = overlayStack.indexOf(token);
      if (index >= 0) overlayStack.splice(index, 1);
      if (overlayStack.length === 0) document.body.style.overflow = savedOverflow;
    };
  }, [open]);
};

// Closes a popover when clicking outside of the given elements.
export const useOutsideClick = (open, refs, onClose, childRefs = null) => {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      const inside = refs.some((ref) => ref.current && ref.current.contains(event.target));
      const insideChild = childRefs ? [...childRefs.current].some((ref) => ref.current && ref.current.contains(event.target)) : false;
      if (!inside && !insideChild) closeRef.current?.();
    };
    // Capture phase so Escape closes only the topmost popover, not parent popovers or the drawer under it.
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      if (childRefs && childRefs.current.size > 0) return;
      event.stopPropagation();
      closeRef.current?.();
    };
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
    // refs and childRefs are stable ref objects supplied by the caller
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
};

// Ticks every `interval` ms so "now" based UI (now-line, relative times) stays fresh.
export const useNow = (interval = 60000) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!interval || interval <= 0) return undefined;
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
};
