import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";

import toast from "react-hot-toast";

import {
  createUser,
  updateUser,
  deleteUser,
  relieveUser,
  reactivateUser,
  clearUserError,
} from "../../features/users/userSlice";

import { getUsersPageAPI } from "../../features/users/userApi";
import { useSocketContext } from "../../context/SocketContext";

import UserHeader from "./users/UserHeader";
import UserTable from "./users/UserTable";
import UserModal from "./users/UserModel";
import DeleteUserModal from "./users/DeleteUserModal";
import PermissionsModal from "./users/PermissionsModal";
import RelieveUserModal from "./users/RelieveUserModal";
import UserStatsCards from "./users/UserStatsCards";
import FreelancerTab from "./users/FreelancerTab";

const USERS_PER_PAGE = 10;

// Recently viewed pages (per viewer + filters). Revisits and page flips render
// instantly from here while the fresh copy loads in the background.
const USERS_PAGE_CACHE_LIMIT = 30;
const usersPageCache = new Map();
const rememberUsersPage = (key, entry) => {
  usersPageCache.delete(key);
  usersPageCache.set(key, entry);
  if (usersPageCache.size > USERS_PAGE_CACHE_LIMIT) {
    usersPageCache.delete(usersPageCache.keys().next().value);
  }
};
const toPageEntry = (key, res) => ({
  key,
  users: res?.data || [],
  total: res?.pagination?.total ?? 0,
  totalPages: res?.pagination?.totalPages ?? 1,
  filters: res?.filters || null,
  stats: res?.stats || null,
});
const isCanceledRequest = (err) => err?.code === "ERR_CANCELED" || err?.name === "CanceledError";
const ACTION_ERROR_TOAST = "users-action-error";

