import React, { memo, useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { useDispatch, useSelector, shallowEqual } from "react-redux";
import {
  getStickyNotes,
  createStickyNote,
  updateStickyNote,
  deleteStickyNote,
} from "../../features/stickynotes/stickyNoteSlice";
import {
  FiBold,
  FiItalic,
  FiUnderline,
  FiList,
  FiSmile,
  FiCopy,
  FiLayers,
  FiClipboard,
  FiCheck,
  FiImage,
  FiPlus,
  FiTrash2,
  FiGrid,
  FiSearch,
  FiArrowLeft,
  FiFileText,
} from "react-icons/fi";
import { BiStrikethrough, BiListOl } from "react-icons/bi";
import toast from "react-hot-toast";

const COLORS = [
  { name: "yellow", class: "bg-yellow-200 dark:bg-yellow-900/30", border: "border-yellow-200 dark:border-yellow-700/50" },
  { name: "blue", class: "bg-blue-200 dark:bg-blue-900/30", border: "border-blue-200 dark:border-blue-700/50" },
  { name: "pink", class: "bg-pink-200 dark:bg-pink-900/30", border: "border-pink-200 dark:border-pink-700/50" },
  { name: "purple", class: "bg-purple-200 dark:bg-purple-900/30", border: "border-purple-200 dark:border-purple-700/50" },
  { name: "gray", class: "bg-gray-200 dark:bg-gray-900/30", border: "border-gray-200 dark:border-gray-700/50" },
];

const SAVE_DELAY_MS = 800;
const COLOR_SAVE_DELAY_MS = 400;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const RAINBOW =
  "conic-gradient(from 90deg, #f87171, #fbbf24, #a3e635, #34d399, #38bdf8, #818cf8, #e879f9, #f87171)";
const NOTE_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const isHexColor = (c) => typeof c === "string" && HEX_COLOR_RE.test(c);

// Perceived brightness — dark custom colours get light text
const isDarkHex = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
};

const PRESET_THEME = {
  text: "text-slate-800 dark:text-slate-200",
  icon: "text-slate-600 dark:text-slate-300",
  muted: "text-black/40 dark:text-white/40",
  placeholder: "text-slate-400 dark:text-slate-500",
};

// Preset → Tailwind classes; custom hex → CSS variables (a soft tint of the colour in dark mode)
const getNoteTheme = (color) => {
  if (isHexColor(color)) {
    const dark = isDarkHex(color);
    return {
      card: "bg-(--note-bg) dark:bg-(--note-bg-dark) border-(--note-border) dark:border-(--note-border-dark)",
      style: {
        "--note-bg": color,
        "--note-bg-dark": `color-mix(in srgb, ${color} 28%, transparent)`,
        "--note-border": `color-mix(in srgb, ${color} 85%, #000)`,
        "--note-border-dark": `color-mix(in srgb, ${color} 50%, transparent)`,
      },
      ...(dark
        ? {
            text: "text-[#fff] dark:text-slate-200",
            icon: "text-[#fff]/85 dark:text-slate-300",
            muted: "text-[#fff]/60 dark:text-white/40",
            placeholder: "text-[#fff]/60 dark:text-slate-500",
          }
        : PRESET_THEME),
    };
  }
  const preset = COLORS.find((c) => c.name === color) || COLORS[0];
  return { card: `${preset.class} ${preset.border}`, style: undefined, ...PRESET_THEME };
};

// Notes are stored as HTML; strip anything executable before it goes into the editor
const BLOCKED_TAGS = "script,style,iframe,frame,object,embed,link,meta,base,form,input,button,textarea,select,svg,math";
const URL_ATTRS = new Set(["href", "src", "xlink:href", "action", "formaction"]);
const sanitizeNoteHtml = (html) => {
  if (!html || !/[<&]/.test(html)) return html || "";
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll(BLOCKED_TAGS).forEach((node) => node.remove());
  doc.body.querySelectorAll("*").forEach((node) => {
    Array.from(node.attributes).forEach(({ name, value }) => {
      const attr = name.toLowerCase();
      if (
        attr.startsWith("on") ||
        (URL_ATTRS.has(attr) && /^\s*(javascript|vbscript|data:text\/html)/i.test(value))
      ) {
        node.removeAttribute(name);
      }
    });
  });
  return doc.body.innerHTML;
};

