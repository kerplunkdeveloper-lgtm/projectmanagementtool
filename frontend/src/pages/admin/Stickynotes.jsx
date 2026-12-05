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
  FiImage,
  FiPlus,
  FiTrash2,
} from "react-icons/fi";
import { BiStrikethrough } from "react-icons/bi";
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

/**
 * The editor is uncontrolled: typing never re-renders React. Edits are batched into
 * one save after a short pause, on blur, and when the note unmounts (leaving the page).
 */
const StickyNoteEditor = memo(({ note, onSave, onDelete, fallbackAuthor, autoFocus }) => {
  const noteId = note._id;
  const cardRef = useRef(null);
  const editorRef = useRef(null);
  const contentRef = useRef(null); // editor HTML as last read/written
  const pendingRef = useRef({}); // fields changed since the last save
  const saveTimerRef = useRef(null);
  const [previewColor, setPreviewColor] = useState(null); // live colour while picking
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
      className={`group relative rounded-lg shadow-sm border flex flex-col transition-all duration-200 ${theme.card} w-full max-w-sm overflow-hidden`}
      style={theme.style}
    >
      {/* Action Bar (Top) */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-black/5 dark:border-white/5 bg-black/5 dark:bg-white/5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {COLORS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => handlePresetColor(c.name)}
              className={`w-5 h-5 shrink-0 rounded-full cursor-pointer transition-transform hover:scale-110 ${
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
            className={`relative w-5 h-5 shrink-0 rounded-full cursor-pointer transition-transform hover:scale-110 border border-black/10 flex items-center justify-center ${
              isCustom ? "ring-2 ring-black/50 dark:ring-white/50 ring-offset-1" : ""
            }`}
            style={{ background: isCustom ? color : RAINBOW }}
          >
            {!isCustom && <FiPlus size={11} className="text-[#fff] drop-shadow pointer-events-none" />}
            <input
              type="color"
              value={isCustom ? color : "#fde68a"}
              onChange={(e) => handleCustomColor(e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              aria-label="Pick a custom note color"
            />
          </label>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDelete(noteId)}
            className={`p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded cursor-pointer ${theme.icon}`}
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
        className={`flex-1 p-4 min-h-[160px] max-h-[300px] overflow-y-auto focus:outline-none text-sm ${theme.text}`}
        onInput={markContentChanged}
        onBlur={flushSave}
        suppressContentEditableWarning={true}
      />
      <div
        className={`absolute top-[52px] left-4 text-sm pointer-events-none hidden group-data-[empty=true]:block ${theme.placeholder}`}
      >
        Take a note...
      </div>

      {/* Author and Date */}
      <div className="px-4 pb-2 pt-1">
        <div className={`text-[10px] font-medium flex justify-between ${theme.muted}`}>
          <span>By {creatorName}</span>
          <span>{dateFormatted}</span>
        </div>
      </div>

      {/* Formatting Bar (Bottom) */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-black/5 dark:border-white/5 bg-black/5 dark:bg-white/5">
        <div className={`flex items-center gap-1 ${theme.icon}`}>
          {FORMAT_BUTTONS.map(({ cmd, Icon, size, label }) => (
            <button
              key={cmd}
              type="button"
              onMouseDown={keepEditorSelection}
              onClick={() => handleCommand(cmd)}
              className="p-1.5 hover:bg-black/10 dark:hover:bg-white/10 rounded cursor-pointer"
              title={label}
            >
              <Icon size={size} />
            </button>
          ))}
          <div className="w-px h-4 bg-black/10 dark:bg-white/10 mx-1"></div>
          <button
            type="button"
            onMouseDown={keepEditorSelection}
            onClick={() => handleCommand("insertUnorderedList")}
            className="p-1.5 hover:bg-black/10 dark:hover:bg-white/10 rounded cursor-pointer"
            title="Bullet list"
          >
            <FiList size={15} />
          </button>
        </div>
        <div className={`text-[10px] italic pr-2 ${theme.muted}`}>
          Autosaved
        </div>
      </div>
    </div>
  );
});
StickyNoteEditor.displayName = "StickyNoteEditor";

const NotesSkeleton = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 items-start">
    {[0, 1, 2].map((i) => (
      <div
        key={i}
        className="w-full max-w-sm h-[262px] rounded-lg border border-slate-200/60 dark:border-[#1e293b] bg-slate-100 dark:bg-[#1e293b] animate-pulse"
      />
    ))}
  </div>
);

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
      setNewNoteId(res.payload._id);
      toast.success("New sticky note added!");
    } else if (!res.meta.condition) {
      toast.error(res.payload || "Couldn't add the note");
    }
  }, [dispatch]);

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
        toast.success("Sticky note deleted!");
      } else {
        toast.error(res.payload || "Couldn't delete the note");
      }
    },
    [dispatch],
  );

  return (
    <div className="w-full">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold"></h1>
          <button
            onClick={handleCreateNewNote}
            disabled={isCreating}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            <FiPlus size={18} />
            <span>{isCreating ? "Adding..." : "New Note"}</span>
          </button>
        </div>

        {!hasLoaded && stickyNotes.length === 0 ? (
          <NotesSkeleton />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 items-start">
            {stickyNotes.map((note) => (
              <StickyNoteEditor
                key={note._id}
                note={note}
                onSave={handleSave}
                onDelete={handleDelete}
                fallbackAuthor={userName}
                autoFocus={note._id === newNoteId}
              />
            ))}
            {stickyNotes.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-16 text-slate-400">
                <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-4">
                  <FiImage size={32} />
                </div>
                <h3 className="text-lg font-medium text-slate-600 dark:text-slate-300">No sticky notes yet</h3>
                <p className="mt-1 text-sm text-center">Click "New Note" to create your first sticky note.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Stickynotes;
