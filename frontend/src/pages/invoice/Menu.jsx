import React, { useEffect, useRef, useState } from "react";

// A button with a dropdown. children is a function that receives close()
const Menu = ({ button, className = "inv-btn", label, right, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); window.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span className="inv-menuwrap" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{typeof button === "function" ? button(open) : button}</button>
      {open && <div className={`inv-pop${right ? " right" : ""}`}>{children(() => setOpen(false))}</div>}
    </span>
  );
};

export default Menu;
