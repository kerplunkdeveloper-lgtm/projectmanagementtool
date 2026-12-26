import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  LuBuilding2,
  LuCalendarClock,
  LuMapPin,
  LuUsers,
  LuBadgeCheck,
  LuClapperboard,
  LuBeer,
  LuFileText,
  LuTrash2,
  LuUserPlus,
  LuExternalLink,
  LuTriangleAlert,
  LuInfo,
  LuLink,
} from "react-icons/lu";
import {
  AVAILABILITY_META,
  COMPLETED_STATUSES,
  CONFIRMATION_TONES,
  CREW_ROLES,
  CREW_ROLE_LABELS,
  SHOOT_TYPES,
  SHOOT_TYPE_ICONS,
} from "../shootConfig";
import {
  apiError,
  fmtDate,
  fmtTime,
  idOf,
  isActiveUser,
  isCinematographer,
  isHttpUrl,
  isKey,
  isProductionUser,
  isSmmCandidate,
  minutesOf,
  personSubtitle,
  shootCode,
  shootKey,
  smmForClient,
  timeRange,
  to24,
  todayKey,
  addDays,
  parseKey,
} from "../shootUtils";

const MAX_SERIES_DAYS = 14;

// Dates from `from` to `to` (inclusive), optionally skipping Sundays.
const seriesDates = (from, to, skipSundays) => {
  if (!isKey(from) || !isKey(to) || to < from) return [];
  const dates = [];
  let cursor = from;
  while (cursor <= to && dates.length <= MAX_SERIES_DAYS) {
    if (!(skipSundays && parseKey(cursor).getDay() === 0)) dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
};
import { shootApi } from "../shootApi";
import { useDebouncedValue } from "../shootHooks";
import { Avatar, Banner, ChoiceGroup, Combobox, Drawer, DrawerHeader, Field, Pill, Spinner } from "./ui";

const userOption = (user, group, entry = null) => ({
  value: idOf(user),
  label: user.name || "Unnamed",
  sub: personSubtitle(user),
  user,
  group,
  badge: entry ? <AvailabilityBadge entry={entry} /> : undefined,
  keywords: `${user.department || ""} ${user.designation || ""} ${entry?.status || ""}`,
});

const AVAILABILITY_RANK = { free: 0, busy: 1, tight: 2, conflict: 3 };
const byAvailability = (entryFor) => (a, b) => {
  const sa = entryFor(idOf(a))?.status || "free";
  const sb = entryFor(idOf(b))?.status || "free";
  return (AVAILABILITY_RANK[sa] ?? 0) - (AVAILABILITY_RANK[sb] ?? 0);
};

const buildInitial = (mode, shoot, initial, clients, users) => {
  if (mode === "edit" && shoot) {
    return {
      client: idOf(shoot.client),
      title: shoot.title || "",
      shootType: shoot.shootType || "DSLR",
      pubShoot: !!shoot.pubShoot,
      priority: shoot.priority === "High" ? "High" : "Low",
      date: shootKey(shoot),
      multiDay: false,
      endDate: "",
      skipSundays: false,
      callTime: to24(shoot.schedule?.callTime),
      startTime: to24(shoot.schedule?.startTime),
      endTime: to24(shoot.schedule?.endTime),
      location: shoot.location || "",
      mapsLink: shoot.mapsLink || "",
      smm: idOf(shoot.smm),
      assignedTo: shoot.leadFreelancer ? "" : idOf(shoot.assignedTo),
      leadFreelancer: idOf(shoot.leadFreelancer),
      crew: (shoot.crew || []).map((entry) => ({ user: idOf(entry.user), role: entry.role || "Supporting Crew" })),
      clientConfirmation: shoot.clientConfirmation?.status || "Pending",
      plannedReels: shoot.plannedReels ? String(shoot.plannedReels) : "",
      plannedPhotos: shoot.plannedPhotos ? String(shoot.plannedPhotos) : "",
      briefLink: shoot.briefLink || "",
      notes: shoot.notes || "",
    };
  }
  const source = initial?.copyFrom;
  const clientId = initial?.client || idOf(source?.client) || "";
  const client = clients.find((item) => idOf(item) === clientId);
  const start = initial?.startTime ? to24(initial.startTime) : "10:00";
  const startMinutes = minutesOf(start) ?? 600;
  const endMinutes = Math.min(startMinutes + 180, 23 * 60 + 30);
  return {
    client: clientId,
    title: initial?.title || "",
    shootType: source?.shootType || "DSLR",
    pubShoot: !!source?.pubShoot,
    priority: source?.priority === "High" ? "High" : "Low",
    date: initial?.date && isKey(initial.date) ? initial.date : todayKey(),
    multiDay: false,
    endDate: "",
    skipSundays: false,
    callTime: initial?.callTime ? to24(initial.callTime) : "",
    startTime: start,
    endTime: initial?.endTime
      ? to24(initial.endTime)
      : `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`,
    location: source?.location || "",
    mapsLink: source?.mapsLink || "",
    smm: idOf(source?.smm) || (client ? smmForClient(client, users) : ""),
    assignedTo: source?.leadFreelancer ? "" : idOf(source?.assignedTo),
    leadFreelancer: idOf(source?.leadFreelancer),
    crew: (source?.crew || []).map((entry) => ({ user: idOf(entry.user), role: entry.role || "Supporting Crew" })),
    clientConfirmation: "Pending",
    plannedReels: "",
    plannedPhotos: "",
    briefLink: source?.briefLink || "",
    notes: "",
  };
};

const validate = (form, mode) => {
  const errors = {};
  if (!form.client) errors.client = "Select a client";
  if (!form.shootType) errors.shootType = "Choose a shoot type";
  if (!form.assignedTo && !form.leadFreelancer) errors.assignedTo = "Select a lead cinematographer";
  if (mode === "create") {
    if (!isKey(form.date)) errors.date = "Select a shoot date";
    if (form.multiDay) {
      if (!isKey(form.endDate)) errors.endDate = "Select an end date";
      else if (isKey(form.date) && form.endDate < form.date) errors.endDate = "End date must be on or after the start date";
      else {
        const days = seriesDates(form.date, form.endDate, form.skipSundays).length;
        if (days > MAX_SERIES_DAYS) errors.endDate = `A continuous shoot can span at most ${MAX_SERIES_DAYS} days`;
        else if (days === 0) errors.endDate = "No shoot days in this range";
      }
    }
    if (!form.startTime) errors.startTime = "Select a start time";
    const start = minutesOf(form.startTime);
    const end = minutesOf(form.endTime);
    const call = minutesOf(form.callTime);
    if (start !== null && end !== null && end <= start) errors.endTime = "End time must be after the start time";
    if (start !== null && call !== null && call > start) errors.callTime = "Call time must be on or before the start time";
  }
  if (form.mapsLink && !isHttpUrl(form.mapsLink)) errors.mapsLink = "Use a full link starting with https://";
  if (form.briefLink && !isHttpUrl(form.briefLink)) errors.briefLink = "Use a full link starting with https://";
  return errors;
};

export function AvailabilityBadge({ entry, loading }) {
  if (loading) return <Spinner className="h-3.5 w-3.5 sc-muted" />;
  if (!entry) return null;
  const meta = AVAILABILITY_META[entry.status] || AVAILABILITY_META.free;
  const detail = (entry.conflicts || [])
    .map((item) => `${item.client || "Shoot"}${item.title ? ` – ${item.title}` : ""} · ${[item.startTime, item.endTime].filter(Boolean).join(" – ")} (${item.role})`)
    .join("\n");
  return (
    <Pill tone={meta.tone} dot title={detail || meta.label}>
      {meta.label}
    </Pill>
  );
}

function Section({ icon: Icon, title, hint, children, aside, full = false }) {
  return (
    <section className={`sc-form-card ${full ? "is-full" : ""}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="sc-section-title">
            <Icon />
            {title}
          </h3>
          {hint && <p className="sc-help mt-1">{hint}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ScheduleDrawer({ mode = "create", shoot, initial, clients, users, access, onClose, onSaved, onReschedule }) {
  const [form, setForm] = useState(() => buildInitial(mode, shoot, initial, clients, users));
  const [smmTouched, setSmmTouched] = useState(mode === "edit" || Boolean(initial?.copyFrom));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [freelancers, setFreelancers] = useState([]);

  useEffect(() => {
    shootApi
      .freelancers()
      .then((list) => setFreelancers(list || []))
      .catch((error) => toast.error(apiError(error, "Failed to load freelancers")));
  }, []);

  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const activeUsers = useMemo(() => users.filter(isActiveUser), [users]);
  const usersById = useMemo(() => new Map(users.map((user) => [idOf(user), user])), [users]);

  const clientOptions = useMemo(
    () =>
      clients
        .filter(
          (client) =>
            ((client.status || "Active").toLowerCase() !== "inactive" && !client.isTemporary) || idOf(client) === form.client,
        )
        .map((client) => ({
          value: idOf(client),
          label: client.companyName || "Unnamed client",
          sub: client.industry || client.branch || "",
          client,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [clients, form.client],
  );

  const taken = useMemo(
    () => new Set([form.assignedTo, ...form.crew.map((entry) => entry.user)].filter(Boolean)),
    [form.assignedTo, form.crew],
  );

  // Availability check (debounced). Results are keyed so stale answers are ignored.
  const canCheck = Boolean(access?.readAll || access?.create || access?.updateAll);
  const checkDate = mode === "edit" ? shootKey(shoot) : form.date;
  const checkSchedule =
    mode === "edit"
      ? { callTime: shoot?.schedule?.callTime, startTime: shoot?.schedule?.startTime, endTime: shoot?.schedule?.endTime }
      : { callTime: form.callTime, startTime: form.startTime, endTime: form.endTime };
  const memberList = [...new Set([form.assignedTo, ...form.crew.map((entry) => entry.user)].filter(Boolean))];
  const queryKey =
    canCheck && isKey(checkDate)
      ? JSON.stringify({
          date: checkDate,
          ...checkSchedule,
          location: form.location.trim(),
          exclude: shoot?._id || "",
        })
      : "";
  const debouncedKey = useDebouncedValue(queryKey, 450);

  useEffect(() => {
    if (!debouncedKey) return undefined;
    let active = true;
    const params = JSON.parse(debouncedKey);
    shootApi
      .availability(params)
      .then((data) => active && setAvailability({ key: debouncedKey, data }))
      .catch(() => active && setAvailability({ key: debouncedKey, data: null }));
    return () => {
      active = false;
    };
  }, [debouncedKey]);

  const availabilityData = availability && availability.key === queryKey ? availability.data : null;
  const checking = Boolean(queryKey) && (!availability || availability.key !== queryKey);
  const entryFor = useMemo(
    () => (userId) => (availabilityData ? availabilityData.users?.[userId] || { status: "free", conflicts: [] } : null),
    [availabilityData],
  );
  const clashes = memberList
    .map((userId) => ({ user: usersById.get(userId), entry: availabilityData?.users?.[userId] }))
    .filter((item) => item.entry && ["conflict", "tight"].includes(item.entry.status));

  const smmOptions = useMemo(() => {
    const smms = activeUsers.filter(isSmmCandidate).sort(byAvailability(entryFor));
    const others = activeUsers.filter((user) => !isSmmCandidate(user)).sort(byAvailability(entryFor));
    return [
      ...smms.map((user) => userOption(user, "Social media", entryFor(idOf(user)))),
      ...others.map((user) => userOption(user, "Other employees", entryFor(idOf(user)))),
    ];
  }, [activeUsers, entryFor]);

  const leadOptions = useMemo(() => {
    const cinema = activeUsers.filter(isCinematographer).sort(byAvailability(entryFor));
    return [
      ...cinema.map((user) => userOption(user, "Cinematographers", entryFor(idOf(user)))),
      ...freelancers.map((item) => userOption(item, "Freelancer Cinematographer")),
    ];
  }, [activeUsers, entryFor, freelancers]);

  const crewOptions = useMemo(() => {
    const pool = activeUsers.filter((user) => !taken.has(idOf(user)));
    const production = pool.filter(isProductionUser).sort(byAvailability(entryFor));
    const others = pool.filter((user) => !isProductionUser(user)).sort(byAvailability(entryFor));
    return [
      ...production.map((user) => userOption(user, "Production", entryFor(idOf(user)))),
      ...others.map((user) => userOption(user, "Other employees", entryFor(idOf(user)))),
    ];
  }, [activeUsers, taken, entryFor]);

  const onClientChange = (clientId) => {
    const client = clients.find((item) => idOf(item) === clientId);
    const previous = clients.find((item) => idOf(item) === form.client);
    const clientLink = String(client?.locationLink || "").trim();
    const previousLink = String(previous?.locationLink || "").trim();
    setForm((current) => {
      // Fill the Maps link from the client; never overwrite a link typed by hand.
      const untouched = !current.mapsLink || (previousLink && current.mapsLink === previousLink);
      return {
        ...current,
        client: clientId,
        smm: smmForClient(client, users) || "",
        mapsLink: untouched ? clientLink : current.mapsLink,
      };
    });
  };

  const selectedClient = clients.find((item) => idOf(item) === form.client);
  const clientMapsLink = String(selectedClient?.locationLink || "").trim();
  const mapsFromClient = Boolean(clientMapsLink) && form.mapsLink === clientMapsLink;

  const addCrew = (userId) => {
    if (!userId) return;
    const user = usersById.get(userId);
    const text = `${user?.department || ""} ${user?.designation || ""}`.toLowerCase();
    const role = /photo/.test(text) ? "Photographer" : /edit/.test(text) ? "Editor" : /video|cinema|camera/.test(text) ? "Videographer" : "Supporting Crew";
    setForm((current) => ({ ...current, crew: [...current.crew, { user: userId, role }] }));
  };

  const submit = async () => {
    const found = validate(form, mode);
    setErrors(found);
    const first = Object.values(found).find(Boolean);
    if (first) {
      toast.error(first);
      return;
    }
    const payload = {
      client: form.client,
      title: form.title.trim(),
      shootType: form.shootType,
      pubShoot: !!form.pubShoot,
      priority: form.priority === "High" ? "High" : "Low",
      location: form.location.trim(),
      mapsLink: form.mapsLink.trim(),
      assignedTo: form.assignedTo || null,
      leadFreelancer: form.leadFreelancer || null,
      crew: form.crew.map(({ user, role }) => ({ user, role })),
      clientConfirmation: form.clientConfirmation,
      plannedReels: form.plannedReels === "" ? 0 : Number(form.plannedReels),
      plannedPhotos: form.plannedPhotos === "" ? 0 : Number(form.plannedPhotos),
      briefLink: form.briefLink.trim(),
      notes: form.notes.trim(),
    };
    const times = { callTime: form.callTime, startTime: form.startTime, endTime: form.endTime };
    if (mode === "create") {
      payload.schedule = { shootDate: form.date, ...times };
      if (form.smm) payload.smm = form.smm;
      if (initial?.reshootOf) payload.reshootOf = initial.reshootOf;
      if (initial?.continueOf) payload.continueOf = initial.continueOf;
    } else {
      payload.smm = form.smm || null;
    }

    setSaving(true);
    try {
      if (mode === "create" && form.multiDay) {
        // Continuous shoot: one shoot per day, chained into a series (Day 1, Day 2, …)
        const dates = seriesDates(form.date, form.endDate, form.skipSundays);
        let first = null;
        let previous = null;
        let created = 0;
        try {
          for (const date of dates) {
            const body = { ...payload, schedule: { shootDate: date, ...times } };
            if (previous) {
              body.continueOf = previous._id;
              delete body.reshootOf;
            }
            const saved = await shootApi.create(body);
            created += 1;
            first = first || saved;
            previous = saved;
          }
        } catch (error) {
          if (created > 0) {
            toast.error(`${created} of ${dates.length} days scheduled. ${apiError(error, "The rest could not be created")}`);
            onSaved?.(first, mode);
            return;
          }
          throw error;
        }
        toast.success(`Continuous shoot scheduled · ${dates.length} days`);
        onSaved?.(first, mode);
        return;
      }
      const saved = mode === "create" ? await shootApi.create(payload) : await shootApi.update(shoot._id, payload);
      toast.success(mode === "create" ? "Shoot scheduled" : "Shoot updated");
      onSaved?.(saved, mode);
    } catch (error) {
      toast.error(apiError(error, mode === "create" ? "Could not schedule the shoot" : "Could not save changes"));
    } finally {
      setSaving(false);
    }
  };

  const seriesList = form.multiDay ? seriesDates(form.date, form.endDate, form.skipSundays) : [];

  const lockedSchedule = mode === "edit";
  const canReschedule = lockedSchedule && !COMPLETED_STATUSES.includes(shoot?.status) && shoot?.status !== "Cancelled";
  const mapsSearch = form.location.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.location.trim())}`
    : "";
  const isReshoot = Boolean(initial?.reshootOf);

  return (
    <Drawer open onClose={saving ? () => {} : onClose} width="42rem" label={mode === "create" ? "Schedule a shoot" : "Edit shoot"}>
      <DrawerHeader
        onClose={onClose}
        title={mode === "create" ? (isReshoot ? "Schedule a reshoot" : "Schedule a shoot") : "Edit shoot"}
        subtitle={
          mode === "create"
            ? "Only the essentials are needed now — production details come later."
            : `${shootCode(shoot)} · date and time changes go through Reschedule`
        }
      />
      <div className="sc-drawer-body">
        <div className="flex flex-col gap-4">
          {initial?.continueOf && (
            <Banner tone="#6366f1" icon={LuInfo}>
              Adding the <strong>next day</strong> of {initial?.copyFrom ? shootCode(initial.copyFrom) : "this shoot"}. Client, team, location and
              brief were copied over — just pick the date and time.
            </Banner>
          )}
          {mode === "edit" && Number(shoot?.dayNumber) > 0 && (
            <Banner tone="#6366f1" icon={LuInfo}>
              This is part of a <strong>continuous shoot</strong>. Client details, team, location, brief and notes are shared — changes apply to
              every open day. Date, time and status stay per day.
            </Banner>
          )}
          {isReshoot && (
            <Banner tone="#e11d48" icon={LuInfo}>
              This shoot is linked as a <strong>reshoot</strong> of {initial?.copyFrom ? shootCode(initial.copyFrom) : "the original shoot"}.
              Team, location and brief were copied over.
            </Banner>
          )}

          <div className="sc-form-grid">
          <Section icon={LuBuilding2} title="Client & shoot">
            <Field label="Client" required error={errors.client} help={mode === "create" ? "From the Client Master" : undefined}>
              <Combobox
                value={form.client}
                onChange={onClientChange}
                options={clientOptions}
                placeholder="Select a client"
                searchPlaceholder="Search clients…"
                invalid={Boolean(errors.client)}
                ariaLabel="Client"
              />
            </Field>
            <Field label="Shoot title" help="Optional — e.g. “Diwali menu launch”">
              <input
                className="sc-input"
                value={form.title}
                maxLength={140}
                placeholder="What is this shoot for?"
                onChange={(event) => set("title", event.target.value)}
              />
            </Field>
            <div className="sc-cat-grid" role="radiogroup" aria-label="Shoot category">
              {[
                { value: false, icon: LuClapperboard, title: "Normal shoot", text: "Regular client shoot" },
                { value: true, icon: LuBeer, title: "Pub shoot", text: "Pub / venue shoot" },
              ].map((cat) => {
                const on = !!form.pubShoot === cat.value;
                return (
                  <button
                    key={cat.title}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`sc-cat ${on ? "is-on" : ""}`}
                    onClick={() => set("pubShoot", cat.value)}
                  >
                    <span className="sc-cat-icon">
                      <cat.icon />
                    </span>
                    <span className="sc-cat-body">
                      <span className="sc-cat-title">{cat.title}</span>
                      <span className="sc-cat-text">{cat.text}</span>
                    </span>
                    <span className="sc-cat-radio" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <Field label={form.pubShoot ? "Pub shoot type" : "Shoot type"} required error={errors.shootType}>
              <ChoiceGroup
                options={
                  form.pubShoot
                    ? [
                        { value: "Phone Shoot", label: "Phone Shoot", icon: SHOOT_TYPE_ICONS["Phone Shoot"] },
                        { value: "DSLR", label: "DSLR", icon: SHOOT_TYPE_ICONS.DSLR },
                      ]
                    : SHOOT_TYPES.map((type) => ({ value: type, label: type, icon: SHOOT_TYPE_ICONS[type] }))
                }
                value={form.shootType}
                onChange={(value) => set("shootType", value)}
              />
            </Field>
            <Field label="Priority">
              <ChoiceGroup
                options={[
                  { value: "Low", label: "Low (LP)", tone: "#eab308" },
                  { value: "High", label: "High (HP)", tone: "#dc2626" },
                ]}
                value={form.priority}
                onChange={(value) => set("priority", value)}
              />
            </Field>
          </Section>
          <Section
            icon={LuCalendarClock}
            title="Schedule"
            hint={lockedSchedule ? undefined : "Call time is when the crew reports; leave it empty if it matches the start time."}
          >
            {lockedSchedule ? (
              <div className="sc-panel p-3.5 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="sc-strong font-semibold">{fmtDate(shootKey(shoot), { weekday: true })}</p>
                  <p className="sc-subtle text-[0.75rem]">
                    {timeRange(shoot.schedule) || "Time not set"}
                    {shoot.schedule?.callTime ? ` · call ${fmtTime(shoot.schedule.callTime)}` : ""}
                  </p>
                </div>
                {canReschedule && (
                  <button type="button" className="sc-btn sc-btn-sm" onClick={() => onReschedule?.(shoot)}>
                    <LuCalendarClock />
                    Reschedule
                  </button>
                )}
              </div>
            ) : (
              <>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[0.8125rem] sc-strong w-fit">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-indigo-600"
                  checked={form.multiDay}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      multiDay: event.target.checked,
                      endDate: event.target.checked ? current.endDate || addDays(current.date, 1) : "",
                    }))
                  }
                />
                Continuous shoot (multiple days)
              </label>
              <div className={`grid grid-cols-2 gap-3 ${form.multiDay ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}>
                {form.multiDay ? (
                  <>
                    <Field label="Start date" required error={errors.date}>
                      <input
                        type="date"
                        className={`sc-input ${errors.date ? "is-invalid" : ""}`}
                        value={form.date}
                        onChange={(event) => {
                          const value = event.target.value;
                          setForm((current) => ({
                            ...current,
                            date: value,
                            endDate: isKey(value) && (!isKey(current.endDate) || current.endDate < value) ? value : current.endDate,
                          }));
                          if (errors.date || errors.endDate) setErrors((current) => ({ ...current, date: undefined, endDate: undefined }));
                        }}
                      />
                    </Field>
                    <Field label="End date" required error={errors.endDate}>
                      <input
                        type="date"
                        min={isKey(form.date) ? form.date : undefined}
                        className={`sc-input ${errors.endDate ? "is-invalid" : ""}`}
                        value={form.endDate}
                        onChange={(event) => set("endDate", event.target.value)}
                      />
                    </Field>
                  </>
                ) : (
                  <Field label="Shoot date" required error={errors.date} className="col-span-2 sm:col-span-1">
                    <input type="date" className={`sc-input ${errors.date ? "is-invalid" : ""}`} value={form.date} onChange={(event) => set("date", event.target.value)} />
                  </Field>
                )}
                <Field label="Call time" error={errors.callTime}>
                  <input type="time" className={`sc-input ${errors.callTime ? "is-invalid" : ""}`} value={form.callTime} onChange={(event) => set("callTime", event.target.value)} />
                </Field>
                <Field label="Start time" required error={errors.startTime}>
                  <input type="time" className={`sc-input ${errors.startTime ? "is-invalid" : ""}`} value={form.startTime} onChange={(event) => set("startTime", event.target.value)} />
                </Field>
                <Field label="End time" error={errors.endTime}>
                  <input type="time" className={`sc-input ${errors.endTime ? "is-invalid" : ""}`} value={form.endTime} onChange={(event) => set("endTime", event.target.value)} />
                </Field>
              </div>
              {form.multiDay && (
                <div className="sc-panel p-3 flex flex-col gap-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[0.8125rem] w-fit">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-indigo-600"
                      checked={form.skipSundays}
                      onChange={(event) => set("skipSundays", event.target.checked)}
                    />
                    Skip Sundays
                  </label>
                  {seriesList.length > 0 && seriesList.length <= MAX_SERIES_DAYS ? (
                    <>
                      <p className="sc-subtle text-[0.75rem]">
                        {seriesList.length} day{seriesList.length > 1 ? "s" : ""} · same call/start/end time every day, linked as Day 1–{seriesList.length}.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {seriesList.map((date, index) => (
                          <span key={date} className="sc-pill">
                            Day {index + 1} · {fmtDate(date, { weekday: true, year: false })}
                          </span>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              )}
              </>
            )}
          </Section>
          <div className="sc-form-stack">
          <Section icon={LuMapPin} title="Location">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Shoot location">
                <input
                  className="sc-input"
                  value={form.location}
                  maxLength={240}
                  placeholder="Venue, area or address"
                  onChange={(event) => set("location", event.target.value)}
                />
              </Field>
              <Field
                label="Google Maps link"
                error={errors.mapsLink}
                help={
                  mapsFromClient
                    ? "Fetched from the client's location link"
                    : form.client && !clientMapsLink
                      ? "No location link saved for this client — enter it manually"
                      : undefined
                }
                aside={
                  form.mapsLink && isHttpUrl(form.mapsLink) ? (
                    <a className="sc-link text-[0.6875rem] inline-flex items-center gap-1" href={form.mapsLink.trim()} target="_blank" rel="noreferrer">
                      Open link <LuExternalLink className="h-3 w-3" />
                    </a>
                  ) : mapsSearch && !form.mapsLink ? (
                    <a className="sc-link text-[0.6875rem] inline-flex items-center gap-1" href={mapsSearch} target="_blank" rel="noreferrer">
                      Find on Maps <LuExternalLink className="h-3 w-3" />
                    </a>
                  ) : null
                }
              >
                <label className="sc-input-wrap">
                  <LuLink />
                  <input
                    className={`sc-input ${errors.mapsLink ? "is-invalid" : ""}`}
                    value={form.mapsLink}
                    placeholder="https://maps.app.goo.gl/…"
                    inputMode="url"
                    onChange={(event) => set("mapsLink", event.target.value)}
                  />
                </label>
              </Field>
            </div>
          </Section>
          <Section icon={LuBadgeCheck} title="Client confirmation" hint="New shoots always start in Planning so you can update the status step by step.">
            <ChoiceGroup
              options={[
                { value: "Pending", label: mode === "create" ? "Tentative" : "Pending", tone: CONFIRMATION_TONES.Pending },
                { value: "Confirmed", label: "Client confirmed", tone: CONFIRMATION_TONES.Confirmed },
                { value: "Declined", label: "Declined", tone: CONFIRMATION_TONES.Declined },
              ]}
              value={form.clientConfirmation}
              onChange={(value) => set("clientConfirmation", value)}
            />
          </Section>
          </div>
          <Section
            full
            icon={LuUsers}
            title="Team"
            hint="Availability is checked against other shoots on the same day, including travel time between locations."
            aside={checking ? <Spinner className="h-4 w-4 sc-muted" /> : null}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="Client Handled By (SME)"
                help={form.smm ? "Auto-assigned from the client's account team" : "No SME assigned to this client"}
              >
                {(() => {
                  const smmUser = form.smm ? usersById.get(form.smm) : null;
                  return (
                    <div
                      className="sc-input flex items-center gap-2.5 bg-[var(--s-sunken)] cursor-default select-none"
                      aria-label="Client Handled By (SME)"
                    >
                      {smmUser ? (
                        <>
                          <Avatar user={smmUser} size={1.375} />
                          <span className="sc-strong sc-truncate font-semibold">{smmUser.name}</span>
                        </>
                      ) : (
                        <span className="sc-muted sc-truncate">
                          {form.client ? "Not assigned" : "Select a client"}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </Field>
              <Field label="Lead cinematographer" required error={errors.assignedTo} aside={<AvailabilityBadge entry={form.assignedTo ? entryFor(form.assignedTo) : null} />}>
                <Combobox
                  value={form.assignedTo || form.leadFreelancer}
                  onChange={(value) => {
                    const isFreelancer = freelancers.some((item) => item._id === value);
                    setForm((current) => ({
                      ...current,
                      assignedTo: isFreelancer ? "" : value,
                      leadFreelancer: isFreelancer ? value : "",
                      crew: current.crew.filter((entry) => entry.user !== value),
                    }));
                    setErrors((current) => ({ ...current, assignedTo: undefined }));
                  }}
                  options={leadOptions}
                  placeholder="Select lead cinematographer"
                  ariaLabel="Lead cinematographer"
                />
              </Field>
            </div>

            <div className="sc-panel">
              <div className="flex items-center gap-2 px-3.5 pt-3 pb-2">
                <span className="sc-label flex-1" style={{ margin: 0 }}>
                  Supporting team
                </span>
                <span className="sc-muted text-[0.6875rem]">{form.crew.length} added</span>
              </div>
              {form.crew.length > 0 && (
                <div className="sc-list border-t" style={{ borderColor: "var(--s-border)" }}>
                  {form.crew.map((entry, index) => {
                    const user = usersById.get(entry.user);
                    return (
                      <div key={entry.user} className="sc-list-row flex-wrap sm:flex-nowrap">
                        <div className="sc-person min-w-0 flex-1">
                          <Avatar user={user} size={1.875} />
                          <div className="min-w-0">
                            <p className="sc-person-name sc-truncate">{user?.name || "Former employee"}</p>
                            <p className="sc-person-sub sc-truncate">{personSubtitle(user)}</p>
                          </div>
                        </div>
                        <AvailabilityBadge entry={entryFor(entry.user)} />
                        <select
                          className="sc-select sc-input-sm"
                          style={{ width: "10.5rem" }}
                          value={entry.role}
                          aria-label={`Role for ${user?.name || "member"}`}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              crew: current.crew.map((item, itemIndex) => (itemIndex === index ? { ...item, role: event.target.value } : item)),
                            }))
                          }
                        >
                          {CREW_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {CREW_ROLE_LABELS[role]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
                          aria-label={`Remove ${user?.name || "member"}`}
                          onClick={() =>
                            setForm((current) => ({ ...current, crew: current.crew.filter((_, itemIndex) => itemIndex !== index) }))
                          }
                        >
                          <LuTrash2 />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="p-3 border-t" style={{ borderColor: "var(--s-border)" }}>
                <Combobox
                  value=""
                  onChange={addCrew}
                  options={crewOptions}
                  placeholder="Add videographer, photographer, editor…"
                  icon={LuUserPlus}
                  ariaLabel="Add team member"
                />
              </div>
            </div>

            {clashes.length > 0 && (
              <Banner tone="#f59e0b" icon={LuTriangleAlert}>
                <p className="font-semibold sc-strong mb-1">Scheduling conflicts</p>
                <ul className="flex flex-col gap-1">
                  {clashes.map(({ user, entry }) => (
                    <li key={idOf(user)}>
                      <strong>{user?.name || "Team member"}</strong> —{" "}
                      {entry.conflicts
                        .filter((item) => item.kind !== "same_day")
                        .map(
                          (item) =>
                            `${item.kind === "overlap" ? "overlaps" : "too close to"} ${item.client || "another shoot"}${
                              item.startTime ? ` (${[item.startTime, item.endTime].filter(Boolean).join(" – ")})` : ""
                            }`,
                        )
                        .join("; ")}
                    </li>
                  ))}
                </ul>
                {availabilityData?.travelBufferMinutes ? (
                  <p className="mt-1 sc-subtle">Travel buffer between locations: {availabilityData.travelBufferMinutes} min.</p>
                ) : null}
              </Banner>
            )}
          </Section>
          <Section full icon={LuFileText} title="Brief & notes" hint="Briefs are prepared outside Sorted — link the document here.">
            <Field label="Shoot brief link" error={errors.briefLink}>
              <label className="sc-input-wrap">
                <LuLink />
                <input
                  className={`sc-input ${errors.briefLink ? "is-invalid" : ""}`}
                  value={form.briefLink}
                  placeholder="https://docs.google.com/…"
                  inputMode="url"
                  onChange={(event) => set("briefLink", event.target.value)}
                />
              </label>
            </Field>
            <Field label="Additional notes">
              <textarea
                className="sc-textarea"
                rows={3}
                value={form.notes}
                maxLength={4000}
                placeholder="Parking, props, access passes, client contact on site…"
                onChange={(event) => set("notes", event.target.value)}
              />
            </Field>
          </Section>
          </div>
        </div>
      </div>
      <div className="sc-drawer-foot">
        <p className="sc-foot-summary sc-truncate" aria-live="polite">
          <strong>{clientOptions.find((option) => option.value === form.client)?.label || "No client yet"}</strong>
          {isKey(form.date) && ` · ${fmtDate(form.date, { year: false })}`}
          {form.startTime && ` · ${fmtTime(form.startTime)}`}
          {` · ${form.priority === "High" ? "High" : "Low"} priority`}
        </p>
        <button type="button" className="sc-btn" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="sc-btn sc-btn-primary" onClick={submit} disabled={saving}>
          {saving && <Spinner />}
          {mode === "create" ? (seriesList.length > 1 ? `Schedule ${seriesList.length} days` : "Schedule shoot") : "Save changes"}
        </button>
      </div>
    </Drawer>
  );
}