const isEditorBlank = (el) => el.textContent.trim() === "" && !el.querySelector("img,li");

// Keeps the text selection in the editor when a toolbar button is clicked
const keepEditorSelection = (e) => e.preventDefault();

const FORMAT_BUTTONS = [
  { cmd: "bold", Icon: FiBold, size: 15, label: "Bold" },
  { cmd: "italic", Icon: FiItalic, size: 15, label: "Italic" },
  { cmd: "underline", Icon: FiUnderline, size: 15, label: "Underline" },
  { cmd: "strikeThrough", Icon: BiStrikethrough, size: 16, label: "Strikethrough" },
];

const SYMBOL_GROUPS = [
  { key: "symbols", label: "Symbols", Icon: null, items: "• ◦ ▪ ■ ● ○ ◆ ◇ ★ ☆ ✓ ✔ ✗ ✘ ✕ ✖ ☐ ☑ ☒ → ← ↑ ↓ ⇒ ⇐ ➜ ➤ » « — – … † ‡ § ¶ © ® ™ ° ± × ÷ ≠ ≈ ≤ ≥ ∞ π √ ∑ µ ₹ $ € £ ¥ ¢ % # @ & ✱ ※ ♠ ♣ ♥ ♦ ♪ ♫".split(" ") },
  { key: "emojis", label: "Emojis", Icon: FiSmile, items: "😀 😁 😂 🤣 😊 😍 😘 😎 🤔 😅 😢 😭 😡 😴 🙌 👍 👎 👏 🙏 💪 👀 🔥 ✨ ⭐ 🌟 💡 🎯 🚀 🎉 🎊 ✅ ❌ ⚠️ ❗ ❓ 📌 📍 📎 📝 📅 ⏰ ⏳ 📞 📧 💬 📢 🔔 💰 📈 📉 📊 🏆 🎁 ❤️ 💙 💚 💛 🧡 💜 🖤 🤝 👉 👈 👆 👇 🔴 🟢 🟡 🔵 ⚡ 🚨 🔒 🔑 🛠️ 💻 📱 📷 🎥 🌈 ☀️ ☕ 🍕".split(" ") },
];

/**
 * The editor is uncontrolled: typing never re-renders React. Edits are batched into
 * one save after a short pause, on blur, and when the note unmounts (leaving the page).
 */
