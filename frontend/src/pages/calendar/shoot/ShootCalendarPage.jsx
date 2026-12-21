import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import { LuMenu, LuChevronLeft, LuChevronRight, LuPlus, LuRefreshCw, LuTriangleAlert, LuBan, LuCirclePause, LuTrash2, LuClapperboard, LuCheck, LuClipboardCheck, LuListChecks, LuX } from "react-icons/lu";
import "./shoot.css";
import { useSocketContext } from "../../../context/SocketContext";
import { ChipDensityContext } from "./components/chipDensity";
import { SelectionContext, canDeleteShoot } from "./components/selection";
import { ALL_STATUSES, EMPTY_FILTERS, LIST_VIEWS, STORAGE_KEYS, VIEWS, statusLabel } from "./shootConfig";
import {
  activeFilterCount,
  addDays,
  addMonths,
  apiError,
  applyFilters,
  clientName,
  computeKpis,
  uniqueShoots,
  detectConflicts,
  endOfMonthKey,
  groupByDay,
  idOf,
  isActiveUser,
  isCinematographer,
  isSmmCandidate,
  monthGrid,
  monthLabel,
  personSubtitle,
  isoToKey,
  presetRange,
  rangeLabel,
  sameMonth,
  shiftRange,
  shootCode,
  shootKey,
  shootTitle,
  startOfMonthKey,
  teamOf,
  toKey,
  weekDays,
} from "./shootUtils";
import { shootApi } from "./shootApi";
import { useMediaQuery, useNow } from "./shootHooks";
import { Banner, ConfirmDialog, Modal, Segmented } from "./components/ui";
import OverallStatusModal from "./components/OverallStatusModal";
import { ActiveFilterChips, FilterBar, KpiStrip } from "./components/Filters";
import { MonthView, StatusLegend, WeekView } from "./components/CalendarViews";
import { AgendaView, DeliverablesTableView, TableView } from "./components/ListViews";
import { ShootCalendarGuide } from "./components/ShootCalendarGuide";
import { EditingTasksTab, PageTabBar, ShootDashboard } from "./components/PageTabs";

const BoardView = lazy(() => import("./components/BoardView").then((m) => ({ default: m.BoardView })));
const ScheduleDrawer = lazy(() => import("./components/ScheduleDrawer").then((m) => ({ default: m.ScheduleDrawer })));
const ShootDetailDrawer = lazy(() => import("./components/ShootDetailDrawer").then((m) => ({ default: m.ShootDetailDrawer })));
const CompletionReportModal = lazy(() => import("./components/ShootModals").then((m) => ({ default: m.CompletionReportModal })));
const ReasonDialog = lazy(() => import("./components/ShootModals").then((m) => ({ default: m.ReasonDialog })));
const RescheduleModal = lazy(() => import("./components/ShootModals").then((m) => ({ default: m.RescheduleModal })));

const VIEW_KEYS = VIEWS.map((view) => view.key);
const NAVBAR_HIDDEN_PATH = /\/(shootcalendor|shoot-calendar|shootcalendar)\/?$/i;

const readStored = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const writeStored = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

const inRange = (key, range) => Boolean(key) && key >= range.from && key <= range.to;

const optionForUser = (user) => ({ value: idOf(user), label: user.name || "Unnamed", sub: personSubtitle(user), user });
const byLabel = (a, b) => a.label.localeCompare(b.label);