const AdminUsers = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  // Set when opened from a dashboard department card; overrides the saved filters
  const preset = routerLocation.state?.department ? routerLocation.state : null;

  const { users, error } = useSelector((state) => state.users);

  const { user } = useSelector((state) => state.auth);

  const deptLower = (user?.department || "").toLowerCase();
  const roleLower = (user?.role || "").toLowerCase();
  const isSocialMediaManager =
    roleLower === "socialmediamanager" ||
    roleLower === "socialmediahead" ||
    deptLower.includes("social media head") ||
    location.pathname.includes("/socialmediamanager");

  const isHr =
    roleLower === "humanresource" ||
    roleLower === "hr" ||
    deptLower.includes("hr") ||
    deptLower.includes("human resource");

  const userPerms = user?.permissions?.["manage_users"];
  const canCreate =
    !isSocialMediaManager &&
    (user?.role === "admin" ||
      user?.role === "operationmanager" ||
      userPerms === true ||
      Boolean(userPerms?.write) ||
      Boolean(userPerms?.create));
  const canUpdate =
    !isSocialMediaManager &&
    (user?.role === "admin" ||
      user?.role === "operationmanager" ||
      userPerms === true ||
      Boolean(userPerms?.update) ||
      Boolean(userPerms?.write));
  const canDelete =
    !isSocialMediaManager &&
    (user?.role === "admin" ||
      user?.role === "operationmanager" ||
      userPerms === true ||
      Boolean(userPerms?.delete) ||
      Boolean(userPerms?.write));
  const canWrite = canCreate || canUpdate || canDelete;
  const isReadOnly = isSocialMediaManager || !canWrite;

  const [activeTab, setActiveTab] = useState(
    () => (preset ? "users" : localStorage.getItem("adminUsers_tab") || "users"),
  );
  useEffect(() => {
    localStorage.setItem("adminUsers_tab", activeTab);
  }, [activeTab]);

  const [openModal, setOpenModal] = useState(false);

  const [editUser, setEditUser] = useState(null);

  const [currentPage, setCurrentPage] = useState(
    () => (preset ? 1 : parseInt(localStorage.getItem("adminUsers_currentPage")) || 1),
  );

  // Clear any previously persisted search term from localStorage
  useEffect(() => {
    localStorage.removeItem("adminUsers_searchTerm");
    return () => {
      localStorage.removeItem("adminUsers_searchTerm");
    };
  }, []);

  // Committed (already debounced) search term — the input keeps its own keystroke state
  const [searchTerm, setSearchTerm] = useState("");

  const [filterDept, setFilterDept] = useState(
    () => preset?.department || localStorage.getItem("adminUsers_filterDept") || "",
  );

  const [filterLocation, setFilterLocation] = useState(
    () => (preset ? "" : localStorage.getItem("adminUsers_filterLocation") || ""),
  );
  const [filterRelieved, setFilterRelieved] = useState(
    () => preset?.status || localStorage.getItem("adminUsers_filterRelieved") || "active",
  );

  // Apply the preset once, so a refresh keeps whatever the user picks afterwards
  useEffect(() => {
    if (preset) navigate(routerLocation.pathname, { replace: true, state: null });
  }, [preset, navigate, routerLocation.pathname]);

  useEffect(() => {
    localStorage.setItem("adminUsers_currentPage", currentPage);
    localStorage.setItem("adminUsers_filterDept", filterDept);
    localStorage.setItem("adminUsers_filterLocation", filterLocation);
    localStorage.setItem("adminUsers_filterRelieved", filterRelieved);
  }, [currentPage, filterDept, filterLocation, filterRelieved]);

  const [openDeleteModal, setOpenDeleteModal] = useState(false);

  const [userToDelete, setUserToDelete] = useState(null);

  const [openPermissionsModal, setOpenPermissionsModal] = useState(false);
  const [permissionsUser, setPermissionsUser] = useState(null);

  const [openRelieveModal, setOpenRelieveModal] = useState(false);
  const [relieveTargetUser, setRelieveTargetUser] = useState(null);
  const [relieveMode, setRelieveMode] = useState("relieve");
  const [relieveLoading, setRelieveLoading] = useState(false);

  // Filter changes go back to page 1 in the same render — no extra request for the old page
  const changeSearchTerm = useCallback(
    (value) => {
      // A trailing space isn't a new search — don't refetch or jump back to page 1
      const next = (value || "").trim();
      if (next === searchTerm) return;
      setSearchTerm(next);
      setCurrentPage(1);
    },
    [searchTerm],
  );
  const changeFilterDept = useCallback(
    (value) => {
      if (value === filterDept) return;
      setFilterDept(value);
      setCurrentPage(1);
    },
    [filterDept],
  );
  const changeFilterLocation = useCallback(
    (value) => {
      if (value === filterLocation) return;
      setFilterLocation(value);
      setCurrentPage(1);
    },
    [filterLocation],
  );
  const changeFilterRelieved = useCallback(
    (value) => {
      if (value === filterRelieved) return;
      setFilterRelieved(value);
      setCurrentPage(1);
    },
    [filterRelieved],
  );

  // SERVER-SIDE PAGE OF USERS (filter + sort + pagination run in MongoDB)
  const viewerId = user?._id || user?.id || "";
  const queryParams = useMemo(
    () => ({
      search: searchTerm.trim(),
      department: filterDept,
      location: filterLocation,
      status: filterRelieved || "active",
    }),
    [searchTerm, filterDept, filterLocation, filterRelieved],
  );
  const buildParams = useCallback((extra = {}) => ({ ...queryParams, ...extra }), [queryParams]);
  const pageKeyFor = useCallback(
    (page) => JSON.stringify([viewerId, page, queryParams]),
    [viewerId, queryParams],
  );
  const cacheKey = pageKeyFor(currentPage);

  const [result, setResult] = useState(null); // newest response
  const [fetchingKey, setFetchingKey] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reloadUsers = useCallback(() => {
    usersPageCache.clear(); // data changed — cached pages are out of date
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setFetchingKey(cacheKey);
    (async () => {
      try {
        const res = await getUsersPageAPI(
          { ...queryParams, page: currentPage, limit: USERS_PER_PAGE },
          controller.signal,
        );
        const entry = toPageEntry(cacheKey, res);
        rememberUsersPage(cacheKey, entry);
        setResult(entry);
        setLoadFailed(false);

        // Warm the next page so "Next" opens instantly
        const nextKey = pageKeyFor(currentPage + 1);
        if (currentPage < entry.totalPages && !usersPageCache.has(nextKey)) {
          getUsersPageAPI(
            { ...queryParams, page: currentPage + 1, limit: USERS_PER_PAGE },
            controller.signal,
          )
            .then((nextRes) => rememberUsersPage(nextKey, toPageEntry(nextKey, nextRes)))
            .catch(() => {});
        }
      } catch (err) {
        if (isCanceledRequest(err)) return;
        setLoadFailed(true); // stop the skeletons — show the empty state instead
        toast.error(err?.response?.data?.message || "Failed to load users");
      } finally {
        if (!controller.signal.aborted) setFetchingKey(null);
      }
    })();
    return () => controller.abort();
  }, [cacheKey, currentPage, queryParams, pageKeyFor, reloadKey]);

  // What to show: this exact page (fresh or cached), else the previous rows dimmed while loading
  const view = result?.key === cacheKey ? result : usersPageCache.get(cacheKey) || result;
  const isCurrentView = view?.key === cacheKey;
  const isFetching = fetchingKey !== null;
  const isStaleView = Boolean(view) && !isCurrentView;
  const isFirstLoad = !view && !loadFailed; // nothing to show yet
  const pageUsers = view?.users || [];
  const pageMeta = { total: view?.total ?? 0, totalPages: view?.totalPages ?? 1 };
  const filterOptions = view?.filters || { departments: null, locations: null };

  // ERROR
  useEffect(() => {
    if (error) {
      toast.error(error, { id: ACTION_ERROR_TOAST });

      dispatch(clearUserError());
    }
  }, [error, dispatch]);

  // CREATE USER
  const handleCreateUser = async (userData) => {
    try {
      await dispatch(createUser(userData)).unwrap();

      toast.success("User Created Successfully");

      setOpenModal(false);
      setEditUser(null);
      reloadUsers();
    } catch (err) {
      // Handled by global state error listener
    }
  };

  const handleUpdateUser = async (userData) => {
    try {
      const targetId = editUser?._id;
      if (!targetId) return;

      await dispatch(
        updateUser({
          id: targetId,
          userData,
        }),
      ).unwrap();

      toast.success("User Updated Successfully");
      reloadUsers();

      setOpenModal(false);
      setEditUser(null);
    } catch (err) {
      // Handled by global state error listener
    }
  };

  // Permissions always go to the user the permissions modal was opened for
  // (never a leftover edit-modal user)
  const handleUpdatePermissions = async (permissions) => {
    try {
      const targetId = permissionsUser?._id;
      if (!targetId) return;

      await dispatch(
        updateUser({
          id: targetId,
          userData: { permissions },
        }),
      ).unwrap();

      toast.success("User Updated Successfully");
      reloadUsers();

      setOpenPermissionsModal(false);
      setPermissionsUser(null);
    } catch {
      // Handled by global state error listener
    }
  };

  // REQUEST DELETE (OPEN MODAL)
  const requestDeleteUser = useCallback((userToDeleteItem) => {
    if (
      userToDeleteItem?.role === "admin" ||
      userToDeleteItem?.role?.toLowerCase() === "admin"
    ) {
      toast.error("Admin user cannot be deleted.");
      return;
    }
    setUserToDelete(userToDeleteItem);
    setOpenDeleteModal(true);
  }, []);

  // DELETE USER (FINAL CONFIRMATION)
  const handleDeleteUser = async () => {
    try {
      await dispatch(deleteUser(userToDelete._id)).unwrap();

      toast.success("User Deleted Successfully");
      reloadUsers();

      setOpenDeleteModal(false);
      setUserToDelete(null);
    } catch (err) {
      // Handled by global state error listener
    }
  };

  // RELIEVE USER MODAL TRIGGER
  const handleRequestRelieve = useCallback((user) => {
    setRelieveTargetUser(user);
    setRelieveMode("relieve");
    setOpenRelieveModal(true);
  }, []);

  // REACTIVATE USER MODAL TRIGGER
  const handleRequestReactivate = useCallback((user) => {
    setRelieveTargetUser(user);
    setRelieveMode("reactivate");
    setOpenRelieveModal(true);
  }, []);

  // CONFIRM RELIEVE / REACTIVATE
  const handleConfirmRelieve = async (user, reason) => {
    setRelieveLoading(true);
    try {
      if (relieveMode === "relieve") {
        await dispatch(relieveUser({ id: user._id, reason })).unwrap();
        toast.success("User has been successfully relieved.");
      } else {
        await dispatch(reactivateUser(user._id)).unwrap();
        toast.success("User has been successfully reactivated.");
      }
      setOpenRelieveModal(false);
      setRelieveTargetUser(null);
      reloadUsers();
    } catch (err) {
      // Same toast id as the global listener, so the error shows once
      toast.error(err || "Action failed", { id: ACTION_ERROR_TOAST });
    } finally {
      setRelieveLoading(false);
    }
  };

  // PAGINATION (totals come from the server)
  const totalPages = pageMeta.totalPages;
  const totalEntries = pageMeta.total;

  // Clamp the page if rows were removed / filters shrank the result set
  useEffect(() => {
    if (isCurrentView && !isFetching && currentPage > totalPages) {
      setCurrentPage(Math.max(totalPages, 1));
    }
  }, [totalPages, currentPage, isCurrentView, isFetching]);

  const startIndex = (currentPage - 1) * USERS_PER_PAGE;
  const startEntry = totalEntries === 0 ? 0 : startIndex + 1;
  const endEntry = Math.min(startIndex + pageUsers.length, totalEntries);

  // Presence is only read when exporting — keep it in a ref so the export handler stays stable
  const { isOnline } = useSocketContext() || { isOnline: () => false };
  const isOnlineRef = useRef(isOnline);
  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  // EXCEL EXPORT HANDLER
  const handleExportExcel = useCallback(async () => {
    const checkUserOnline = (u) => {
      if (!u) return false;
      const uid = (u._id || u.id)?.toString();
      if (!uid) return false;
      if (isOnlineRef.current && isOnlineRef.current(uid)) return true;
      return u.presenceStatus === "online";
    };

    let dataToExport = [];
    try {
      const res = await getUsersPageAPI(buildParams({ all: true }));
      dataToExport = res.data || [];
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to export users");
      return;
    }

    if (!dataToExport || dataToExport.length === 0) {
      toast.error("No users found to export");
      return;
    }

    const headers = [
      "User Name",
      "Email Address",
      "Password",
      "Phone Number",
      "Role",
      "Department",
      "Location",
      "Employment Status",
      "Presence",
      "Joined Date",
      "Relieved Date",
      "Relieve Reason",
    ];

    const escapeCsv = (str) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = dataToExport.map((u) => {
      const roleMap = {
        admin: "Admin",
        operationmanager: "Operations Manager",
        humanresource: "Human Resource",
        team: "Team Member",
      };
      const roleStr = roleMap[u.role] || u.role || "Team Member";

      const isRelieved =
        u.employmentStatus === "relieved" || u.accountStatus === "inactive";
      const empStatusStr = isRelieved ? "Relieved" : "Active";

      const online = checkUserOnline(u);
      const presenceStr = isRelieved
        ? "Relieved"
        : online
          ? "Online"
          : "Offline";

      const phoneStr = u.profile?.phone || "-";

      const joinedDate = u.createdAt
        ? new Date(u.createdAt).toLocaleDateString("en-US", {
            month: "short",
            day: "2-digit",
            year: "numeric",
          })
        : "-";

      const relievedDate = u.relievedAt
        ? new Date(u.relievedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "2-digit",
            year: "numeric",
          })
        : "-";

      const relieveReason = u.relievedReason || u.relieveReason || "-";

      return [
        escapeCsv(u.name || "-"),
        escapeCsv(u.email || "-"),
        escapeCsv(
          isHr && (u.role === "admin" || u.role?.toLowerCase() === "admin")
            ? "-"
            : u.plainPassword || "-",
        ),
        escapeCsv(phoneStr),
        escapeCsv(roleStr),
        escapeCsv(u.department || "-"),
        escapeCsv(u.location || "-"),
        escapeCsv(empStatusStr),
        escapeCsv(presenceStr),
        escapeCsv(joinedDate),
        escapeCsv(relievedDate),
        escapeCsv(relieveReason),
      ].join(",");
    });

    const csvContent =
      "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const filterTag = filterDept
      ? `_${filterDept.replace(/[^a-zA-Z0-9]/g, "_")}`
      : "";
    const todayStr = new Date().toISOString().split("T")[0];
    const fileName = `Users_List${filterTag}_${todayStr}.csv`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${dataToExport.length} users to Excel!`);
  }, [buildParams, isHr, filterDept]);

  return (
    <div className="w-full">
      {/* TABS */}
      <div className="flex gap-1 mb-4 border-b border-slate-200 dark:border-slate-800">
        {[
          ["users", "Users"],
          ["freelancers", "Freelancers"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2 -mb-px text-xs font-bold border-0 border-b-2 cursor-pointer transition-colors ${
              activeTab === key
                ? "border-solid border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-solid border-transparent theme-text-secondary hover:text-blue-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "freelancers" ? (
        <FreelancerTab canCreate={canCreate} canUpdate={canUpdate} canDelete={canDelete} />
      ) : (
      <>
      {/* SUMMARY CARDS (follow the search / department / location filters) */}
      <UserStatsCards
        stats={view?.stats || null}
        loading={isFirstLoad}
        refreshing={isStaleView && isFetching}
        status={filterRelieved || "active"}
        onStatusChange={changeFilterRelieved}
        filterDept={filterDept}
        onDeptChange={changeFilterDept}
      />

      {/* HEADER */}
      <UserHeader
        users={users}
        departments={filterOptions.departments}
        locations={filterOptions.locations}
        setOpenModal={setOpenModal}
        setEditUser={setEditUser}
        searchTerm={searchTerm}
        setSearchTerm={changeSearchTerm}
        filterDept={filterDept}
        setFilterDept={changeFilterDept}
        filterLocation={filterLocation}
        setFilterLocation={changeFilterLocation}
        filterRelieved={filterRelieved}
        setFilterRelieved={changeFilterRelieved}
        isReadOnly={isReadOnly}
        canCreate={canCreate}
        onExportExcel={handleExportExcel}
      />

      {/* Previous rows stay visible (dimmed) while a new filter/page loads — no blank flash */}
      <div
        className={`transition-opacity duration-200 ${
          isStaleView && isFetching ? "opacity-60 pointer-events-none" : "opacity-100"
        }`}
        aria-busy={isFetching}
      >
        <UserTable
          users={pageUsers}
          loading={isFirstLoad}
          handleDeleteUser={requestDeleteUser}
          handleRequestRelieve={handleRequestRelieve}
          handleRequestReactivate={handleRequestReactivate}
          setOpenModal={setOpenModal}
          setEditUser={setEditUser}
          isReadOnly={isReadOnly}
          setOpenPermissionsModal={setOpenPermissionsModal}
          setPermissionsUser={setPermissionsUser}
        />
      </div>

      {/* PAGINATION & COUNT */}
      {totalEntries > 0 && (
        <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4 px-1 sm:px-2">
          {/* Count Details */}
          <p className="theme-text-secondary text-xs sm:text-[13px] font-medium order-2 sm:order-1 text-center sm:text-left">
            Showing{" "}
            <span className="theme-text-primary font-semibold">
              {startEntry}
            </span>{" "}
            to{" "}
            <span className="theme-text-primary font-semibold">{endEntry}</span>{" "}
            of{" "}
            <span className="theme-text-primary font-semibold">
              {totalEntries}
            </span>{" "}
            entries
          </p>

          {/* Pagination Buttons */}
          {totalPages > 1 && (() => {
            const getPages = () => {
              if (totalPages <= 7) {
                return Array.from({ length: totalPages }, (_, i) => i + 1);
              }
              if (currentPage <= 3) {
                return [1, 2, 3, 4, "...", totalPages];
              }
              if (currentPage >= totalPages - 2) {
                return [1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
              }
              return [1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages];
            };
            const pages = getPages();

            return (
              <div className="flex items-center gap-1.5 order-1 sm:order-2 overflow-x-auto pb-1 sm:pb-0 w-full sm:w-auto justify-center">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((prev) => prev - 1)}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-100 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-all cursor-pointer"
                  title="Previous page"
                >
                  <FiChevronLeft size={15} />
                </button>

                {pages.map((item, idx) =>
                  item === "..." ? (
                    <span
                      key={`dots-${idx}`}
                      className="w-6 text-center text-xs font-bold text-slate-500 dark:text-slate-300 select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      onClick={() => setCurrentPage(item)}
                      className={`
                        w-8 h-8
                        rounded-xl
                        font-bold
                        text-xs
                        transition-all
                        flex-shrink-0
                        cursor-pointer
                        ${
                          currentPage === item
                            ? "dashboard-btn-primary shadow-sm"
                            : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                        }
                      `}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((prev) => prev + 1)}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-100 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-all cursor-pointer"
                  title="Next page"
                >
                  <FiChevronRight size={15} />
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* MODAL */}
      <UserModal
        openModal={openModal}
        setOpenModal={setOpenModal}
        handleCreateUser={handleCreateUser}
        handleUpdateUser={handleUpdateUser}
        editUser={editUser}
        setEditUser={setEditUser}
        users={users}
      />

      {/* DELETE MODAL */}
      <DeleteUserModal
        open={openDeleteModal}
        setOpen={setOpenDeleteModal}
        onConfirm={handleDeleteUser}
        user={userToDelete}
      />

      {/* RELIEVE / REACTIVATE MODAL */}
      <RelieveUserModal
        open={openRelieveModal}
        setOpen={setOpenRelieveModal}
        onConfirm={handleConfirmRelieve}
        user={relieveTargetUser}
        mode={relieveMode}
        loading={relieveLoading}
      />

      {/* PERMISSIONS MODAL */}
      <PermissionsModal
        open={openPermissionsModal}
        setOpen={setOpenPermissionsModal}
        user={permissionsUser}
        handleUpdateUser={handleUpdatePermissions}
      />
      </>
      )}
    </div>
  );
};

export default AdminUsers;
