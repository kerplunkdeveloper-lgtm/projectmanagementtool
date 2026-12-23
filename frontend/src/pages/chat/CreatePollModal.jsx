import React, { useState } from "react";
import { createPortal } from "react-dom";
import { FiX, FiPlus, FiTrash2, FiBarChart2 } from "react-icons/fi";

const DURATIONS = [
  { label: "No limit", hours: 0 },
  { label: "1 hour", hours: 1 },
  { label: "24 hours", hours: 24 },
  { label: "3 days", hours: 72 },
  { label: "7 days", hours: 168 },
];

const CreatePollModal = ({ onClose, onCreate }) => {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [hours, setHours] = useState(0);
  const [busy, setBusy] = useState(false);

  const clean = options.map((o) => o.trim()).filter(Boolean);
  const dupes = new Set(clean.map((o) => o.toLowerCase())).size !== clean.length;
  const valid = question.trim() && clean.length >= 2 && !dupes;

  const setOpt = (i, v) => setOptions((p) => p.map((o, idx) => (idx === i ? v : o)));

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      await onCreate({
        question: question.trim(),
        options: clean,
        allowMultiple,
        closesAt: hours ? new Date(Date.now() + hours * 3600 * 1000).toISOString() : null,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="wa-poll-overlay" onClick={onClose}>
      <form className="wa-poll-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="wa-poll-modal-head">
          <div className="flex items-center gap-2 min-w-0">
            <span className="wa-poll-badge">
              <FiBarChart2 size={15} />
            </span>
            <div className="wa-poll-modal-title">Create poll</div>
          </div>
          <button type="button" className="wa-poll-x btn-secondary" onClick={onClose} aria-label="Close">
            <FiX size={16} />
          </button>
        </div>

        <div className="wa-poll-modal-body">
          <label className="wa-poll-label">Question</label>
          <input
            autoFocus
            maxLength={250}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question"
            className="wa-poll-field"
          />

          <label className="wa-poll-label mt-3">Options</label>
          <div className="flex flex-col gap-2">
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  maxLength={100}
                  value={o}
                  onChange={(e) => setOpt(i, e.target.value)}
                  placeholder={`Option ${i + 1}`}
                  className="wa-poll-field flex-1"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    className="wa-poll-x btn-secondary"
                    onClick={() => setOptions((p) => p.filter((_, idx) => idx !== i))}
                    aria-label="Remove option"
                  >
                    <FiTrash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {options.length < 12 && (
            <button
              type="button"
              className="wa-poll-add btn-secondary"
              onClick={() => setOptions((p) => [...p, ""])}
            >
              <FiPlus size={14} /> Add option
            </button>
          )}
          {dupes && <div className="wa-poll-err">Options must be different</div>}

          <div className="wa-poll-switch-row">
            <div>
              <div className="wa-poll-switch-title">Allow multiple answers</div>
              <div className="wa-poll-switch-sub">People can pick more than one option</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowMultiple}
              onClick={() => setAllowMultiple((v) => !v)}
              className={`wa-poll-switch btn-secondary ${allowMultiple ? "on" : ""}`}
            >
              <span />
            </button>
          </div>

          <label className="wa-poll-label mt-3">Poll ends</label>
          <div className="flex flex-wrap gap-1.5">
            {DURATIONS.map((d) => (
              <button
                key={d.hours}
                type="button"
                onClick={() => setHours(d.hours)}
                className={`wa-poll-chip btn-secondary ${hours === d.hours ? "on" : ""}`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="wa-poll-modal-foot">
          <button type="button" className="wa-poll-cancel btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={!valid || busy} className="wa-poll-send">
            {busy ? "Sending…" : "Send poll"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};

export default CreatePollModal;