const StickyNoteEditor = memo(({
  note,
  onSave,
  onDelete,
  onDuplicate,
  fallbackAuthor,
  autoFocus,
  large = false, // the one open note in the Notes view
}) => {
  const noteId = note._id;
  const cardRef = useRef(null);
  const editorRef = useRef(null);
  const contentRef = useRef(null); // editor HTML as last read/written
  const pendingRef = useRef({}); // fields changed since the last save
  const saveTimerRef = useRef(null);
  const [previewColor, setPreviewColor] = useState(null); // live colour while picking
  const [picker, setPicker] = useState(null); // "symbols" | "emojis" | null
  const color = previewColor ?? note.color ?? "yellow";
  const isCustom = isHexColor(color);
  const theme = getNoteTheme(color);

  const syncEmptyFlag = useCallback(() => {
    if (cardRef.current && editorRef.current) {
      cardRef.current.dataset.empty = String(isEditorBlank(editorRef.current));
    }
  }, []);

  const flushSave = useCallback(() => {
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    const changes = pendingRef.current;
    if (Object.keys(changes).length === 0) return;
    pendingRef.current = {};
    onSave(noteId, changes);
    // The store now holds the colour (optimistic update), so drop the local preview
    if (changes.color !== undefined) setPreviewColor(null);
  }, [noteId, onSave]);

  const scheduleSave = useCallback(
    (delay) => {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(flushSave, delay);
    },
    [flushSave],
  );

  // Leaving the page within the autosave delay must not lose the last edit
  useEffect(() => () => flushSave(), [flushSave]);

  // Put the stored HTML into the editor on mount, and later only for changes made elsewhere
  // (never while the user is editing this note)
  useLayoutEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const html = note.content || "";
    if (contentRef.current !== null) {
      if (
        html === contentRef.current ||
        pendingRef.current.content !== undefined ||
        document.activeElement === el
      ) {
        return;
      }
    }
    el.innerHTML = sanitizeNoteHtml(html);
    contentRef.current = el.innerHTML;
    syncEmptyFlag();
  }, [note.content, syncEmptyFlag]);

  useEffect(() => {
    if (autoFocus) editorRef.current?.focus();
  }, [autoFocus]);

  const markContentChanged = () => {
    const el = editorRef.current;
    if (!el) return;
    contentRef.current = el.innerHTML;
    pendingRef.current.content = el.innerHTML;
    syncEmptyFlag();
    scheduleSave(SAVE_DELAY_MS);
  };

  const handleCommand = (cmd) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, null);
    markContentChanged();
  };

  const handleCopy = async () => {
    const el = editorRef.current;
    if (!el) return;
    const text = el.innerText.trim();
    if (!text) return toast.error("Note is empty");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Note copied!");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  const insertPlain = (text) => {
    if (!text) return;
    editorRef.current?.focus();
    document.execCommand("insertText", false, text);
    markContentChanged();
  };

  const handlePasteButton = async () => {
    try {
      insertPlain(await navigator.clipboard.readText());
    } catch {
      toast.error("Allow clipboard access, or press Ctrl+V");
    }
  };

  // Paste as plain text so outside styles/HTML never leak into the note
  const handlePaste = (e) => {
    e.preventDefault();
    insertPlain(e.clipboardData.getData("text/plain"));
  };

  const handleInsert = (text) => {
    editorRef.current?.focus();
    document.execCommand("insertText", false, text);
    markContentChanged();
  };

  // Close the symbol/emoji panel on outside click or Escape
  useEffect(() => {
    if (!picker) return;
    const onDown = (e) => {
      if (!e.target.closest?.("[data-picker]")) setPicker(null);
    };
    const onKey = (e) => e.key === "Escape" && setPicker(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [picker]);

  const handlePresetColor = (name) => {
    if (name === color) return;
    setPreviewColor(name);
    pendingRef.current.color = name;
    flushSave();
  };

  const handleCustomColor = (hex) => {
    if (!isHexColor(hex)) return;
    const value = hex.toLowerCase();
    setPreviewColor(value);
    pendingRef.current.color = value;
    scheduleSave(COLOR_SAVE_DELAY_MS); // the picker fires continuously while dragging
  };

  const creatorName = note.user?.name || fallbackAuthor || "You";
  const dateFormatted = note.createdAt ? NOTE_DATE_FMT.format(new Date(note.createdAt)) : "";

  return (
    <div
      ref={cardRef}
      className={`group relative w-full min-w-0 rounded-2xl border flex flex-col overflow-hidden shadow-[0_1px_2px_rgb(0_0_0/0.06),0_10px_22px_-14px_rgb(0_0_0/0.35)] ${theme.card} ${
        large
          ? "h-full"
          : "md:h-96 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-xl focus-within:ring-2 focus-within:ring-indigo-500/50"
      }`}
      style={theme.style}
    >
      {/* Action Bar (Top) */}
      {/* The open note reaches the window's edge, where the floating settings button sits */}
      <div className={`flex items-center justify-between gap-2 px-3 h-10 max-md:h-12 shrink-0 border-b border-black/5 dark:border-white/5 bg-black/[0.03] dark:bg-white/[0.04] ${large ? "pr-12 md:pr-14" : ""}`}>
        <div className="flex items-center gap-2 min-w-0">
          {COLORS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => handlePresetColor(c.name)}
              className={`w-4 h-4 max-md:w-5 max-md:h-5 shrink-0 rounded-full cursor-pointer transition-transform hover:scale-110 ${
                color === c.name ? "ring-2 ring-black/50 dark:ring-white/50 ring-offset-1" : ""
              }`}
              style={{
                backgroundColor: `var(--color-${c.name}-300)`,
              }}
              title={c.name}
            >
              <div className={`w-full h-full rounded-full ${c.class.split(" ")[0]}`}></div>
            </button>
          ))}

          {/* Custom colour: opens the system colour picker */}
          <label
            title={isCustom ? `Custom color ${color}` : "Custom color"}
            className={`relative w-4 h-4 max-md:w-5 max-md:h-5 shrink-0 rounded-full cursor-pointer transition-transform hover:scale-110 border border-black/10 flex items-center justify-center ${
              isCustom ? "ring-2 ring-black/50 dark:ring-white/50 ring-offset-1" : ""
            }`}
            style={{ background: isCustom ? color : RAINBOW }}
          >
            {!isCustom && <FiPlus size={9} className="text-[#fff] drop-shadow pointer-events-none" />}
            <input
              type="color"
              value={isCustom ? color : "#fde68a"}
              onChange={(e) => handleCustomColor(e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              aria-label="Pick a custom note color"
            />
          </label>
        </div>
        <div className="flex items-center shrink-0 -mr-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className={`w-7 h-7 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors ${theme.icon}`}
            title="Copy note text"
          >
            <FiCopy size={14} />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate?.({ content: editorRef.current?.innerHTML || "", color })}
            className={`w-7 h-7 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors ${theme.icon}`}
            title="Duplicate note"
          >
            <FiLayers size={14} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(noteId)}
            className={`w-7 h-7 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors ${theme.icon}`}
            title="Delete note"
          >
            <FiTrash2 size={14} />
          </button>
        </div>
      </div>

      {/* Editor Content */}
      <div
        ref={editorRef}
        contentEditable
        className={`flex-1 px-4 py-3 overflow-y-auto focus:outline-none leading-relaxed break-words [scrollbar-width:thin] [scrollbar-color:color-mix(in_srgb,currentColor_28%,transparent)_transparent] ${large ? "min-h-0 text-[15px]" : "min-h-[160px] max-h-[300px] md:min-h-0 md:max-h-none text-sm"} [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 ${theme.text}`}
        onInput={markContentChanged}
        onPaste={handlePaste}
        onBlur={flushSave}
        suppressContentEditableWarning={true}
      />
      <div
        className={`absolute top-13 left-4 text-sm pointer-events-none hidden group-data-[empty=true]:block ${theme.placeholder}`}
      >
        Take a note...
      </div>

      {/* Author and Date */}
      <div className="px-4 py-1.5 shrink-0">
        <div className={`text-[11px] font-medium flex justify-between gap-2 ${theme.muted}`}>
          <span className="truncate">By {creatorName}</span>
          <span className="inline-flex items-center gap-1 shrink-0">
            {dateFormatted}
            <FiCheck size={11} title="Autosaved" aria-label="Autosaved" />
          </span>
        </div>
      </div>

      {/* Symbol / emoji panel */}
      {picker && (
        <div
          data-picker
          className="absolute left-2 right-2 md:right-auto md:w-80 bottom-[44px] z-20 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#1e293b] shadow-xl p-2"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1 px-1">
            {SYMBOL_GROUPS.find((g) => g.key === picker)?.label}
          </div>
          <div className="grid grid-cols-8 gap-0.5 max-h-[132px] overflow-y-auto">
            {SYMBOL_GROUPS.find((g) => g.key === picker)?.items.map((ch) => (
              <button
                key={ch}
                type="button"
                onMouseDown={keepEditorSelection}
                onClick={() => handleInsert(ch)}
                className="h-7 rounded text-base leading-none text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Formatting Bar (Bottom) */}
      <div className={`flex items-center gap-0.5 px-3 h-10 shrink-0 border-t border-black/5 dark:border-white/5 bg-black/[0.03] dark:bg-white/[0.04] ${large ? "" : "transition-opacity md:opacity-55 md:group-hover:opacity-100 md:group-focus-within:opacity-100"} ${theme.icon}`}>
        {FORMAT_BUTTONS.map(({ cmd, Icon, size, label }) => (
          <button
            key={cmd}
            type="button"
            onMouseDown={keepEditorSelection}
            onClick={() => handleCommand(cmd)}
            className="w-6 h-6 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors"
            title={label}
          >
            <Icon size={size - 1} />
          </button>
        ))}
        <div className="w-px h-4 bg-black/10 dark:bg-white/10 mx-1.5"></div>
        <button
          type="button"
          onMouseDown={keepEditorSelection}
          onClick={() => handleCommand("insertUnorderedList")}
          className="w-6 h-6 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors"
          title="Bullet list"
        >
          <FiList size={14} />
        </button>
        <button
          type="button"
          onMouseDown={keepEditorSelection}
          onClick={() => handleCommand("insertOrderedList")}
          className="w-6 h-6 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors"
          title="Numbered list"
        >
          <BiListOl size={16} />
        </button>
        <div className="w-px h-4 bg-black/10 dark:bg-white/10 mx-1.5"></div>
        <button
          type="button"
          data-picker
          onMouseDown={keepEditorSelection}
          onClick={() => setPicker((p) => (p === "symbols" ? null : "symbols"))}
          className={`w-6 h-6 flex items-center justify-center rounded-md cursor-pointer transition-colors text-[14px] font-semibold hover:bg-black/10 dark:hover:bg-white/10 ${
            picker === "symbols" ? "bg-black/15 dark:bg-white/15" : ""
          }`}
          title="Symbols"
        >
          Ω
        </button>
        <button
          type="button"
          data-picker
          onMouseDown={keepEditorSelection}
          onClick={() => setPicker((p) => (p === "emojis" ? null : "emojis"))}
          className={`w-6 h-6 flex items-center justify-center rounded-md cursor-pointer transition-colors hover:bg-black/10 dark:hover:bg-white/10 ${
            picker === "emojis" ? "bg-black/15 dark:bg-white/15" : ""
          }`}
          title="Emojis"
        >
          <FiSmile size={14} />
        </button>
        <button
          type="button"
          onMouseDown={keepEditorSelection}
          onClick={handlePasteButton}
          className="w-6 h-6 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 rounded-md cursor-pointer transition-colors"
          title="Paste"
        >
          <FiClipboard size={14} />
        </button>
      </div>
    </div>
  );
});
StickyNoteEditor.displayName = "StickyNoteEditor";

// As many equal columns as fit, using the whole width
const NOTE_GRID = "grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16.5rem),1fr))]";

const NotesSkeleton = () => (
  <div className={NOTE_GRID}>
    {[0, 1, 2].map((i) => (
      <div
        key={i}
        className="w-full h-96 rounded-2xl border border-slate-200/60 dark:border-[#1e293b] bg-slate-100 dark:bg-[#1e293b] animate-pulse"
      />
    ))}
  </div>
);

// The note's text, one entry per line, for the list in the Notes view
const noteLines = (html) => {
  const spaced = (html || "").replace(/<\/?(br|p|div|li|ul|ol|h[1-6])\b[^>]*>/gi, "\n$&");
  const doc = new DOMParser().parseFromString(spaced, "text/html");
  return (doc.body.textContent || "").split("\n").map((line) => line.trim()).filter(Boolean);
};

const PRESET_DOTS = { yellow: "#facc15", blue: "#60a5fa", pink: "#f472b6", purple: "#c084fc", gray: "#9ca3af" };
const dotColor = (color) => (isHexColor(color) ? color : PRESET_DOTS[color] || PRESET_DOTS.yellow);

const matching = (notes, query) => {
  const wanted = query.trim().toLowerCase();
  const rows = notes.map((note) => ({ note, lines: noteLines(note.content) }));
  return wanted ? rows.filter((row) => row.lines.join(" ").toLowerCase().includes(wanted)) : rows;
};

// Every note by its first line on the left, the chosen one full size on the right.
// Phones show one of the two at a time.
const NotesView = ({ notes, activeId, onSelect, query, onQuery, opened, onBack, children }) => {
  const rows = matching(notes, query);
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(220px,300px)_minmax(0,1fr)] md:h-[calc(100dvh-11rem)] md:min-h-[440px]">
      <aside className={`flex flex-col min-h-0 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] overflow-hidden ${opened ? "max-md:hidden" : ""}`}>
        <div className="p-2 shrink-0 border-b border-slate-100 dark:border-white/5">
          <label className="flex items-center gap-2 h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-400 focus-within:ring-2 focus-within:ring-indigo-500/40">
            <FiSearch size={14} className="shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search notes"
              aria-label="Search notes"
              className="min-w-0 flex-1 bg-transparent! border-0! shadow-none! p-0! text-sm text-slate-800 dark:text-slate-100 outline-none"
            />
          </label>
        </div>
        <ul className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-1 [scrollbar-width:thin]">
          {rows.map(({ note, lines }) => {
            const active = note._id === activeId;
            return (
              <li key={note._id}>
                <button
                  type="button"
                  aria-current={active}
                  onClick={() => onSelect(note._id)}
                  className={`w-full flex gap-2.5 text-left rounded-xl p-2.5 cursor-pointer transition-colors ${
                    active ? "bg-indigo-50 dark:bg-indigo-500/15 ring-1 ring-inset ring-indigo-500/40" : "hover:bg-slate-50 dark:hover:bg-white/5"
                  }`}
                >
                  <span aria-hidden="true" className="w-1.5 shrink-0 rounded-full border border-black/10 dark:border-white/40" style={{ background: dotColor(note.color) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-slate-800 dark:text-slate-100">{lines[0] || "Empty note"}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{lines.slice(1).join(", ") || "No other text"}</span>
                    {note.createdAt && (
                      <span className="block text-[10px] text-slate-400 mt-0.5">{NOTE_DATE_FMT.format(new Date(note.createdAt))}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
          {!rows.length && <li className="px-3 py-6 text-center text-xs text-slate-400">No notes match your search</li>}
        </ul>
      </aside>

      <section className={`flex flex-col gap-2 min-h-0 max-md:h-[calc(100dvh-13rem)] max-md:min-h-[420px] ${opened ? "" : "max-md:hidden"}`}>
        <button type="button" onClick={onBack} className="md:hidden self-start inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer">
          <FiArrowLeft size={13} /> All notes
        </button>
        <div className="flex-1 min-h-0">{children}</div>
      </section>
    </div>
  );
};

const VIEWS = [
  { id: "grid", label: "Grid", Icon: FiGrid },
  { id: "notes", label: "Notes", Icon: FiFileText },
];

const Stickynotes = () => {
  const dispatch = useDispatch();
  const { stickyNotes, hasLoaded, isCreating } = useSelector(
    (state) => ({
      stickyNotes: state.stickyNotes.stickyNotes,
      hasLoaded: state.stickyNotes.hasLoaded,
      isCreating: state.stickyNotes.isCreating,
    }),
    shallowEqual,
  );
  const userId = useSelector((state) => state.auth.user?._id || state.auth.user?.id);
  const userName = useSelector((state) => state.auth.user?.name);
  const [newNoteId, setNewNoteId] = useState(null);

  const [view, setView] = useState("grid"); // the page always opens on the grid

  // The Notes view: which note is open, what is searched for, and (on phones) whether it is showing
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState(false);
  const activeNote = stickyNotes.find((n) => n._id === selectedId) || stickyNotes[0];

  const openNote = useCallback((id) => {
    setSelectedId(id);
    setNewNoteId(null);
    setOpened(true);
  }, []);

  const search = (value) => {
    setQuery(value);
    // Show the first match, unless the open note already matches
    const rows = matching(stickyNotes, value);
    if (rows.length && !rows.some((row) => row.note._id === activeNote?._id)) setSelectedId(rows[0].note._id);
  };

  // Cached notes show instantly; the list refreshes in the background
  useEffect(() => {
    if (!userId) return;
    dispatch(getStickyNotes()).then((res) => {
      if (getStickyNotes.rejected.match(res) && !res.meta.condition) {
        toast.error(res.payload || "Couldn't load sticky notes");
      }
    });
  }, [dispatch, userId]);

  const handleCreateNewNote = useCallback(async () => {
    const res = await dispatch(createStickyNote({ content: " ", color: "yellow" }));
    if (createStickyNote.fulfilled.match(res)) {
      setQuery("");
      setSelectedId(res.payload._id);
      setNewNoteId(res.payload._id);
      setOpened(true);
      toast.success("New sticky note added!");
    } else if (!res.meta.condition) {
      toast.error(res.payload || "Couldn't add the note");
    }
  }, [dispatch]);

  const handleDuplicate = useCallback(
    async ({ content, color }) => {
      const res = await dispatch(createStickyNote({ content: content || " ", color: color || "yellow" }));
      if (createStickyNote.fulfilled.match(res)) {
        setQuery("");
        setSelectedId(res.payload._id);
        toast.success("Note duplicated!");
      } else if (!res.meta.condition) {
        toast.error(res.payload || "Couldn't duplicate the note");
      }
    },
    [dispatch],
  );

  const handleSave = useCallback(
    (id, changes) => {
      dispatch(updateStickyNote({ id, stickyNoteData: changes })).then((res) => {
        if (updateStickyNote.rejected.match(res) && !res.meta.condition) {
          toast.error(res.payload || "Couldn't save the note", { id: "sticky-note-save-error" });
        }
      });
    },
    [dispatch],
  );

  const handleDelete = useCallback(
    async (id) => {
      if (!window.confirm("Are you sure you want to delete this note?")) return;
      const res = await dispatch(deleteStickyNote(id));
      if (deleteStickyNote.fulfilled.match(res)) {
        setOpened(false);
        toast.success("Sticky note deleted!");
      } else {
        toast.error(res.payload || "Couldn't delete the note");
      }
    },
    [dispatch],
  );

  const editorProps = (note) => ({
    note,
    onSave: handleSave,
    onDelete: handleDelete,
    onDuplicate: handleDuplicate,
    fallbackAuthor: userName,
    autoFocus: note._id === newNoteId,
  });

  return (
    <div className="w-full max-md:pb-24">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
              {VIEWS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  onClick={() => setView(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    view === id
                      ? "bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-indigo-400 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              ))}
            </div>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              {stickyNotes.length} {stickyNotes.length === 1 ? "note" : "notes"}
            </span>
          </div>

          <button
            onClick={handleCreateNewNote}
            disabled={isCreating}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-wait ml-auto max-md:fixed max-md:bottom-6 max-md:right-4 max-md:z-30 max-md:rounded-full max-md:px-5 max-md:py-3 max-md:shadow-xl max-md:shadow-indigo-600/30"
          >
            <FiPlus size={16} />
            <span>{isCreating ? "Adding..." : "New Note"}</span>
          </button>
        </div>

        {!hasLoaded && stickyNotes.length === 0 ? (
          <NotesSkeleton />
        ) : stickyNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-4">
              <FiImage size={32} />
            </div>
            <h3 className="text-lg font-medium text-slate-600 dark:text-slate-300">No sticky notes yet</h3>
            <p className="mt-1 text-sm text-center">Click "New Note" to create your first sticky note.</p>
          </div>
        ) : view === "notes" ? (
          <NotesView
            notes={stickyNotes}
            activeId={activeNote?._id}
            onSelect={openNote}
            query={query}
            onQuery={search}
            opened={opened}
            onBack={() => setOpened(false)}
          >
            {/* Keyed by note, so leaving one saves it and the next starts clean */}
            <StickyNoteEditor key={activeNote._id} {...editorProps(activeNote)} large />
          </NotesView>
        ) : (
          <div className={NOTE_GRID}>
            {stickyNotes.map((note) => (
              <StickyNoteEditor key={note._id} {...editorProps(note)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Stickynotes;
