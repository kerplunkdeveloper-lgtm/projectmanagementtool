import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LuTriangleAlert } from "react-icons/lu";

// Warns before unsaved changes are lost. The app uses BrowserRouter, which cannot block navigation itself,
// so link clicks, the browser Back button and refresh / tab close are each watched here.
const dirtyForms = new Set();
let prompt = null; // set by <LeaveGuard />: (leave, stay) => void
export const hasUnsaved = () => dirtyForms.size > 0;

// Runs the action at once, or after the person agrees to lose what they typed
export const askToLeave = (action) => {
  if (!hasUnsaved() || !prompt) action();
  else prompt(() => { dirtyForms.clear(); action(); });
};

// True once the value differs from what it was when the form opened
export const useChanged = (value) => {
  const [first] = useState(() => JSON.stringify(value));
  return JSON.stringify(value) !== first;
};

// Registers a form as unsaved. The returned function wraps its own close / cancel buttons.
export const useUnsaved = (dirty) => {
  const key = useRef({});
  useEffect(() => {
    const mine = key.current;
    if (!dirty) return undefined;
    dirtyForms.add(mine);
    // An extra history entry for the same address, so that Back can be caught before the page changes
    if (!window.history.state?.invGuard) window.history.pushState({ ...window.history.state, invGuard: true }, "");
    return () => { dirtyForms.delete(mine); };
  }, [dirty]);
  return (close) => {
    if (!dirty || !prompt) close();
    else prompt(() => { dirtyForms.delete(key.current); close(); });
  };
};

export const LeaveGuard = () => {
  const navigate = useNavigate();
  const [pending, setPending] = useState(null);

  useEffect(() => {
    prompt = (leave, stay) => setPending({ leave, stay });
    const click = (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || !hasUnsaved() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href);
      if (!url.protocol.startsWith("http")) return;
      e.preventDefault();
      e.stopPropagation();
      askToLeave(() => (url.origin === window.location.origin ? navigate(url.pathname + url.search) : window.location.assign(url.href)));
    };
    const back = () => {
      if (!hasUnsaved()) return;
      prompt(
        () => { dirtyForms.clear(); window.history.back(); },
        () => window.history.pushState({ ...window.history.state, invGuard: true }, ""),
      );
    };
    const unload = (e) => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = ""; } };
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", back);
    window.addEventListener("beforeunload", unload);
    return () => {
      prompt = null;
      dirtyForms.clear();
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", back);
      window.removeEventListener("beforeunload", unload);
    };
  }, [navigate]);

  if (!pending) return null;
  const answer = (leave) => {
    setPending(null);
    if (leave) pending.leave();
    else pending.stay?.();
  };
  return (
    <div className="inv-overlay inv-leave" role="alertdialog" aria-modal="true" aria-labelledby="inv-leave-title">
      <div className="inv-modal">
        <header><h2 id="inv-leave-title"><LuTriangleAlert size={20} color="#f59e0b" /> Leave this page?</h2></header>
        <p>If you leave, your unsaved changes will be discarded.</p>
        <footer>
          <button type="button" className="inv-btn primary" autoFocus onClick={() => answer(false)}>Stay Here</button>
          <button type="button" className="inv-btn" onClick={() => answer(true)}>Leave &amp; Discard Changes</button>
        </footer>
      </div>
    </div>
  );
};
