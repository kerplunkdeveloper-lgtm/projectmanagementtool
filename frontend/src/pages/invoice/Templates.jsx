import React from "react";
import { LuX } from "react-icons/lu";
import { api, act } from "./api";
import DocSheet, { TEMPLATES } from "./DocSheet";

// Side panel to pick how documents are printed
const Templates = ({ settings, doc, kind, onClose, onPicked }) => {
  const pick = async (template) => {
    if (await act(api.put("/settings", { template }), "Template changed")) { onPicked(); onClose(); }
  };
  return (
    <div className="inv-drawer-wrap">
      <div className="inv-drawer-shade" onClick={onClose} />
      <div className="inv-drawer inv-panelside">
        <header><h2>Choose Template</h2><button type="button" className="inv-icon" onClick={onClose} aria-label="Close"><LuX size={18} /></button></header>
        <div className="inv-drawer-body" style={{ paddingTop: 14 }}>
          {TEMPLATES.map(([id, name]) => (
            <button type="button" key={id} className={`inv-tpl${settings.template === id ? " on" : ""}`} onClick={() => pick(id)}>
              <span className="thumb"><DocSheet settings={{ ...settings, template: id }} doc={doc} kind={kind} /></span>
              <span className="name">{name} Template</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Templates;
