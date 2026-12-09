import React, { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiMusic, FiPlay, FiSquare, FiTrash2, FiUpload, FiVolume2 } from "react-icons/fi";
import axiosInstance from "../../services/axiosInstance";
import { previewSound, setCustomSounds, stopPreviewSound } from "../../utils/sound";

const SLOTS = [
  {
    key: "system",
    urlField: "systemSoundUrl",
    nameField: "systemSoundName",
    label: "Website & Task Notifications",
    hint: "Tasks, shoots, client calls & system alerts",
    defaultLabel: "Default Chime",
  },
  {
    key: "message",
    urlField: "messageSoundUrl",
    nameField: "messageSoundName",
    label: "Chat & Message Ringtone",
    hint: "Direct messages & group chat notifications",
    defaultLabel: "Default Notification",
  },
  {
    key: "water",
    urlField: "waterSoundUrl",
    nameField: "waterSoundName",
    label: "Water Break Reminder",
    hint: "Water reminder popup ringtone",
    defaultLabel: "Default Water Reminder",
  },
];

const NotificationSoundsCard = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [playingId, setPlayingId] = useState(null);

  const [sounds, setSounds] = useState({
    systemSoundUrl: "",
    systemSoundName: "Default Chime",
    messageSoundUrl: "",
    messageSoundName: "Default Notification",
    waterSoundUrl: "",
    waterSoundName: "Default Water Reminder",
    customLibrary: [],
  });

  const [uploadName, setUploadName] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTarget, setUploadTarget] = useState("system");
  const fileInputRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    axiosInstance
      .get("/settings/notification-sounds")
      .then((res) => {
        if (mounted && res.data?.success && res.data?.data) {
          setSounds(res.data.data);
          setCustomSounds(res.data.data);
        }
      })
      .catch((err) => console.error("Failed to fetch notification sounds:", err))
      .finally(() => mounted && setLoading(false));

    return () => {
      mounted = false;
      stopPreviewSound();
    };
  }, []);

  const togglePreview = (id, url, fallbackType = "system") => {
    if (playingId === id) {
      stopPreviewSound();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    previewSound(url, fallbackType, () => {
      setPlayingId((cur) => (cur === id ? null : cur));
    });
  };

  const handleSelectSlot = (slot, url) => {
    const match = sounds.customLibrary.find((item) => item.url === url);
    setSounds((prev) => ({
      ...prev,
      [slot.urlField]: url,
      [slot.nameField]: match ? match.name : slot.defaultLabel,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await axiosInstance.put("/settings/notification-sounds", {
        systemSoundUrl: sounds.systemSoundUrl,
        systemSoundName: sounds.systemSoundName,
        messageSoundUrl: sounds.messageSoundUrl,
        messageSoundName: sounds.messageSoundName,
        waterSoundUrl: sounds.waterSoundUrl,
        waterSoundName: sounds.waterSoundName,
      });
      if (res.data?.success && res.data?.data) {
        setSounds(res.data.data);
        setCustomSounds(res.data.data);
        toast.success("Website notification sounds saved!");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save notification sounds");
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error("Please choose an audio file (.mp3, .wav, .ogg, .m4a)");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("audio", uploadFile);
      if (uploadName.trim()) fd.append("name", uploadName.trim());
      if (uploadTarget) fd.append("target", uploadTarget);

      const res = await axiosInstance.post("/settings/notification-sounds/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.success && res.data?.data) {
        setSounds(res.data.data);
        setCustomSounds(res.data.data);
        setUploadName("");
        setUploadFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        toast.success(
          uploadTarget
            ? "Music uploaded & applied to website notifications!"
            : "Music added to library!"
        );
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Audio upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item) => {
    if (playingId === item._id) {
      stopPreviewSound();
      setPlayingId(null);
    }
    try {
      const res = await axiosInstance.delete(`/settings/notification-sounds/library/${item._id}`);
      if (res.data?.success && res.data?.data) {
        setSounds(res.data.data);
        setCustomSounds(res.data.data);
        toast.success("Sound removed");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete sound");
    }
  };

  return (
    <div className="theme-bg-card border theme-border rounded-2xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4 border-b theme-border pb-3 gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <FiMusic className="text-indigo-500 dark:text-indigo-400 text-lg shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary uppercase tracking-wider truncate">
              Notification Sounds & Ringtones
            </h3>
            <p className="text-[11px] theme-text-secondary">
              Upload your own music/ringtone and set it as the live website notification sound (Admin & Operation Manager).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loading}
          className="shrink-0 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-[11px] tracking-wide shadow-md shadow-emerald-500/10 transition-all cursor-pointer disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Sounds"}
        </button>
      </div>

      {loading ? (
        <div className="text-xs theme-text-secondary py-4">Loading sound settings...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* LEFT: Active Website Sound Slots */}
          <div className="space-y-3">
            <div className="text-[10px] font-black uppercase tracking-wider theme-text-secondary">
              Active Website Sounds
            </div>
            {SLOTS.map((slot) => {
              const currentUrl = sounds[slot.urlField] || "";
              const isPlaying = playingId === `slot-${slot.key}`;
              return (
                <div
                  key={slot.key}
                  className="rounded-xl border theme-border p-3 bg-slate-50/60 dark:bg-white/[0.02] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold theme-text-primary flex items-center gap-1.5">
                        <FiVolume2 size={13} className="text-indigo-500" />
                        {slot.label}
                      </div>
                      <div className="text-[11px] theme-text-secondary">{slot.hint}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePreview(`slot-${slot.key}`, currentUrl, slot.key)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        isPlaying
                          ? "bg-rose-500 text-white border-rose-500"
                          : "theme-bg-card theme-border theme-text-primary hover:border-indigo-400"
                      }`}
                    >
                      {isPlaying ? <FiSquare size={11} /> : <FiPlay size={11} />}
                      {isPlaying ? "Stop" : "Test"}
                    </button>
                  </div>

                  <select
                    value={currentUrl}
                    onChange={(e) => handleSelectSlot(slot, e.target.value)}
                    className="w-full bg-white dark:bg-[#111111] border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-semibold theme-text-primary focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="">{slot.defaultLabel} (Built-in)</option>
                    {sounds.customLibrary.map((item) => (
                      <option key={item._id || item.url} value={item.url}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          {/* RIGHT: Upload Own Music & Library */}
          <div className="space-y-4">
            <form
              onSubmit={handleUpload}
              className="rounded-xl border theme-border p-3.5 bg-slate-50/60 dark:bg-white/[0.02] space-y-3"
            >
              <div className="text-[10px] font-black uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
                <FiUpload size={12} className="text-emerald-500" />
                Add Own Music / Notification Sound
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Sound name (e.g. Office Chime)"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  maxLength={60}
                  className="w-full bg-white dark:bg-[#111111] border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-semibold theme-text-primary focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <select
                  value={uploadTarget}
                  onChange={(e) => setUploadTarget(e.target.value)}
                  className="w-full bg-white dark:bg-[#111111] border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-semibold theme-text-primary focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="system">Apply to Website & Task Notifications</option>
                  <option value="message">Apply to Chat & Message Ringtone</option>
                  <option value="water">Apply to Water Break Reminder</option>
                  <option value="">Add to Library Only</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="flex-1 min-w-0 text-xs theme-text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 dark:file:bg-indigo-500/20 dark:file:text-indigo-300 hover:file:bg-indigo-100 cursor-pointer"
                />
                <button
                  type="submit"
                  disabled={uploading || !uploadFile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  <FiUpload size={12} />
                  {uploading ? "Uploading..." : "Upload & Save"}
                </button>
              </div>
              <p className="text-[10px] theme-text-secondary">
                Supports MP3, WAV, OGG, M4A, AAC (max 10 MB).
              </p>
            </form>

            <div className="space-y-2">
              <div className="text-[10px] font-black uppercase tracking-wider theme-text-secondary">
                Uploaded Custom Sounds ({sounds.customLibrary.length})
              </div>
              {sounds.customLibrary.length === 0 ? (
                <div className="rounded-xl border border-dashed theme-border p-4 text-center text-xs theme-text-secondary">
                  No custom music uploaded yet. Upload an audio file above to get started.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200/70 dark:divide-white/10 rounded-xl border theme-border overflow-hidden max-h-52 overflow-y-auto">
                  {sounds.customLibrary.map((item) => {
                    const isPlaying = playingId === item._id;
                    return (
                      <li
                        key={item._id || item.url}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs bg-white dark:bg-[#161616]"
                      >
                        <span className="font-semibold theme-text-primary truncate">{item.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePreview(item._id, item.url, "system")}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isPlaying
                                ? "bg-rose-500 text-white border-rose-500"
                                : "theme-border theme-text-secondary hover:theme-text-primary"
                            }`}
                            title={isPlaying ? "Stop" : "Play"}
                          >
                            {isPlaying ? <FiSquare size={11} /> : <FiPlay size={11} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded-lg border theme-border text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Delete"
                          >
                            <FiTrash2 size={11} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationSoundsCard;
