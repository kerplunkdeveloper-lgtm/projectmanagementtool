import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  LuCalendarClock,
  LuClipboardCheck,
  LuInfo,
  LuArrowRight,
  LuPlus,
  LuTrash2,
  LuWandSparkles,
  LuTriangleAlert,
  LuLink,
} from "react-icons/lu";
import { CONFIRMATION_TONES, RESCHEDULE_REASONS } from "../shootConfig";
import {
  apiError,
  fmtDate,
  fmtTime,
  idOf,
  isHttpUrl,
  isKey,
  memberIds,
  minutesOf,
  shootCode,
  shootKey,
  shootTitle,
  timeRange,
  to24,
} from "../shootUtils";
import { shootApi } from "../shootApi";
import { useDebouncedValue } from "../shootHooks";
import { AvailabilityBadge } from "./ScheduleDrawer";
import { Avatar, Banner, ChoiceGroup, Field, Modal, Segmented, Spinner, Switch } from "./ui";

/* Reschedule -------------------------------------------------------------- */

export function RescheduleModal({ shoot, users, initial, onClose, onDone }) {
  const [form, setForm] = useState(() => ({
    date: initial?.date || shootKey(shoot),
    callTime: initial?.callTime !== undefined ? initial.callTime : to24(shoot.schedule?.callTime),
    startTime: initial?.startTime || to24(shoot.schedule?.startTime),
    endTime: initial?.endTime !== undefined ? initial.endTime : to24(shoot.schedule?.endTime),
    reasonCategory: "Client request",
    requestedBy: "Client",
    clientReconfirmation: "Pending",
    reason: "",
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState(null);
  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const members = memberIds(shoot);
  const usersById = new Map(users.map((user) => [idOf(user), user]));
  const queryKey =
    isKey(form.date) && form.startTime && members.length
      ? JSON.stringify({
          date: form.date,
          callTime: form.callTime,
          startTime: form.startTime,
          endTime: form.endTime,
          location: shoot.location || "",
          users: members.join(","),
          exclude: shoot._id,
        })
      : "";
  const debouncedKey = useDebouncedValue(queryKey, 450);
  useEffect(() => {
    if (!debouncedKey) return undefined;
    let active = true;
    shootApi
      .availability(JSON.parse(debouncedKey))
      .then((data) => active && setAvailability({ key: debouncedKey, data }))
      .catch(() => active && setAvailability({ key: debouncedKey, data: null }));
    return () => {
      active = false;
    };
  }, [debouncedKey]);
  const availabilityData = availability && availability.key === queryKey ? availability.data : null;
  const checking = Boolean(queryKey) && (!availability || availability.key !== queryKey);

  const unchanged =
    form.date === shootKey(shoot) &&
    form.startTime === to24(shoot.schedule?.startTime) &&
    form.endTime === to24(shoot.schedule?.endTime) &&
    form.callTime === to24(shoot.schedule?.callTime);

  const submit = async () => {
    const found = {};
    if (!isKey(form.date)) found.date = "Pick the new date";
    if (!form.startTime) found.startTime = "Pick a start time";
    const start = minutesOf(form.startTime);
    const end = minutesOf(form.endTime);
    const call = minutesOf(form.callTime);
    if (start !== null && end !== null && end <= start) found.endTime = "End must be after start";
    if (start !== null && call !== null && call > start) found.callTime = "Call time must be before start";
    if (form.reason.trim().length < 3) found.reason = "Explain why the shoot is moving";
    setErrors(found);
    const first = Object.values(found)[0];
    if (first) return toast.error(first);
    if (unchanged) return toast.error("Choose a different date or time");

    setSaving(true);
    try {
      const result = await shootApi.reschedule(shoot._id, {
        schedule: { shootDate: form.date, callTime: form.callTime, startTime: form.startTime, endTime: form.endTime },
        reason: form.reason.trim(),
        reasonCategory: form.reasonCategory,
        requestedBy: form.requestedBy,
        clientReconfirmation: form.clientReconfirmation,
      });
      toast.success("Shoot rescheduled — the team has been notified");
      const clashes = Object.entries(result.availability?.users || {}).filter(([, entry]) =>
        ["conflict", "tight"].includes(entry.status),
      );
      if (clashes.length) {
        toast(`Heads up: ${clashes.map(([id]) => usersById.get(id)?.name || "A team member").join(", ")} ${clashes.length === 1 ? "has" : "have"} a clash on the new slot`, {
          icon: "⚠️",
          duration: 6000,
        });
      }
      onDone?.(result.data);
    } catch (error) {
      toast.error(apiError(error, "Could not reschedule the shoot"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title="Reschedule shoot"
      subtitle={
        initial?.date && initial.date !== shootKey(shoot)
          ? `${shootCode(shoot)} · Moving ${fmtDate(shootKey(shoot), { weekday: true })} → ${fmtDate(initial.date, { weekday: true })}`
          : `${shootCode(shoot)} · ${shootTitle(shoot)} — same shoot ID, history is kept`
      }
      icon={LuCalendarClock}
      tone="#f97316"
      width="38rem"
      footer={
        <>
          <button type="button" className="sc-btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="sc-btn sc-btn-primary" onClick={submit} disabled={saving}>
            {saving && <Spinner />}
            Reschedule
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="sc-panel flex flex-wrap items-center gap-3 p-3">
          <div className="min-w-0">
            <p className="sc-eyebrow">Current</p>
            <p className="sc-subtle text-[0.8125rem] font-semibold line-through">
              {fmtDate(shootKey(shoot), { weekday: true })} · {timeRange(shoot.schedule) || "—"}
            </p>
          </div>
          <LuArrowRight className="h-4 w-4 sc-muted" />
          <div className="min-w-0">
            <p className="sc-eyebrow">New</p>
            <p className="sc-strong text-[0.8125rem] font-semibold">
              {isKey(form.date) ? fmtDate(form.date, { weekday: true }) : "—"} ·{" "}
              {[fmtTime(form.startTime), fmtTime(form.endTime)].filter(Boolean).join(" – ") || "—"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="New date" required error={errors.date} className="col-span-2 sm:col-span-1">
            <input type="date" className={`sc-input ${errors.date ? "is-invalid" : ""}`} value={form.date} onChange={(event) => set("date", event.target.value)} />
          </Field>
          <Field label="Call time" error={errors.callTime}>
            <input type="time" className="sc-input" value={form.callTime} onChange={(event) => set("callTime", event.target.value)} />
          </Field>
          <Field label="Start" required error={errors.startTime}>
            <input type="time" className={`sc-input ${errors.startTime ? "is-invalid" : ""}`} value={form.startTime} onChange={(event) => set("startTime", event.target.value)} />
          </Field>
          <Field label="End" error={errors.endTime}>
            <input type="time" className={`sc-input ${errors.endTime ? "is-invalid" : ""}`} value={form.endTime} onChange={(event) => set("endTime", event.target.value)} />
          </Field>
        </div>

        <Field label="Reason">
          <ChoiceGroup options={RESCHEDULE_REASONS} value={form.reasonCategory} onChange={(value) => set("reasonCategory", value)} />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Requested by" help="Client-requested changes never count against the production team.">
            <Segmented
              options={[
                { value: "Client", label: "Client" },
                { value: "Internal", label: "Internal" },
              ]}
              value={form.requestedBy}
              onChange={(value) => set("requestedBy", value)}
            />
          </Field>
          <Field label="Client reconfirmation">
            <ChoiceGroup
              options={[
                { value: "Pending", label: "Pending", tone: CONFIRMATION_TONES.Pending },
                { value: "Confirmed", label: "Confirmed", tone: CONFIRMATION_TONES.Confirmed },
              ]}
              value={form.clientReconfirmation}
              onChange={(value) => set("clientReconfirmation", value)}
            />
          </Field>
        </div>

        <Field label="Details" required error={errors.reason}>
          <textarea
            className={`sc-textarea ${errors.reason ? "is-invalid" : ""}`}
            rows={3}
            maxLength={1000}
            value={form.reason}
            placeholder="What changed and who asked for it?"
            onChange={(event) => set("reason", event.target.value)}
          />
        </Field>

        {members.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="sc-label flex-1" style={{ margin: 0 }}>
                Team availability on the new slot
              </span>
              {checking && <Spinner className="h-3.5 w-3.5 sc-muted" />}
            </div>
            <div className="sc-panel sc-list">
              {members.map((id) => {
                const user = usersById.get(id) || [shoot.smm, shoot.assignedTo, ...(shoot.crew || []).map((entry) => entry.user)].find((item) => idOf(item) === id);
                return (
                  <div key={id} className="sc-list-row">
                    <Avatar user={user} size={1.625} />
                    <span className="sc-person-name sc-truncate flex-1">{user?.name || "Team member"}</span>
                    <AvailabilityBadge entry={availabilityData ? availabilityData.users?.[id] || { status: "free", conflicts: [] } : null} loading={checking} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <Banner tone="#0ea5e9" icon={LuInfo}>
          Everyone on the team is notified and asked to confirm their availability again.
        </Banner>
      </div>
    </Modal>
  );
}

/* Completion report ------------------------------------------------------- */

const countValue = (value) => (value === "" || value === null || value === undefined ? "" : String(value));

function CountField({ label, value, onChange, error, help }) {
  return (
    <Field label={label} error={error} help={help}>
      <input
        type="number"
        min="0"
        inputMode="numeric"
        className={`sc-input ${error ? "is-invalid" : ""}`}
        value={value}
        placeholder="0"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function AssetRows({ rows, onChange, withQuantity, namePlaceholder, addLabel }) {
  const update = (index, key, value) => onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)));
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, index) => (
        <div key={index} className="grid grid-cols-12 gap-2 items-start">
          <input
            className="sc-input sc-input-sm col-span-12 sm:col-span-5"
            value={row.name}
            placeholder={namePlaceholder}
            maxLength={160}
            onChange={(event) => update(index, "name", event.target.value)}
            aria-label="Asset name"
          />
          {withQuantity && (
            <input
              type="number"
              min="1"
              className="sc-input sc-input-sm col-span-4 sm:col-span-2"
              value={row.quantity}
              placeholder="Qty"
              onChange={(event) => update(index, "quantity", event.target.value)}
              aria-label="Photo count"
            />
          )}
          <input
            className={`sc-input sc-input-sm ${withQuantity ? "col-span-6 sm:col-span-4" : "col-span-10 sm:col-span-6"}`}
            value={row.link}
            placeholder="https:// link (optional)"
            inputMode="url"
            onChange={(event) => update(index, "link", event.target.value)}
            aria-label="Link"
          />
          <button
            type="button"
            className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm col-span-2 sm:col-span-1 justify-self-end"
            onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
            aria-label="Remove row"
          >
            <LuTrash2 />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="sc-btn sc-btn-ghost sc-btn-sm self-start"
        onClick={() => onChange([...rows, withQuantity ? { name: "", quantity: "", link: "" } : { name: "", link: "" }])}
      >
        <LuPlus />
        {addLabel}
      </button>
    </div>
  );
}

export function CompletionReportModal({ shoot, onClose, onDone }) {
  const existing = shoot.completionReport?.submittedAt ? shoot.completionReport : null;
  const [form, setForm] = useState(() => ({
    actualStart: to24(existing?.actualStart || shoot.schedule?.startTime),
    actualEnd: to24(existing?.actualEnd || shoot.schedule?.endTime),
    plannedReelConcepts: countValue(existing ? existing.plannedReelConcepts : shoot.plannedReels || ""),
    capturedReelConcepts: countValue(existing?.capturedReelConcepts ?? ""),
    usableReelConcepts: countValue(existing?.usableReelConcepts ?? ""),
    totalPhotos: countValue(existing?.totalPhotos ?? ""),
    usablePhotos: countValue(existing?.usablePhotos ?? ""),
    rawClips: countValue(existing?.rawClips ?? ""),
    rawFootageLink: existing?.rawFootageLink || "",
    photoFolderLink: existing?.photoFolderLink || "",
    backupConfirmed: Boolean(existing?.backupConfirmed),
    missingShots: existing?.missingShots || "",
    reshootRequired: Boolean(existing?.reshootRequired),
    reshootReason: existing?.reshootReason || "",
    notes: existing?.notes || "",
  }));
  const [assets, setAssets] = useState({ reelConcepts: [], photos: [], photoSets: [] });
  const [assetTab, setAssetTab] = useState("reelConcepts");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const num = (value) => (value === "" ? 0 : Number(value));

  const generateReelRows = () => {
    const target = num(form.usableReelConcepts);
    const existingRows = assets.reelConcepts.length;
    if (target <= existingRows) return toast("Rows already match the usable reel count");
    const base = shoot.title || shoot.client?.companyName || "Reel";
    const extra = Array.from({ length: Math.min(target - existingRows, 100) }, (_, index) => ({
      name: `${base} – reel concept ${existingRows + index + 1}`,
      link: "",
    }));
    setAssets((current) => ({ ...current, reelConcepts: [...current.reelConcepts, ...extra] }));
    setAssetTab("reelConcepts");
  };

  const submit = async () => {
    const found = {};
    const counts = ["plannedReelConcepts", "capturedReelConcepts", "usableReelConcepts", "totalPhotos", "usablePhotos", "rawClips"];
    counts.forEach((key) => {
      if (form[key] !== "" && !/^\d+$/.test(String(form[key]))) found[key] = "Whole number";
    });
    if (!form.actualStart) found.actualStart = "Add the actual start time";
    if (!form.actualEnd) found.actualEnd = "Add the actual end time";
    if (form.actualStart && form.actualEnd && minutesOf(form.actualEnd) <= minutesOf(form.actualStart)) {
      found.actualEnd = "End must be after start";
    }
    if (num(form.usableReelConcepts) > num(form.capturedReelConcepts)) found.usableReelConcepts = "Cannot exceed captured";
    if (num(form.usablePhotos) > num(form.totalPhotos)) found.usablePhotos = "Cannot exceed total";
    if (form.rawFootageLink && !isHttpUrl(form.rawFootageLink)) found.rawFootageLink = "Use a https:// link";
    if (form.photoFolderLink && !isHttpUrl(form.photoFolderLink)) found.photoFolderLink = "Use a https:// link";
    if ((num(form.capturedReelConcepts) > 0 || num(form.rawClips) > 0) && !form.rawFootageLink.trim()) {
      found.rawFootageLink = "Add the raw footage folder link";
    }
    if (num(form.totalPhotos) > 0 && !form.photoFolderLink.trim()) found.photoFolderLink = "Add the photography folder link";
    if (!form.backupConfirmed) found.backupConfirmed = "Confirm the backup before submitting";
    if (form.reshootRequired && !form.reshootReason.trim() && !form.missingShots.trim()) found.reshootReason = "Describe what has to be reshot";
    const badLink = [...assets.reelConcepts, ...assets.photos, ...assets.photoSets].find((row) => row.name.trim() && row.link.trim() && !isHttpUrl(row.link));
    if (badLink) found.assets = `"${badLink.name}" has an invalid link`;
    const badSet = assets.photoSets.find((row) => row.name.trim() && !(Number(row.quantity) >= 1));
    if (badSet) found.assets = `Photo set "${badSet.name}" needs a photo count`;
    setErrors(found);
    const first = Object.values(found)[0];
    if (first) return toast.error(first);

    const clean = (rows, withQuantity) =>
      rows
        .filter((row) => row.name.trim())
        .map((row) => ({ name: row.name.trim(), link: row.link.trim(), ...(withQuantity ? { quantity: Number(row.quantity) } : {}) }));

    setSaving(true);
    try {
      const result = await shootApi.submitReport(shoot._id, {
        ...form,
        ...Object.fromEntries(counts.map((key) => [key, form[key] === "" ? (key === "plannedReelConcepts" ? undefined : 0) : Number(form[key])])),
        rawFootageLink: form.rawFootageLink.trim(),
        photoFolderLink: form.photoFolderLink.trim(),
        reelConcepts: clean(assets.reelConcepts),
        photos: clean(assets.photos),
        photoSets: clean(assets.photoSets, true),
      });
      const registered = result.registeredAssets || 0;
      toast.success(
        `${existing ? "Report updated" : "Completion report submitted"}${registered ? ` · ${registered} asset${registered === 1 ? "" : "s"} added to inventory` : ""}`,
      );
      onDone?.(result.data);
    } catch (error) {
      toast.error(apiError(error, "Could not submit the report"));
    } finally {
      setSaving(false);
    }
  };

  const assetCounts = {
    reelConcepts: assets.reelConcepts.filter((row) => row.name.trim()).length,
    photos: assets.photos.filter((row) => row.name.trim()).length,
    photoSets: assets.photoSets.filter((row) => row.name.trim()).length,
  };

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title={existing ? "Update completion report" : "Shoot completion report"}
      subtitle={`${shootCode(shoot)} · ${shootTitle(shoot)} · ${fmtDate(shootKey(shoot), { weekday: true })}`}
      icon={LuClipboardCheck}
      tone="#10b981"
      width="44rem"
      footer={
        <>
          <button type="button" className="sc-btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="sc-btn sc-btn-primary" onClick={submit} disabled={saving}>
            {saving && <Spinner />}
            {existing ? "Update report" : "Submit report"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Banner tone="#6366f1" icon={LuInfo}>
          Count <strong>reel concepts</strong>, not clips. Twenty raw clips are not twenty reels — log extra footage under{" "}
          <strong>Raw / B-roll clips</strong>.
        </Banner>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Actual start" required error={errors.actualStart}>
            <input type="time" className={`sc-input ${errors.actualStart ? "is-invalid" : ""}`} value={form.actualStart} onChange={(event) => set("actualStart", event.target.value)} />
          </Field>
          <Field label="Actual end" required error={errors.actualEnd}>
            <input type="time" className={`sc-input ${errors.actualEnd ? "is-invalid" : ""}`} value={form.actualEnd} onChange={(event) => set("actualEnd", event.target.value)} />
          </Field>
        </div>

        <div className="flex flex-col gap-2">
          <p className="sc-section-title">Reel concepts</p>
          <div className="grid grid-cols-3 gap-3">
            <CountField label="Planned" value={form.plannedReelConcepts} onChange={(value) => set("plannedReelConcepts", value)} error={errors.plannedReelConcepts} />
            <CountField label="Captured" value={form.capturedReelConcepts} onChange={(value) => set("capturedReelConcepts", value)} error={errors.capturedReelConcepts} />
            <CountField label="Usable" value={form.usableReelConcepts} onChange={(value) => set("usableReelConcepts", value)} error={errors.usableReelConcepts} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <CountField label="Total photos" value={form.totalPhotos} onChange={(value) => set("totalPhotos", value)} error={errors.totalPhotos} />
          <CountField label="Usable photos" value={form.usablePhotos} onChange={(value) => set("usablePhotos", value)} error={errors.usablePhotos} />
          <CountField label="Raw / B-roll clips" value={form.rawClips} onChange={(value) => set("rawClips", value)} error={errors.rawClips} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Raw footage folder" error={errors.rawFootageLink} help="Google Drive or another storage link">
            <label className="sc-input-wrap">
              <LuLink />
              <input className={`sc-input ${errors.rawFootageLink ? "is-invalid" : ""}`} value={form.rawFootageLink} inputMode="url" placeholder="https://drive.google.com/…" onChange={(event) => set("rawFootageLink", event.target.value)} />
            </label>
          </Field>
          <Field label="Photography folder" error={errors.photoFolderLink}>
            <label className="sc-input-wrap">
              <LuLink />
              <input className={`sc-input ${errors.photoFolderLink ? "is-invalid" : ""}`} value={form.photoFolderLink} inputMode="url" placeholder="https://drive.google.com/…" onChange={(event) => set("photoFolderLink", event.target.value)} />
            </label>
          </Field>
        </div>

        <label className={`sc-panel flex items-start gap-3 p-3 cursor-pointer ${errors.backupConfirmed ? "is-invalid" : ""}`} style={errors.backupConfirmed ? { borderColor: "var(--s-danger)" } : undefined}>
          <input type="checkbox" className="sc-check mt-0.5" checked={form.backupConfirmed} onChange={(event) => set("backupConfirmed", event.target.checked)} />
          <span>
            <span className="block sc-strong text-[0.8125rem] font-semibold">All footage is backed up</span>
            <span className="block sc-subtle text-[0.75rem]">Required — confirm the cards were copied to agency storage.</span>
          </span>
        </label>

        <Field label="Missing or pending shots">
          <textarea className="sc-textarea" rows={2} value={form.missingShots} maxLength={2000} placeholder="Anything from the brief that could not be captured" onChange={(event) => set("missingShots", event.target.value)} />
        </Field>

        <div className="sc-panel p-3 flex flex-col gap-3">
          <Switch
            checked={form.reshootRequired}
            onChange={(value) => set("reshootRequired", value)}
            label="Reshoot required"
            description="Moves the shoot to Reshoot Required and alerts the SMM."
          />
          {form.reshootRequired && (
            <Field error={errors.reshootReason}>
              <textarea className={`sc-textarea ${errors.reshootReason ? "is-invalid" : ""}`} rows={2} value={form.reshootReason} maxLength={1000} placeholder="What has to be reshot and why?" onChange={(event) => set("reshootReason", event.target.value)} />
            </Field>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="sc-section-title">Register media <span className="sc-muted font-medium">(optional)</span></p>
              <p className="sc-help">Selected items are added to the client's media inventory as Available.</p>
            </div>
            <button type="button" className="sc-btn sc-btn-soft sc-btn-sm" onClick={generateReelRows} disabled={!num(form.usableReelConcepts)}>
              <LuWandSparkles />
              Rows from usable count
            </button>
          </div>
          <Segmented
            size="sm"
            value={assetTab}
            onChange={setAssetTab}
            options={[
              { value: "reelConcepts", label: `Reel concepts${assetCounts.reelConcepts ? ` · ${assetCounts.reelConcepts}` : ""}` },
              { value: "photos", label: `Photos${assetCounts.photos ? ` · ${assetCounts.photos}` : ""}` },
              { value: "photoSets", label: `Photo sets${assetCounts.photoSets ? ` · ${assetCounts.photoSets}` : ""}` },
            ]}
          />
          {assetTab === "reelConcepts" && (
            <AssetRows rows={assets.reelConcepts} onChange={(rows) => setAssets((current) => ({ ...current, reelConcepts: rows }))} namePlaceholder="Reel concept name" addLabel="Add reel concept" />
          )}
          {assetTab === "photos" && (
            <AssetRows rows={assets.photos} onChange={(rows) => setAssets((current) => ({ ...current, photos: rows }))} namePlaceholder="Photo name or file" addLabel="Add photograph" />
          )}
          {assetTab === "photoSets" && (
            <AssetRows rows={assets.photoSets} onChange={(rows) => setAssets((current) => ({ ...current, photoSets: rows }))} withQuantity namePlaceholder="Set name, e.g. Menu flat-lays" addLabel="Add photo set" />
          )}
          {errors.assets && (
            <p className="sc-field-error flex items-center gap-1">
              <LuTriangleAlert className="h-3.5 w-3.5" />
              {errors.assets}
            </p>
          )}
        </div>

        <Field label="Additional notes">
          <textarea className="sc-textarea" rows={2} value={form.notes} maxLength={2000} placeholder="Anything the editors should know" onChange={(event) => set("notes", event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/* Reason prompt (cancel / postpone / corrections) ------------------------- */

export function ReasonDialog({ title, subtitle, label = "Reason", required = false, confirmLabel = "Confirm", danger, icon, tone, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (required && reason.trim().length < 3) return toast.error("Add a short reason");
    setBusy(true);
    try {
      await onConfirm(reason.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={title}
      subtitle={subtitle}
      icon={icon}
      tone={tone}
      width="30rem"
      footer={
        <>
          <button type="button" className="sc-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`sc-btn ${danger ? "sc-btn-danger-solid" : "sc-btn-primary"}`} onClick={submit} disabled={busy}>
            {busy && <Spinner />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <Field label={label} required={required}>
        <textarea className="sc-textarea" rows={3} autoFocus value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </Modal>
  );
}
