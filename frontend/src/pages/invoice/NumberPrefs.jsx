import { useChanged } from "./guard";
import React, { useState } from "react";
import { api, act } from "./api";
import { Field, Modal } from "./ui";

// How quotes, invoices or challans are numbered: automatically with a prefix, or typed by hand
const NumberPrefs = ({ kind, label, current, preview, onClose, onSaved }) => {
  const digits = /\d*$/.exec(preview)[0];
  const [manual, setManual] = useState(!!current?.manual);
  const [prefix, setPrefix] = useState(current?.prefix ?? preview.slice(0, preview.length - digits.length));
  const [next, setNext] = useState(digits || "000001");
  const [saving, setSaving] = useState(false);
  const dirty = useChanged([manual, prefix, next]);
  const submit = async () => {
    setSaving(true);
    const ok = await act(api.put(`/numbering/${kind}`, { manual, prefix, next }), "Saved");
    setSaving(false);
    if (ok) { onSaved(); onClose(); }
  };
  return (
    <Modal dirty={dirty} title={`Configure ${label} number preferences`} onClose={onClose} onSubmit={submit} saving={saving}>
      <div className="inv-field wide">
        <label className="inv-check"><input type="radio" checked={!manual} onChange={() => setManual(false)} /> Continue auto-generating {label} numbers</label>
        {!manual && (
          <div className="inv-grid">
            <Field label="Prefix"><input maxLength={20} value={prefix} onChange={(e) => setPrefix(e.target.value)} /></Field>
            <Field label="Next Number"><input inputMode="numeric" maxLength={9} value={next} onChange={(e) => setNext(e.target.value.replace(/\D/g, ""))} /></Field>
          </div>
        )}
        <label className="inv-check"><input type="radio" checked={manual} onChange={() => setManual(true)} /> Enter {label} numbers manually</label>
      </div>
    </Modal>
  );
};

export default NumberPrefs;
