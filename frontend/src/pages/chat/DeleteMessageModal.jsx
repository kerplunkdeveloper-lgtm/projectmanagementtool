import React, { useState } from "react";
import { createPortal } from "react-dom";

const DeleteMessageModal = ({ canDeleteForEveryone, onClose, onConfirm }) => {
  const [busy, setBusy] = useState(false);
  const run = async (scope) => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm(scope);
    } finally {
      onClose();
    }
  };
  return createPortal(
    <div className="wa-poll-overlay" onClick={onClose}>
      <div className="wa-del-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Delete message">
        <div className="wa-del-title">Delete message?</div>
        <div className="wa-del-actions">
          {canDeleteForEveryone && (
            <button type="button" disabled={busy} className="wa-del-btn btn-secondary" onClick={() => run("everyone")}>
              Delete for everyone
            </button>
          )}
          <button type="button" disabled={busy} className="wa-del-btn btn-secondary" onClick={() => run("me")}>
            Delete for me
          </button>
          <button type="button" disabled={busy} className="wa-del-btn wa-del-cancel btn-secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DeleteMessageModal;
