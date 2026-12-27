import React, { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiPlay, FiSquare, FiTrash2, FiUpload } from "react-icons/fi";
import axiosInstance from "../../services/axiosInstance";
import { previewSound, setCustomSounds, stopPreviewSound } from "../../utils/sound";
import { Button, Row, Section } from "./ui";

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
    <Section
      title="Notification sounds"
      description="The sounds everyone in your company hears."
      action={
        <Button variant="primary" onClick={handleSave} disabled={saving || loading}>
          {saving ? "Saving..." : "Save sounds"}
        </Button>
      }
    >
      {loading ? (
        <p className="px-5 py-6 text-xs theme-text-secondary">Loading sound settings...</p>
      ) : (
        <>
          {SLOTS.map((slot) => {
            const currentUrl = sounds[slot.urlField] || "";
            const isPlaying = playingId === `slot-${slot.key}`;
            return (
              <Row key={slot.key} label={slot.label} hint={slot.hint}>
                <select
                  aria-label={slot.label}
                  value={currentUrl}
                  onChange={(e) => handleSelectSlot(slot, e.target.value)}
                  className="app-field h-9 w-64 max-w-full text-xs font-semibold"
                >
                  <option value="">{slot.defaultLabel} (Built-in)</option>
                  {sounds.customLibrary.map((item) => (
                    <option key={item._id || item.url} value={item.url}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <Button onClick={() => togglePreview(`slot-${slot.key}`, currentUrl, slot.key)}>
                  {isPlaying ? <FiSquare size={11} /> : <FiPlay size={11} />}
                  {isPlaying ? "Stop" : "Test"}
                </Button>
              </Row>
            );
          })}

          <form onSubmit={handleUpload} className="px-5 py-4 space-y-3">
            <div>
              <p className="text-[13px] font-bold">Add your own sound</p>
              <p className="text-[11.5px] theme-text-secondary mt-0.5">MP3, WAV, OGG, M4A or AAC, up to 10 MB.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                aria-label="Sound name"
                placeholder="Sound name (e.g. Office Chime)"
                value={uploadName}
                onChange={(e) => setUploadName(e.target.value)}
                maxLength={60}
                className="app-field h-9 w-full text-xs font-semibold"
              />
              <select
                aria-label="Use it for"
                value={uploadTarget}
                onChange={(e) => setUploadTarget(e.target.value)}
                className="app-field h-9 w-full text-xs font-semibold"
              >
                <option value="system">Use for website and task notifications</option>
                <option value="message">Use for chat and messages</option>
                <option value="water">Use for the water reminder</option>
                <option value="">Add to the library only</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                aria-label="Audio file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="flex-1 min-w-0 bg-transparent! px-0! text-xs theme-text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 cursor-pointer"
              />
              <Button type="submit" variant="primary" disabled={uploading || !uploadFile}>
                <FiUpload size={12} />
                {uploading ? "Uploading..." : "Upload & save"}
              </Button>
            </div>
          </form>

          <div className="px-5 py-4 space-y-2">
            <p className="text-[13px] font-bold">Your sounds ({sounds.customLibrary.length})</p>
            {sounds.customLibrary.length === 0 ? (
              <p className="text-[11.5px] theme-text-secondary">Nothing uploaded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border theme-border max-h-52 overflow-y-auto">
                {sounds.customLibrary.map((item) => {
                  const isPlaying = playingId === item._id;
                  return (
                    <li key={item._id || item.url} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="font-semibold truncate">{item.name}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePreview(item._id, item.url, "system")}
                          className="p-1.5 rounded-lg border theme-border theme-text-secondary cursor-pointer"
                          title={isPlaying ? "Stop" : "Play"}
                          aria-label={`${isPlaying ? "Stop" : "Play"} ${item.name}`}
                        >
                          {isPlaying ? <FiSquare size={11} /> : <FiPlay size={11} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-lg border theme-border text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                          aria-label={`Delete ${item.name}`}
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
        </>
      )}
    </Section>
  );
};

export default NotificationSoundsCard;
