import React, { useState } from "react";
import { createPortal } from "react-dom";
import { FiX, FiCheck, FiLock, FiBarChart2 } from "react-icons/fi";

const TONES = ["#00a884", "#53bdeb", "#e8a33d", "#c26ce0", "#ef6c8a", "#4fb6a0", "#7c8cf8", "#e0794a"];
const toneOf = (s = "") => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
};

export const formatVoteTime = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  const now = new Date();
  const time = dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (dt.toDateString() === now.toDateString()) return `Today, ${time}`;
  if (dt.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return `${dt.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
};

const idOf = (v) => String(v?._id || v || "");

export const VoterAvatar = ({ name, size = 18, ring }) => (
  <span
    className="wa-poll-av"
    style={{ width: size, height: size, background: toneOf(name), fontSize: size * 0.52, boxShadow: ring }}
    title={name}
  >
    {(name || "?").charAt(0).toUpperCase()}
  </span>
);

const VotersModal = ({ poll, currentUserId, onClose }) => {
  const total = poll.options.reduce((n, o) => n + (o.votes?.length || 0), 0);
  return createPortal(
    <div className="wa-poll-overlay" onClick={onClose}>
      <div className="wa-poll-modal" onClick={(e) => e.stopPropagation()}>
        <div className="wa-poll-modal-head">
          <div className="min-w-0">
            <div className="wa-poll-modal-title">{poll.question}</div>
            <div className="wa-poll-modal-sub">
              {total} vote{total === 1 ? "" : "s"}
            </div>
          </div>
          <button type="button" className="wa-poll-x btn-secondary" onClick={onClose} aria-label="Close">
            <FiX size={16} />
          </button>
        </div>
        <div className="wa-poll-modal-body">
          {poll.options.map((o) => {
            const votes = [...(o.votes || [])].sort((a, b) => new Date(b.votedAt) - new Date(a.votedAt));
            const pct = total ? Math.round((votes.length / total) * 100) : 0;
            return (
              <div key={o._id || o.text} className="wa-poll-group">
                <div className="wa-poll-group-head">
                  <span className="truncate">{o.text}</span>
                  <span className="wa-poll-group-count">
                    {votes.length} • {pct}%
                  </span>
                </div>
                {votes.length === 0 ? (
                  <div className="wa-poll-empty">No votes yet</div>
                ) : (
                  votes.map((v, i) => (
                    <div key={`${idOf(v.userId)}-${i}`} className="wa-poll-voter">
                      <VoterAvatar name={v.name} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="wa-poll-voter-name">
                          {idOf(v.userId) === String(currentUserId) ? "You" : v.name || "User"}
                        </div>
                      </div>
                      <div className="wa-poll-voter-time">{formatVoteTime(v.votedAt)}</div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};

const PollCard = ({ m, isMe, currentUserId, canEnd, onVote, onClose, renderMeta }) => {
  const poll = m.poll;
  const [showVoters, setShowVoters] = useState(false);
  const [pending, setPending] = useState(null);
  if (!poll) return null;

  const me = String(currentUserId);
  const expired = poll.closesAt && new Date(poll.closesAt) <= new Date();
  const closed = poll.closed || expired;
  const total = poll.options.reduce((n, o) => n + (o.votes?.length || 0), 0);
  const uniqueVoters = new Set(poll.options.flatMap((o) => (o.votes || []).map((v) => idOf(v.userId)))).size;
  const max = Math.max(0, ...poll.options.map((o) => o.votes?.length || 0));

  const vote = async (o) => {
    if (closed || pending) return;
    setPending(o._id);
    try {
      await onVote?.(m._id, o._id);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="wa-poll">
      <div className="wa-poll-q">
        <FiBarChart2 size={14} className="wa-poll-q-ic" />
        <span>{poll.question}</span>
      </div>
      <div className="wa-poll-hint">
        {closed ? (
          <>
            <FiLock size={10} /> Poll closed
          </>
        ) : poll.allowMultiple ? (
          <>
            <FiCheck size={11} /> Select one or more
          </>
        ) : (
          <>
            <FiCheck size={11} /> Select one
          </>
        )}
        {!closed && poll.closesAt && (
          <span className="wa-poll-ends"> · ends {formatVoteTime(poll.closesAt)}</span>
        )}
      </div>

      <div className="wa-poll-opts">
        {poll.options.map((o) => {
          const votes = o.votes || [];
          const mine = votes.some((v) => idOf(v.userId) === me);
          const pct = total ? Math.round((votes.length / total) * 100) : 0;
          const lead = closed && votes.length > 0 && votes.length === max;
          const recent = [...votes].sort((a, b) => new Date(b.votedAt) - new Date(a.votedAt)).slice(0, 3);
          return (
            <button
              key={o._id || o.text}
              type="button"
              disabled={closed}
              onClick={() => vote(o)}
              className={`wa-poll-opt btn-secondary ${mine ? "is-mine" : ""} ${lead ? "is-lead" : ""}`}
            >
              <span className={`wa-poll-check ${poll.allowMultiple ? "is-square" : ""} ${mine ? "on" : ""}`}>
                {mine && <FiCheck size={11} strokeWidth={3.5} />}
              </span>
              <span className="wa-poll-opt-main">
                <span className="wa-poll-opt-row">
                  <span className="wa-poll-opt-text">{o.text}</span>
                  <span className="wa-poll-opt-right">
                    {recent.length > 0 && (
                      <span className="wa-poll-stack">
                        {recent.map((v, i) => (
                          <VoterAvatar key={i} name={v.name} size={16} />
                        ))}
                      </span>
                    )}
                    <span className="wa-poll-num">{votes.length}</span>
                  </span>
                </span>
                <span className="wa-poll-bar">
                  <span className="wa-poll-fill" style={{ width: `${pct}%` }} />
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="wa-poll-foot">
        <button type="button" className="wa-poll-link btn-secondary" onClick={() => setShowVoters(true)}>
          {total === 0 ? "No votes yet" : `View votes · ${uniqueVoters} ${uniqueVoters === 1 ? "person" : "people"}`}
        </button>
        {canEnd && !closed && (
          <button type="button" className="wa-poll-end btn-secondary" onClick={() => onClose?.(m._id)}>
            End poll
          </button>
        )}
      </div>
      {renderMeta?.({ flat: true })}
      {showVoters && <VotersModal poll={poll} currentUserId={currentUserId} onClose={() => setShowVoters(false)} />}
    </div>
  );
};

export default PollCard;
