import React, { useEffect, useRef, useState } from "react";
import { FiCamera, FiTrash2, FiUsers } from "react-icons/fi";
import toast from "react-hot-toast";

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/** Round group picture: shows the image if there is one, otherwise the group icon. */
export const GroupAvatarImg = ({ src, size = 40, rounded = "rounded-2xl", className = "", iconSize = 16, style }) => (
  <div
    className={`${rounded} flex items-center justify-center overflow-hidden shrink-0 text-white font-bold ${className}`}
    style={{ width: size, height: size, ...style }}
  >
    {src ? (
      <img src={src} alt="" className="w-full h-full object-cover" loading="lazy" draggable={false} />
    ) : (
      <FiUsers size={iconSize} />
    )}
  </div>
);

/**
 * Profile-picture style picker. `file` = newly chosen File (or null), `currentUrl` = saved avatar URL.
 * Parent owns the state and uploads the file on submit.
 */
const GroupAvatarPicker = ({ file, currentUrl, removed, onPick, onRemove, disabled = false }) => {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!file) {
      setPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shown = preview || (removed ? "" : currentUrl || "");

  const handleChange = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Please choose an image file");
    if (f.size > MAX_AVATAR_BYTES) return toast.error("Image must be 5 MB or smaller");
    onPick(f);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="group relative w-24 h-24 rounded-full overflow-hidden bg-gradient-to-tr from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg ring-4 ring-white dark:ring-slate-800 cursor-pointer disabled:cursor-not-allowed"
        aria-label="Choose group picture"
      >
        {shown ? <img src={shown} alt="Group" className="w-full h-full object-cover" /> : <FiUsers size={34} />}
        {!disabled && (
          <span className="absolute inset-0 bg-slate-900/55 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold">
            <FiCamera size={18} />
            {shown ? "Change" : "Add photo"}
          </span>
        )}
      </button>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleChange} />
      {!disabled && (
        <div className="flex items-center gap-3 text-[11px] font-semibold">
          <button type="button" onClick={() => inputRef.current?.click()} className="text-blue-600 hover:underline cursor-pointer">
            {shown ? "Change photo" : "Upload photo"}
          </button>
          {shown && (
            <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-rose-500 hover:underline cursor-pointer">
              <FiTrash2 size={11} /> Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default GroupAvatarPicker;
