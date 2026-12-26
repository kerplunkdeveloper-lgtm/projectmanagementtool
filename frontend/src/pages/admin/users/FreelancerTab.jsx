import React, { useCallback, useEffect, useState } from "react";
import { FiChevronLeft, FiChevronRight, FiEdit2, FiPlus, FiSearch, FiTrash2, FiX } from "react-icons/fi";
import toast from "react-hot-toast";
import axiosInstance from "../../../services/axiosInstance";
import DeleteUserModal from "./DeleteUserModal";

const PER_PAGE = 10;
const DEFAULT_DEPARTMENTS = ["Cinematographer Freelancer"];
const ADD_NEW = "__add_new__";
const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{6,18}$/;
const errorText = (err, fallback) => err?.response?.data?.message || fallback;

const FreelancerModal = ({ freelancer, departments, onClose, onSaved }) => {
  const [name, setName] = useState(freelancer?.name || "");
  const [phone, setPhone] = useState(freelancer?.phone || "");
  const [department, setDepartment] = useState(freelancer?.department || "");
  const [isCustom, setIsCustom] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Name is required");
    if (!PHONE_PATTERN.test(phone.trim())) return toast.error("Enter a valid phone number");

    // typed name that already exists (any letter case) reuses the existing spelling
    const typed = department.trim();
    if (isCustom && !typed) return toast.error("Enter the department name");
    const finalDepartment = departments.find((d) => d.toLowerCase() === typed.toLowerCase()) || typed;

    setSaving(true);
    try {
      const payload = { name: name.trim(), phone: phone.trim(), department: finalDepartment };
      if (freelancer) await axiosInstance.put(`/users/freelancers/${freelancer._id}`, payload);
      else await axiosInstance.post("/users/freelancers", payload);
      toast.success(freelancer ? "Freelancer updated" : "Freelancer added");
      onSaved(!freelancer);
    } catch (err) {
      toast.error(errorText(err, "Failed to save freelancer"));
      setSaving(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a2234] text-sm text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/40";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#111827] w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 dark:text-white">
            {freelancer ? "Edit Freelancer" : "Add Freelancer"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-rose-500 cursor-pointer">
            <FiX size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            Name
            <input autoFocus value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            Phone Number
            <input type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            Department
            <select
              value={isCustom ? ADD_NEW : department}
              onChange={(e) => {
                const custom = e.target.value === ADD_NEW;
                setIsCustom(custom);
                setDepartment(custom ? "" : e.target.value);
              }}
              className={`${inputClass} mt-1 cursor-pointer`}
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              <option value={ADD_NEW}>+ Add new department</option>
            </select>
          </label>
          {isCustom && (
            <input
              autoFocus
              aria-label="New department name"
              placeholder="Type new department"
              value={department}
              maxLength={100}
              onChange={(e) => setDepartment(e.target.value)}
              className={inputClass}
            />
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-60 cursor-pointer border-0">
            {saving ? "Saving..." : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
};

const FreelancerTab = ({ canCreate, canUpdate, canDelete }) => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null); // null = closed, { freelancer } = open
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await axiosInstance.get("/users/freelancers");
      setList(res.data?.data || []);
    } catch (err) {
      toast.error(errorText(err, "Failed to load freelancers"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    try {
      await axiosInstance.delete(`/users/freelancers/${toDelete._id}`);
      toast.success("Freelancer deleted");
      setToDelete(null);
      load();
    } catch (err) {
      toast.error(errorText(err, "Failed to delete freelancer"));
    }
  };

  // defaults + every custom department already saved on a freelancer
  const departments = [...new Set([...DEFAULT_DEPARTMENTS, ...list.map((f) => f.department).filter(Boolean)])];
  const term = search.trim().toLowerCase();
  const filtered = term
    ? list.filter((f) => f.name.toLowerCase().includes(term) || f.phone.includes(term) || (f.department || "").toLowerCase().includes(term))
    : list;
  const totalPages = Math.max(Math.ceil(filtered.length / PER_PAGE), 1);
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PER_PAGE;
  const rows = filtered.slice(startIndex, startIndex + PER_PAGE);
  const showActions = canUpdate || canDelete;
  const pageBtn =
    "w-8 h-8 flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-100 disabled:opacity-40 cursor-pointer";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5 mb-4">
        <div className="flex items-center flex-1 min-w-[200px] h-9 bg-slate-100/90 dark:bg-[#1a2234] rounded-lg px-3 border border-slate-200/80 dark:border-0">
          <FiSearch size={14} className="text-slate-400 shrink-0 mr-2.5" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, phone or department..."
            className="w-full !bg-transparent !p-0 !border-0 text-xs font-medium text-slate-800 dark:text-white outline-none"
          />
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setModal({ freelancer: null })}
            className="h-9 bg-blue-600 hover:bg-blue-500 text-white px-4 rounded-lg flex items-center gap-2 text-xs font-bold shrink-0 cursor-pointer border-0"
          >
            <FiPlus size={14} />
            Add Freelancer
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200/90 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-blue-600 text-white text-[11px] font-bold uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 w-16">S.No</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Phone Number</th>
              <th className="px-4 py-3">Department</th>
              {showActions && <th className="px-4 py-3 w-28">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={showActions ? 5 : 4} className="px-4 py-10 text-center text-slate-400">
                  {loading ? "Loading..." : "No freelancers found"}
                </td>
              </tr>
            ) : (
              rows.map((f, i) => (
                <tr key={f._id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5">{startIndex + i + 1}</td>
                  <td className="px-4 py-2.5 font-semibold">{f.name}</td>
                  <td className="px-4 py-2.5">{f.phone}</td>
                  <td className="px-4 py-2.5">{f.department || "—"}</td>
                  {showActions && (
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1.5">
                        {canUpdate && (
                          <button type="button" title="Edit" onClick={() => setModal({ freelancer: f })} className="w-7 h-7 rounded-lg flex items-center justify-center bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 cursor-pointer">
                            <FiEdit2 size={12} />
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" title="Delete" onClick={() => setToDelete(f)} className="w-7 h-7 rounded-lg flex items-center justify-center bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 cursor-pointer">
                            <FiTrash2 size={12} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-xs font-semibold theme-text-secondary">
          <button type="button" title="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className={pageBtn}>
            <FiChevronLeft size={15} />
          </button>
          {currentPage} / {totalPages}
          <button type="button" title="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} className={pageBtn}>
            <FiChevronRight size={15} />
          </button>
        </div>
      )}

      {modal && (
        <FreelancerModal
          freelancer={modal.freelancer}
          departments={departments}
          onClose={() => setModal(null)}
          onSaved={(isNew) => {
            setModal(null);
            if (isNew) {
              setSearch("");
              setPage(1);
            }
            load();
          }}
        />
      )}

      <DeleteUserModal open={Boolean(toDelete)} setOpen={() => setToDelete(null)} onConfirm={handleDelete} user={toDelete} />
    </div>
  );
};

export default FreelancerTab;