export default function ShootCalendarPage() {
  const { setSidebarOpen } = useOutletContext() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const { socket } = useSocketContext() || {};
  const authUser = useSelector((state) => state.auth?.user);
  const compact = !useMediaQuery("(min-width: 768px)");

  const [viewRaw, setViewState] = useState(() => {
    const stored = readStored(STORAGE_KEYS.view, "");
    return VIEW_KEYS.includes(stored) ? stored : "month";
  });
  const [pageTab, setPageTab] = useState(() => {
    const stored = readStored("shoot-calendar-page-tab", "calendar");
    return ["dashboard", "calendar", "deliverables", "editing"].includes(stored) ? stored : "calendar";
  });
  const changePageTab = (next) => {
    setPageTab(next);
    writeStored("shoot-calendar-page-tab", next);
  };
  // Dashboard / Editing tabs page by month, "All Month Deliverables" is the deliverables list view.
  const view =
    pageTab === "deliverables" ? "deliverables" : pageTab !== "calendar" ? "month" : ["deliverables", "table"].includes(viewRaw) ? "month" : viewRaw;
  const now = useNow(view === "week" ? 60000 : 0);
  const nowDate = new Date(now);
  const today = toKey(nowDate);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const [cursor, setCursor] = useState(today);
  const [selectedDay, setSelectedDay] = useState(null);
  const [range, setRange] = useState(() => presetRange("month", today));
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [density, setDensity] = useState(() => (readStored(STORAGE_KEYS.density, "normal") === "detailed" ? "detailed" : "normal"));
  const [kpiExpanded, setKpiExpanded] = useState(() => readStored(STORAGE_KEYS.kpiExpanded, "0") === "1");

  const [dataState, setData] = useState({ key: "", range: "", shoots: [], access: null, error: "" });
  const [store, setStore] = useState({});
  const storeRef = useRef({});
  const [reload, setReload] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [clients, setClients] = useState([]);
  const [users, setUsers] = useState([]);

  const [detail, setDetail] = useState(null);
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const panelSeq = useRef(0);
  const refreshTimer = useRef(null);

  const isList = LIST_VIEWS.includes(view);

  /* Periods ---------------------------------------------------------------- */

  const period = useMemo(() => {
    if (view === "week") {
      const days = weekDays(cursor);
      return { from: days[0], to: days[6], label: rangeLabel(days[0], days[6]) };
    }
    if (isList) return { from: range.from, to: range.to, label: rangeLabel(range.from, range.to) };
    return { from: startOfMonthKey(cursor), to: endOfMonthKey(cursor), label: monthLabel(cursor) };
  }, [view, cursor, isList, range.from, range.to]);

  const fetchRange = useMemo(() => {
    if (view === "month") {
      const grid = monthGrid(cursor);
      return { from: grid[0], to: grid[grid.length - 1] };
    }
    return { from: period.from, to: period.to };
  }, [view, cursor, period.from, period.to]);

  /* Data ------------------------------------------------------------------- */

  const rangeKey = `${fetchRange.from}|${fetchRange.to}`;
  const fetchKey = `${rangeKey}|${reload}`;
  // Stale-while-revalidate: a range we already loaded (or prefetched) shows instantly
  // while the fresh copy loads in the background.
  const cached = store[fetchKey];
  const data = dataState.range !== rangeKey && cached ? { ...dataState, shoots: cached.shoots, access: cached.access || dataState.access } : dataState;
  useEffect(() => {
    if (pageTab === "deliverables") return undefined;
    let active = true;
    const [startDate, endDate] = fetchKey.split("|");
    shootApi
      .list({ startDate, endDate })
      .then((response) => {
        if (!active) return;
        const payload = { shoots: response?.data || [], access: response?.access || null };
        setData({ key: fetchKey, range: `${startDate}|${endDate}`, ...payload, error: "" });
        setStore((current) => ({ ...current, [fetchKey]: payload }));
      })
      .catch((error) => {
        if (!active) return;
        setData((current) => ({ ...current, key: fetchKey, error: apiError(error, "Could not load shoots") }));
      });
    return () => {
      active = false;
    };
  }, [fetchKey, pageTab]);

  // The full client and user directories are heavy and only feed filters/forms, so
  // they load after the first shoot list has arrived instead of competing with it.
  const firstLoaded = Boolean(dataState.key);
  useEffect(() => {
    if (!firstLoaded) return undefined;
    let active = true;
    Promise.allSettled([shootApi.clients(), shootApi.users()]).then(([clientsResult, usersResult]) => {
      if (!active) return;
      if (clientsResult.status === "fulfilled") setClients(Array.isArray(clientsResult.value) ? clientsResult.value : []);
      if (usersResult.status === "fulfilled") setUsers(Array.isArray(usersResult.value) ? usersResult.value : []);
    });
    return () => {
      active = false;
    };
  }, [firstLoaded]);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  // Warm the neighbouring months while the browser is idle so paging is instant.
  useEffect(() => {
    if (pageTab !== "calendar" || view !== "month" || dataState.key !== fetchKey) return undefined;
    let cancelled = false;
    const run = () =>
      [-1, 1].forEach((direction) => {
        const grid = monthGrid(addMonths(cursor, direction));
        const from = grid[0];
        const to = grid[grid.length - 1];
        const key = `${from}|${to}|${reload}`;
        if (storeRef.current[key]) return;
        shootApi
          .list({ startDate: from, endDate: to })
          .then((response) => {
            if (cancelled) return;
            setStore((current) => ({ ...current, [key]: { shoots: response?.data || [], access: response?.access || null } }));
          })
          .catch(() => {});
      });
    const handle = "requestIdleCallback" in window ? window.requestIdleCallback(run, { timeout: 2500 }) : setTimeout(run, 800);
    return () => {
      cancelled = true;
      if ("cancelIdleCallback" in window) window.cancelIdleCallback(handle);
      else clearTimeout(handle);
    };
  }, [pageTab, view, cursor, fetchKey, reload, dataState.key]);

  // Pre-load the drawers/board once the calendar is on screen so they open instantly.
  useEffect(() => {
    const warm = () => {
      import("./components/ShootDetailDrawer");
      import("./components/ScheduleDrawer");
      import("./components/ShootModals");
      import("./components/BoardView");
    };
    const handle = "requestIdleCallback" in window ? window.requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 1500);
    return () => {
      if ("cancelIdleCallback" in window) window.cancelIdleCallback(handle);
      else clearTimeout(handle);
    };
  }, []);

  // "All Month Deliverables" shows every shoot, not just the month being viewed
  const [allShoots, setAllShoots] = useState({ key: "", shoots: [] });
  const allKey = `${reload}`;
  useEffect(() => {
    if (pageTab !== "deliverables") return undefined;
    let active = true;
    shootApi
      .list({ lite: 1 })
      .then((response) => active && setAllShoots({ key: allKey, shoots: response?.data || [] }))
      .catch(() => active && setAllShoots({ key: allKey, shoots: [] }));
    return () => {
      active = false;
    };
  }, [pageTab, allKey]);

  const loading = data.key !== fetchKey;
  const access = data.access;
  const canCreate = Boolean(access?.create);
  const currentUserId = access?.userId || idOf(authUser);

  // Coalesces our own saves and socket events into a single refetch.
  const scheduleRefresh = useCallback((list = true) => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      if (list) setReload((value) => value + 1);
      setRefreshToken((value) => value + 1);
    }, 350);
  }, []);
  useEffect(() => () => clearTimeout(refreshTimer.current), []);

  useEffect(() => {
    if (!socket) return undefined;
    const onShoot = (payload) => {
      if (payload?.source === "qr" && payload.shootId && (payload.newlyDone > 0 || payload.final)) {
        const label = payload.list === "nonCommitment" ? "Non-commitment" : "Commitment";
        const who = payload.by ? `${payload.by} · ` : "";
        const gained = payload.final ? "submitted" : `${payload.newlyDone} task${payload.newlyDone === 1 ? "" : "s"} checked`;
        toast.success(`${who}${label} ${gained} — ${payload.title || "Shoot"} (${payload.done}/${payload.total})`, {
          id: `qr-${payload.shootId}`,
          duration: 5000,
        });
        // Flash the shoot everywhere it is visible once the refetch has re-rendered it.
        const shootId = String(payload.shootId);
        setTimeout(() => {
          const nodes = document.querySelectorAll(`[data-shoot-id="${shootId}"]`);
          nodes.forEach((node) => {
            node.classList.remove("sc-flash");
            void node.offsetWidth;
            node.classList.add("sc-flash");
            setTimeout(() => node.classList.remove("sc-flash"), 3600);
          });
        }, 700);
      }
      if (payload?.deleted && payload.shootId) {
        setDetail((current) => {
          if (current && current.id === String(payload.shootId)) {
            toast("This shoot was deleted", { icon: "🗑️" });
            return null;
          }
          return current;
        });
      }
      scheduleRefresh(true);
    };
    const onLight = () => scheduleRefresh(false);
    socket.on("shoot_created", onShoot);
    socket.on("shoot_updated", onShoot);
    socket.on("shoot_activity", onLight);
    return () => {
      socket.off("shoot_created", onShoot);
      socket.off("shoot_updated", onShoot);
      socket.off("shoot_activity", onLight);
    };
  }, [socket, scheduleRefresh]);

  // Deep link: ?shoot=<id> opens the shoot (used by notifications).
  const deepLinkId = new URLSearchParams(location.search).get("shoot");
  useEffect(() => {
    if (!deepLinkId) return undefined;
    let active = true;
    shootApi
      .get(deepLinkId)
      .then((shoot) => {
        if (!active || !shoot) return;
        const day = shootKey(shoot);
        if (day) {
          setCursor(day);
          setSelectedDay(day);
        }
        setDetail({ id: String(shoot._id), shoot });
      })
      .catch((error) => active && toast.error(apiError(error, "Could not open the shoot")))
      .finally(() => {
        if (active) navigate({ pathname: location.pathname, search: "" }, { replace: true });
      });
    return () => {
      active = false;
    };
  }, [deepLinkId, navigate, location.pathname]);

  /* Derived lists ---------------------------------------------------------- */

  const deferredFilters = useDeferredValue(filters);
  const fetchedShoots = useMemo(
    () => data.shoots.filter((shoot) => inRange(shootKey(shoot), fetchRange)),
    [data.shoots, fetchRange],
  );
  const filteredShoots = useMemo(() => applyFilters(fetchedShoots, deferredFilters), [fetchedShoots, deferredFilters]);
  const periodShoots = useMemo(() => filteredShoots.filter((shoot) => inRange(shootKey(shoot), period)), [filteredShoots, period]);
  const [overallOpen, setOverallOpen] = useState(false);
  const overallShoots = useMemo(
    () => applyFilters(fetchedShoots.filter((shoot) => inRange(shootKey(shoot), period)), { ...filters, statuses: [] }),
    [fetchedShoots, period, filters],
  );
  const kpis = useMemo(() => {
    const base = fetchedShoots.filter((shoot) => inRange(shootKey(shoot), period));
    return computeKpis(applyFilters(base, { ...filters, statuses: [] }));
  }, [fetchedShoots, period, filters]);
  // Tab counts ignore the type filter itself so every tab always shows its own total.
  const typeCounts = useMemo(() => {
    const base = applyFilters(
      fetchedShoots.filter((shoot) => inRange(shootKey(shoot), period)),
      { ...filters, statuses: [], shootType: "" },
    );
    const counted = uniqueShoots(base);
    const phone = counted.filter((shoot) => shoot.shootType === "Phone Shoot").length;
    return { all: counted.length, dslr: counted.length - phone, phone };
  }, [fetchedShoots, period, filters]);
  // Category counts ignore the category filter itself (but respect the device filter).
  const categoryCounts = useMemo(() => {
    const base = applyFilters(
      fetchedShoots.filter((shoot) => inRange(shootKey(shoot), period)),
      { ...filters, statuses: [], pubShoot: "" },
    );
    const counted = uniqueShoots(base);
    const pub = counted.filter((shoot) => shoot.pubShoot).length;
    return { all: counted.length, normal: counted.length - pub, pub };
  }, [fetchedShoots, period, filters]);
  const shootsByDay = useMemo(() => groupByDay(filteredShoots), [filteredShoots]);
  const conflicts = useMemo(() => detectConflicts(fetchedShoots), [fetchedShoots]);
  const activeCount = activeFilterCount(filters);
  const legendStatuses = useMemo(() => {
    const present = new Set(filteredShoots.map((shoot) => shoot.status));
    return ALL_STATUSES.filter((status) => present.has(status));
  }, [filteredShoots]);

  // Everyone we know about: the directory plus people already on loaded shoots.
  const people = useMemo(() => {
    const map = new Map();
    users.forEach((user) => idOf(user) && map.set(idOf(user), user));
    data.shoots.forEach((shoot) =>
      teamOf(shoot).forEach((member) => {
        const id = idOf(member.user);
        if (id && !map.has(id) && typeof member.user === "object") map.set(id, member.user);
      }),
    );
    return [...map.values()];
  }, [users, data.shoots]);

  const filterOptions = useMemo(() => {
    const clientMap = new Map();
    clients
      .filter((client) => !client.isTemporary)
      .forEach((client) => clientMap.set(idOf(client), client));
    data.shoots.forEach((shoot) => {
      const id = idOf(shoot.client);
      if (id && !clientMap.has(id) && typeof shoot.client === "object") clientMap.set(id, shoot.client);
    });
    const smmIds = new Set(data.shoots.map((shoot) => idOf(shoot.smm)).filter(Boolean));
    const leadIds = new Set(data.shoots.map((shoot) => idOf(shoot.assignedTo)).filter(Boolean));
    const active = people.filter(isActiveUser);
    return {
      clients: [...clientMap.values()]
        .map((client) => ({ value: idOf(client), label: client.companyName || "Unnamed client", sub: client.branch || client.industry || "", client }))
        .sort(byLabel),
      smms: active.filter((user) => isSmmCandidate(user) || smmIds.has(idOf(user))).map(optionForUser).sort(byLabel),
      cinematographers: active.filter((user) => isCinematographer(user) || leadIds.has(idOf(user))).map(optionForUser).sort(byLabel),
      members: active.map(optionForUser).sort(byLabel),
    };
  }, [clients, people, data.shoots]);

  /* Navigation ------------------------------------------------------------- */

  const setView = (next) => {
    if (next === viewRaw) return;
    if (next === "week") {
      if (selectedDay && sameMonth(selectedDay, cursor)) setCursor(selectedDay);
      else if (sameMonth(today, cursor)) setCursor(today);
    }
    setViewState(next);
    writeStored(STORAGE_KEYS.view, next);
  };

  const step = (direction) => {
    if (view === "month") setCursor((current) => addMonths(current, direction));
    else if (view === "week") setCursor((current) => addDays(current, direction * 7));
    else setRange((current) => shiftRange(current, direction));
  };

  const goToday = () => {
    setCursor(today);
    setSelectedDay(today);
    if (isList) setRange(presetRange("month", today));
  };

  const selectDay = useCallback(
    (day) => {
      setSelectedDay(day);
      if (view === "month" && !sameMonth(day, cursor)) setCursor(day);
    },
    [view, cursor],
  );

  const todayInPeriod = inRange(today, period);
  const createDate = todayInPeriod ? (compact && selectedDay && inRange(selectedDay, period) ? selectedDay : today) : period.from > today ? period.from : today;

  const toggleKpis = () =>
    setKpiExpanded((current) => {
      writeStored(STORAGE_KEYS.kpiExpanded, current ? "0" : "1");
      return !current;
    });

  const selectKpi = (def) =>
    setFilters((current) => {
      if (!def.statuses) return { ...current, statuses: [] };
      // Click toggles this status in or out of the filter, so several cards can be combined.
      const on = def.statuses.every((status) => current.statuses.includes(status));
      const statuses = on
        ? current.statuses.filter((status) => !def.statuses.includes(status))
        : [...current.statuses, ...def.statuses.filter((status) => !current.statuses.includes(status))];
      return { ...current, statuses };
    });

  const refreshNow = () => {
    setReload((value) => value + 1);
    setRefreshToken((value) => value + 1);
  };

  /* Shoot actions ---------------------------------------------------------- */

  const putShoot = (saved, { add = false } = {}) => {
    if (!saved?._id) return;
    setData((current) => {
      const exists = current.shoots.some((shoot) => shoot._id === saved._id);
      if (!exists && !add) return current;
      return {
        ...current,
        shoots: exists ? current.shoots.map((shoot) => (shoot._id === saved._id ? saved : shoot)) : [...current.shoots, saved],
      };
    });
    setDetail((current) => (current && current.id === String(saved._id) ? { ...current, shoot: saved } : current));
  };

  const openDetail = useCallback((shoot) => {
    if (!shoot?._id) return;
    setDetail({ id: String(shoot._id), shoot });
  }, []);

  const openPanel = useCallback((next) => {
    panelSeq.current += 1;
    setPanel({ ...next, seq: panelSeq.current });
  }, []);

  const openCreate = useCallback((initial = {}) => openPanel({ type: "schedule", mode: "create", initial }), [openPanel]);
  const moveShoot = useCallback((shoot, initial) => openPanel({ type: "reschedule", shoot, initial }), [openPanel]);
  // Stable callbacks so the memoised month/week views skip unrelated re-renders.
  const createOnDay = useCallback((day) => openCreate({ date: day }), [openCreate]);
  const createOnSlot = useCallback((day, time) => openCreate({ date: day, startTime: time }), [openCreate]);

  // Keyboard shortcuts when browsing the calendar (ignored inside inputs or overlays).
  useEffect(() => {
    const onKeyDown = (event) => {
      if (detail || panel || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
        return;
      }
      if (event.key.toLowerCase() === "t") {
        event.preventDefault();
        goToday();
        return;
      }
      if (event.key.toLowerCase() === "n" && canCreate) {
        event.preventDefault();
        openCreate({ date: createDate });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const openReshoot = (shoot) =>
    openCreate({
      client: idOf(shoot.client),
      title: `Reshoot — ${shootTitle(shoot)}`.slice(0, 140),
      reshootOf: shoot._id,
      copyFrom: shoot,
      date: today,
    });

  const openSeriesDay = async (day) => {
    const inList = data.shoots.find((item) => String(item._id) === String(day._id));
    if (inList) return openDetail(inList);
    try {
      openDetail(await shootApi.get(day._id));
    } catch (error) {
      toast.error(apiError(error, "Could not open that day"));
    }
  };

  // Next day after the last day of the series
  const nextDayKey = (shoot) =>
    addDays(
      [shootKey(shoot), ...(shoot.series || []).map((day) => isoToKey(day.schedule?.shootDate))].filter(Boolean).sort().pop() || today,
      1,
    );

  // Create the next day straight away on the chosen date (everything copied)
  const quickContinue = async (shoot, customDate) => {
    const date = customDate || nextDayKey(shoot);
    try {
      const saved = await shootApi.create({
        client: idOf(shoot.client),
        title: shoot.title || "",
        shootType: shoot.shootType,
        pubShoot: !!shoot.pubShoot,
        location: shoot.location || "",
        mapsLink: shoot.mapsLink || "",
        briefLink: shoot.briefLink || "",
        smm: idOf(shoot.smm) || undefined,
        assignedTo: idOf(shoot.assignedTo) || null,
        crew: (shoot.crew || []).map((entry) => ({ user: idOf(entry.user), role: entry.role || "Supporting Crew" })),
        clientConfirmation: "Pending",
        schedule: {
          shootDate: date,
          callTime: shoot.schedule?.callTime || "",
          startTime: shoot.schedule?.startTime,
          endTime: shoot.schedule?.endTime || "",
        },
        continueOf: shoot._id,
      });
      putShoot(saved, { add: true });
      toast.success(saved.dayNumber ? `Day ${saved.dayNumber} added for ${date}` : `Next day added for ${date}`);
      setCursor(date);
      openDetail(saved);
      scheduleRefresh(true);
    } catch (error) {
      toast.error(apiError(error, "Could not add the next day"));
    }
  };

  const handleSaved = (saved, mode) => {
    setPanel(null);
    if (!saved) return;
    putShoot(saved, { add: mode === "create" });
    if (mode === "create") {
      const day = shootKey(saved);
      if (day && !inRange(day, period)) {
        setCursor(day);
        if (isList) setRange({ from: startOfMonthKey(day), to: endOfMonthKey(day) });
      }
      if (day) setSelectedDay(day);
      openDetail(saved);
    }
    scheduleRefresh(true);
  };

  const changeStatus = async (shoot, target, reason = "", extra = {}) => {
    putShoot({ ...shoot, status: target });
    try {
      const updated = await shootApi.setStatus(shoot._id, target, reason, extra);
      putShoot(updated);
      toast.success(`${shootTitle(shoot)} moved to ${statusLabel(target)}`);
      scheduleRefresh(true);
      return true;
    } catch (error) {
      putShoot(shoot);
      toast.error(apiError(error, "Could not update the status"));
      return false;
    }
  };

  const requestStatus = (shoot, target) => {
    if (target === "Ready to Shoot" && !String(shoot?.briefLink || "").trim()) {
      openPanel({ type: "briefRequired", shoot });
      return;
    }
    const hasDeliverables = (shoot?.commitmentTasks?.length || 0) > 0 || (shoot?.nonCommitmentTasks?.length || 0) > 0;
    if (target === "In Progress" && !hasDeliverables) {
      openPanel({ type: "deliverablesRequired", shoot });
      return;
    }
    if (target === "Shoot Completed") {
      const comm = Array.isArray(shoot?.commitmentTasks) ? shoot.commitmentTasks : [];
      const nonComm = Array.isArray(shoot?.nonCommitmentTasks) ? shoot.nonCommitmentTasks : [];
      const hasCompleted = comm.some((t) => t.done) || nonComm.some((t) => t.done);
      // Items carried to next month no longer block completion
      const hasPending = comm.some((t) => !t.done && !t.carriedTo) || nonComm.some((t) => !t.done && !t.carriedTo);
      if (!hasCompleted || hasPending) {
        openPanel({ type: "completeDeliverablesRequired", shoot });
        return;
      }
    }
    if (target === "Cancelled" || target === "Postponed") {
      openPanel({ type: "reason", shoot, status: target });
      return;
    }
    changeStatus(shoot, target);
  };

  /* Bulk select + delete -------------------------------------------------- */
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const exitSelect = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setBulkOpen(false);
  }, []);

  const toggleSelect = useCallback((shoot) => {
    if (!canDeleteShoot(shoot)) {
      toast("You don't have permission to delete this shoot", { icon: "🔒", id: "sel-locked" });
      return;
    }
    const id = String(shoot._id);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!selectMode) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape" && !bulkOpen && !panel) exitSelect();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode, bulkOpen, panel, exitSelect]);

  const selectionValue = useMemo(() => ({ active: selectMode, ids: selectedIds }), [selectMode, selectedIds]);

  const confirmBulkDelete = async () => {
    const targets = data.shoots.filter((shoot) => selectedIds.has(String(shoot._id)) && canDeleteShoot(shoot));
    if (!targets.length) return;
    setBulkBusy(true);
    const results = await Promise.allSettled(targets.map((shoot) => shootApi.remove(shoot._id)));
    const removed = new Set();
    let firstError = null;
    results.forEach((result, index) => {
      if (result.status === "fulfilled") removed.add(String(targets[index]._id));
      else if (!firstError) firstError = result.reason;
    });
    if (removed.size) {
      setData((current) => ({ ...current, shoots: current.shoots.filter((item) => !removed.has(String(item._id))) }));
      setDetail((current) => (current && removed.has(current.id) ? null : current));
      toast.success(`${removed.size} shoot${removed.size === 1 ? "" : "s"} deleted`);
    }
    const failed = targets.length - removed.size;
    if (failed) {
      toast.error(`${failed} could not be deleted — ${apiError(firstError, "try again")}`, { duration: 6000 });
      setSelectedIds(new Set(targets.filter((shoot) => !removed.has(String(shoot._id))).map((shoot) => String(shoot._id))));
      setBulkOpen(false);
    } else {
      exitSelect();
    }
    setBulkBusy(false);
    scheduleRefresh(true);
  };

  const confirmDelete = async () => {
    const shoot = panel?.shoot;
    if (!shoot) return;
    setDeleting(true);
    try {
      await shootApi.remove(shoot._id);
      toast.success(`${shootCode(shoot)} deleted`);
      setData((current) => ({ ...current, shoots: current.shoots.filter((item) => item._id !== shoot._id) }));
      setDetail((current) => (current && current.id === String(shoot._id) ? null : current));
      setPanel(null);
      scheduleRefresh(true);
    } catch (error) {
      toast.error(apiError(error, "Could not delete the shoot"), { duration: 6000 });
    } finally {
      setDeleting(false);
    }
  };

  const panelDone = (updated) => {
    setPanel(null);
    if (updated) putShoot(updated);
    scheduleRefresh(true);
  };

  /* Render ----------------------------------------------------------------- */

  const detailShoot = detail ? data.shoots.find((shoot) => String(shoot._id) === detail.id) || detail.shoot : null;
  const showMenu = Boolean(setSidebarOpen) && NAVBAR_HIDDEN_PATH.test(location.pathname);
  const viewOptions = VIEWS.filter((item) => !["deliverables", "table"].includes(item.key)).map((item) => ({
    value: item.key,
    label: item.label,
    icon: item.icon,
    title: item.label,
    hideLabelOnMobile: item.key !== view,
  }));

  const deletableInView = periodShoots.filter(canDeleteShoot);
  const allInViewSelected = deletableInView.length > 0 && deletableInView.every((shoot) => selectedIds.has(String(shoot._id)));
  const toggleAllInView = () =>
    setSelectedIds((current) => {
      if (allInViewSelected) {
        const next = new Set(current);
        deletableInView.forEach((shoot) => next.delete(String(shoot._id)));
        return next;
      }
      const next = new Set(current);
      deletableInView.forEach((shoot) => next.add(String(shoot._id)));
      return next;
    });
  const viewOpen = selectMode ? toggleSelect : openDetail;
  const selectedShoots = data.shoots.filter((shoot) => selectedIds.has(String(shoot._id)));

  return (
    <ChipDensityContext.Provider value={density}>
    <SelectionContext.Provider value={selectionValue}>
    <div className={`shoot-ui ${selectMode ? "is-select-mode" : ""}`}>
      <div className="sc-page">
        <PageTabBar value={pageTab} onChange={changePageTab} />
        {pageTab !== "deliverables" && (
        <header className={`sc-card sc-head ${pageTab === "calendar" ? "is-inline" : ""}`}>
          {pageTab !== "deliverables" && pageTab !== "dashboard" && (
          <div className="sc-head-top">
            <div className="sc-head-title flex items-center gap-2.5 min-w-0">
            {showMenu && (
              <div className="lg:hidden shrink-0">
                <button type="button" className="sc-btn sc-btn-icon" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
                  <LuMenu />
                </button>
              </div>
            )}
            <h1 className="sc-title sc-truncate flex items-center gap-2" title="Production schedule and crews">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                <LuClapperboard className="w-4 h-4" />
              </span>
              <span className="sc-truncate">Shoot Calendar</span>
            </h1>
            </div>
            <div className="sc-head-actions">

            <button
              type="button"
              className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm"
              onClick={refreshNow}
              aria-label="Refresh"
              title={loading ? "Updating…" : "Refresh"}
            >
              <LuRefreshCw className={loading ? "sc-spin" : ""} />
            </button>
            {canCreate && !selectMode && (
              <div className="hidden md:block">
                <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" title="Schedule a shoot (N)" onClick={() => openCreate({ date: createDate })}>
                  <LuPlus />
                  Schedule shoot
                </button>
              </div>
            )}
            </div>
          </div>
          )}
          <div className="sc-head-bar">
            <div className="sc-head-nav">
              <div className="sc-nav-group shrink-0">
                <button type="button" className="sc-btn sc-btn-icon" onClick={() => step(-1)} aria-label="Previous period" title="Previous (←)">
                  <LuChevronLeft />
                </button>
                <button type="button" className="sc-btn" title="Jump to today (T)" onClick={goToday} disabled={todayInPeriod && (!compact || !selectedDay || selectedDay === today)}>
                  Today
                </button>
                <button type="button" className="sc-btn sc-btn-icon" onClick={() => step(1)} aria-label="Next period" title="Next (→)">
                  <LuChevronRight />
                </button>
              </div>
              <h2 className="sc-period sc-truncate" aria-live="polite">
                {period.label}
              </h2>
              {loading && data.shoots.length > 0 && <span className="sc-refresh-dot shrink-0" title="Updating" />}
            </div>
            {pageTab === "calendar" && (
            <div className="sc-head-views">
            <Segmented
              size="sm"
              options={viewOptions}
              value={view}
              onChange={setView}
              ariaLabel="Calendar view"
              className={compact ? "sc-seg-fill" : ""}
            />
            </div>
            )}
          </div>
        </header>
        )}
        <OverallStatusModal open={overallOpen} onClose={() => setOverallOpen(false)} shoots={overallShoots} periodLabel={period.label} today={today} />
        <div className={`sc-loadbar ${loading ? "is-on" : ""}`} role="progressbar" aria-label="Loading shoots" aria-hidden={!loading} />

        <>
            {pageTab === "calendar" && (
            <KpiStrip
              kpis={kpis}
              statuses={filters.statuses}
              onSelect={selectKpi}
              expanded={kpiExpanded}
              onToggle={toggleKpis}
              loading={loading && data.shoots.length === 0}
              periodLabel={period.label}
              shootType={filters.shootType}
              onShootType={(value) => setFilters((current) => ({ ...current, shootType: value }))}
              typeCounts={typeCounts}
              pubShoot={filters.pubShoot}
              onPubShoot={(value) => setFilters((current) => ({ ...current, pubShoot: value }))}
              categoryCounts={categoryCounts}
            />
            )}

            {pageTab === "calendar" && (
            <div className="sc-card sc-filtercard">
              <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
              <FilterBar
                filters={filters}
                setFilters={setFilters}
                options={filterOptions}
                compact={compact}
                showRange={isList}
                range={range}
                setRange={setRange}
                activeCount={activeCount}
                onClear={() => setFilters(EMPTY_FILTERS)}
                resultCount={uniqueShoots(periodShoots).length}
                currentUserId={currentUserId}
              />
              </div>
              <div className="shrink-0 ml-auto flex items-center gap-2">
                <button
                  type="button"
                  className={`sc-btn sc-btn-sm ${selectMode ? "sc-btn-primary" : ""}`}
                  onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
                  title={selectMode ? "Exit select mode (Esc)" : "Select multiple shoots to delete"}
                  aria-pressed={selectMode}
                >
                  {selectMode ? <LuX /> : <LuListChecks />}
                  {selectMode ? "Done" : "Select"}
                </button>
              {pageTab === "calendar" && (view === "month" || view === "week") && (
                <Segmented
                  size="sm"
                  ariaLabel="Calendar detail level"
                  className="shrink-0 sc-seg-xs"
                  value={density}
                  onChange={(value) => {
                    setDensity(value);
                    writeStored(STORAGE_KEYS.density, value);
                  }}
                  options={[
                    { value: "normal", tone: "#0d9488", label: "Normal view", title: "One line per shoot: client and lead" },
                    { value: "detailed", tone: "#4f46e5", label: "Detailed view", title: "Type, time, status and lead" },
                  ]}
                />
              )}
              </div>
              </div>
              <ActiveFilterChips filters={filters} setFilters={setFilters} options={filterOptions} />
            </div>
            )}

            {data.error && (
              <Banner
                tone="#ef4444"
                icon={LuTriangleAlert}
                action={
                  <button type="button" className="sc-btn sc-btn-sm" onClick={refreshNow}>
                    Try again
                  </button>
                }
              >
                {data.error}
              </Banner>
            )}

            <div key={`${pageTab}-${view}`} className="sc-view-enter">
            {pageTab === "dashboard" && (
              <ShootDashboard
                shoots={uniqueShoots(fetchedShoots.filter((shoot) => inRange(shootKey(shoot), period)))}
                periodLabel={period.label}
                loading={loading}
                today={today}
                onOpen={openDetail}
              />
            )}
            {pageTab === "editing" && (
              <EditingTasksTab period={period} refreshToken={refreshToken} />
            )}
            {pageTab === "calendar" && view === "month" && (
              <MonthView
                cursor={cursor}
                shootsByDay={shootsByDay}
                conflicts={conflicts}
                today={today}
                onOpen={viewOpen}
                onCreate={createOnDay}
                onMoveShoot={selectMode ? undefined : moveShoot}
                canCreate={canCreate && !selectMode}
                compact={compact}
                selectedDay={selectedDay}
                onSelectDay={selectDay}
                loading={loading && data.shoots.length === 0}
              />
            )}
            {pageTab === "calendar" && view === "week" && (
              <WeekView
                cursor={cursor}
                shootsByDay={shootsByDay}
                conflicts={conflicts}
                today={today}
                onOpen={viewOpen}
                onCreate={createOnSlot}
                onMoveShoot={selectMode ? undefined : moveShoot}
                canCreate={canCreate && !selectMode}
                compact={compact}
                selectedDay={selectedDay}
                onSelectDay={selectDay}
                nowMinutes={nowMinutes}
              />
            )}
            {pageTab === "calendar" && view === "agenda" && (
              <AgendaView shoots={periodShoots} conflicts={conflicts} today={today} onOpen={viewOpen} loading={loading} filtered={activeCount > 0} />
            )}
            {pageTab === "calendar" && view === "table" && (
              <TableView
                shoots={periodShoots}
                conflicts={conflicts}
                today={today}
                onOpen={viewOpen}
                loading={loading}
                compact={compact}
                filtered={activeCount > 0}
              />
            )}
            {pageTab === "calendar" && view === "board" && (
              <Suspense fallback={<div className="sc-card p-6 text-center sc-subtle">Loading board…</div>}>
                <BoardView shoots={periodShoots} conflicts={conflicts} today={today} onOpen={viewOpen} onMove={selectMode ? () => {} : requestStatus} access={access} loading={loading} />
              </Suspense>
            )}
            {view === "deliverables" && (
              <DeliverablesTableView shoots={allShoots.shoots} loading={allShoots.key !== allKey} />
            )}

            </div>

            {!compact && pageTab === "calendar" && (view === "month" || view === "week") && legendStatuses.length > 0 && <StatusLegend statuses={legendStatuses} />}
        </>

        <ShootCalendarGuide isReadOnly={!canCreate} hasFab={canCreate} />

        {canCreate && !selectMode && (
          <button type="button" className="sc-fab" onClick={() => openCreate({ date: createDate })}>
            <LuPlus />
            Schedule
          </button>
        )}
      </div>

      {selectMode && (
        <div className="sc-selbar" role="region" aria-label="Bulk selection">
          <div className="sc-selbar-count">
            <strong>{selectedIds.size}</strong>
            <span>selected</span>
          </div>
          <button type="button" className="sc-btn sc-btn-sm" onClick={toggleAllInView} disabled={!deletableInView.length}>
            {allInViewSelected ? "Unselect all" : `Select all (${deletableInView.length})`}
          </button>
          <button type="button" className="sc-btn sc-btn-sm" onClick={() => setSelectedIds(new Set())} disabled={!selectedIds.size}>
            Clear
          </button>
          <button type="button" className="sc-btn sc-btn-sm sc-btn-danger-solid" onClick={() => setBulkOpen(true)} disabled={!selectedIds.size}>
            <LuTrash2 />
            Delete{selectedIds.size ? ` (${selectedIds.size})` : ""}
          </button>
          <button type="button" className="sc-btn sc-btn-ghost sc-btn-icon sc-btn-sm" onClick={exitSelect} aria-label="Exit select mode" title="Exit (Esc)">
            <LuX />
          </button>
        </div>
      )}

      <Suspense fallback={null}>
        {detail && detailShoot && (
          <ShootDetailDrawer
            key={`${detail.id}-${detail.tab || "overview"}`}
            shoot={detailShoot}
            initialTab={detail.tab || "overview"}
            access={access}
            currentUserId={currentUserId}
            refreshToken={refreshToken}
            onClose={() => setDetail(null)}
            onEdit={(shoot) => openPanel({ type: "schedule", mode: "edit", shoot })}
            onReschedule={(shoot) => openPanel({ type: "reschedule", shoot })}
            onReport={(shoot) => openPanel({ type: "report", shoot })}
            onStatus={requestStatus}
            onDelete={(shoot) => openPanel({ type: "delete", shoot })}
            onReshoot={openReshoot}
            onQuickContinue={quickContinue}
            onOpenShoot={openSeriesDay}
            onUpdated={(updated) => {
              putShoot(updated);
              scheduleRefresh(true);
            }}
          />
        )}

        {panel?.type === "schedule" && (
          <ScheduleDrawer
            key={panel.seq}
            mode={panel.mode}
            shoot={panel.shoot}
            initial={panel.initial}
            clients={clients}
            users={people}
            access={access}
            onClose={() => setPanel(null)}
            onSaved={handleSaved}
            onReschedule={(shoot) => openPanel({ type: "reschedule", shoot })}
          />
        )}
        {panel?.type === "reschedule" && (
          <RescheduleModal key={panel.seq} shoot={panel.shoot} users={people} initial={panel.initial} onClose={() => setPanel(null)} onDone={panelDone} />
        )}
        {panel?.type === "report" && (
          <CompletionReportModal key={panel.seq} shoot={panel.shoot} onClose={() => setPanel(null)} onDone={panelDone} />
        )}
        {panel?.type === "reason" && (
          <ReasonDialog
            key={panel.seq}
            title={panel.status === "Cancelled" ? "Cancel this shoot?" : "Postpone this shoot?"}
            subtitle={`${shootCode(panel.shoot)} · ${clientName(panel.shoot)} · ${shootTitle(panel.shoot)}`}
            label={panel.status === "Cancelled" ? "Why is the shoot cancelled?" : "Why is the shoot postponed?"}
            required
            confirmLabel={panel.status === "Cancelled" ? "Cancel shoot" : "Postpone shoot"}
            danger={panel.status === "Cancelled"}
            icon={panel.status === "Cancelled" ? LuBan : LuCirclePause}
            tone={panel.status === "Cancelled" ? "#ef4444" : "#f97316"}
            onClose={() => setPanel(null)}
            onConfirm={async (reason) => {
              const ok = await changeStatus(panel.shoot, panel.status, reason);
              if (ok) setPanel(null);
            }}
          />
        )}
      </Suspense>
      {panel?.type === "completeDeliverablesRequired" && (() => {
        const target = panel.shoot;
        const buckets = [
          { label: "Commitment", tasks: Array.isArray(target?.commitmentTasks) ? target.commitmentTasks : [] },
          { label: "Non-commitment", tasks: Array.isArray(target?.nonCommitmentTasks) ? target.nonCommitmentTasks : [] },
        ];
        const all = buckets.flatMap((b) => b.tasks).filter((t) => t.done || !t.carriedTo);
        const doneTotal = all.filter((t) => t.done).length;
        const pendingTotal = all.length - doneTotal;
        const openDeliverables = () => {
          setPanel(null);
          if (target) setDetail({ id: String(target._id), shoot: target, tab: "deliverables" });
        };
        return (
          <Modal
            open
            onClose={() => setPanel(null)}
            icon={LuClipboardCheck}
            tone="#f59e0b"
            title="Deliverables pending"
            subtitle={`${shootCode(target)} · ${clientName(target)} · ${shootTitle(target)}`}
            footer={
              <>
                <button type="button" className="sc-btn sc-btn-primary" onClick={openDeliverables}>
                  Open Deliverables
                </button>
              </>
            }
          >
            {all.length === 0 ? (
              <p className="text-sm">No deliverables added yet. Add and complete them before marking the shoot as completed.</p>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-sm">
                  <strong>{pendingTotal}</strong> of {all.length} deliverable{all.length === 1 ? "" : "s"} still pending
                  {doneTotal === 0 ? " — complete at least one before finishing the shoot." : "."}
                </p>
                {buckets.map(({ label, tasks }) => {
                  const pending = tasks.filter((t) => !t.done && !t.carriedTo);
                  if (!pending.length) return null;
                  return (
                    <div key={label}>
                      <div className="mb-1 text-[0.75rem] font-semibold uppercase tracking-wide sc-subtle">
                        {label} · {pending.length} pending
                      </div>
                      <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                        {pending.map((t, i) => (
                          <li key={`${label}-${i}`} className="flex items-start gap-2 text-sm">
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                            <span className="min-w-0 flex-1 wrap-break-word">{t.text}</span>
                            {t.category && <span className="sc-subtle text-[0.6875rem]">{t.category}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </Modal>
        );
      })()}
      <ConfirmDialog
        open={panel?.type === "deliverablesRequired"}
        onClose={() => setPanel(null)}
        onConfirm={() => {
          const targetShoot = panel?.shoot;
          setPanel(null);
          if (targetShoot) {
            setDetail({ id: String(targetShoot._id), shoot: targetShoot, tab: "deliverables" });
          }
        }}
        title="Deliverables required"
        message="Please enter Deliverables first — assign Posts, Reels, and shoot tasks before moving to In Progress."
        confirmLabel="Enter Deliverables"
        cancelLabel="Close"
      />
      <ConfirmDialog
        open={panel?.type === "briefRequired"}
        onClose={() => setPanel(null)}
        onConfirm={() => {
          const targetShoot = panel?.shoot;
          setPanel(null);
          if (targetShoot) openPanel({ type: "schedule", mode: "edit", shoot: targetShoot });
        }}
        title="Shoot Brief required"
        message="Please add Shoot Brief before Ready to Shoot"
        confirmLabel="Add Shoot Brief"
        cancelLabel="Close"
      />
      <ConfirmDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onConfirm={confirmBulkDelete}
        busy={bulkBusy}
        danger
        icon={LuTrash2}
        title={`Delete ${selectedShoots.length} shoot${selectedShoots.length === 1 ? "" : "s"}?`}
        confirmLabel={`Delete ${selectedShoots.length}`}
        message="These shoots will be permanently deleted along with their schedule, team, and activity. This can't be undone."
      >
        <ul className="sc-selbar-list">
          {selectedShoots.slice(0, 8).map((shoot) => (
            <li key={shoot._id}>
              <span className="sc-mono sc-muted">{shootCode(shoot)}</span>
              <span className="sc-truncate">{clientName(shoot)} · {shootTitle(shoot)}</span>
            </li>
          ))}
          {selectedShoots.length > 8 && <li className="sc-subtle">+ {selectedShoots.length - 8} more</li>}
        </ul>
      </ConfirmDialog>
      <ConfirmDialog
        open={panel?.type === "delete"}
        onClose={() => setPanel(null)}
        onConfirm={confirmDelete}
        busy={deleting}
        danger
        icon={LuTrash2}
        title="Delete this shoot?"
        confirmLabel="Delete shoot"
        message={
          panel?.type === "delete"
            ? `${shootCode(panel.shoot)} · ${clientName(panel.shoot)} will be permanently deleted along with its schedule, team, and activity.`
            : ""
        }
      />
    </div>
    </SelectionContext.Provider>
    </ChipDensityContext.Provider>
  );
}
