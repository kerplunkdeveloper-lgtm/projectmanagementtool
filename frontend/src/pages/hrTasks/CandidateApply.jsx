import { useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import { FiCheckCircle } from "react-icons/fi";
import { publicApply } from "../../services/candidateService";
import DesignationSelect from "./DesignationSelect";

const EMPTY = { fullName: "", email: "", mobile: "", designation: "", location: "", noticePeriod: "", currentSalary: "", portfolioLink: "", resumeLink: "", experienceYears: "", expectedSalary: "", website: "", experienceType: "Fresher", currentCompany: "" };

const inputCls =
  "w-full rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-emerald-900/35 outline-none transition-all hover:border-emerald-300 focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-600/15";

// Public page opened when a candidate scans the QR code. No login needed.
const CandidateApply = () => {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (form.mobile.replace(/\D/g, "").length < 10) return toast.error("Enter a valid 10 digit mobile number");
    setBusy(true);
    try {
      const res = await publicApply(form);
      setDone(res.message || "Thank you for submitting! Your registration details have been received.");
      setForm(EMPTY);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not submit. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-emerald-100 via-teal-50 to-sky-100 flex items-center justify-center p-4">
      <Toaster position="top-center" />
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white border border-emerald-100 shadow-[0_20px_60px_-20px_rgba(5,120,90,0.35)] p-6 sm:p-8">
        <form onSubmit={submit} className="space-y-4">
            <div className="-mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-2 px-6 sm:px-8 py-6 bg-linear-to-br from-emerald-700 via-emerald-600 to-teal-600 text-white">
              <h1 className="text-xl font-bold tracking-tight">Candidate Registration</h1>
              <p className="mt-1 text-sm text-emerald-50/90">Fill in your details. Our HR team will get in touch with you.</p>
            </div>
            <label className="block text-xs font-semibold text-emerald-900">
              Full Name *
              <input className={`${inputCls} mt-1`} required maxLength={100} value={form.fullName} onChange={set("fullName")} autoComplete="name" />
            </label>
            <label className="block text-xs font-semibold text-emerald-900">
              Email *
              <input className={`${inputCls} mt-1`} type="email" required value={form.email} onChange={set("email")} autoComplete="email" />
            </label>
            <label className="block text-xs font-semibold text-emerald-900">
              Phone Number *
              <input className={`${inputCls} mt-1`} type="tel" inputMode="numeric" required maxLength={15} value={form.mobile} onChange={set("mobile")} autoComplete="tel" />
            </label>
            <label className="block text-xs font-semibold text-emerald-900">
              Designation (applying for) *
              <DesignationSelect className={`${inputCls} mt-1`} required value={form.designation} onChange={set("designation")} />
            </label>
            <label className="block text-xs font-semibold text-emerald-900">
              Fresher / Experienced *
              <select
                className={`${inputCls} mt-1`}
                value={form.experienceType}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    experienceType: val,
                    ...(val === "Fresher" ? { experienceYears: "", currentCompany: "", noticePeriod: "", currentSalary: "" } : {}),
                  }));
                }}
              >
                <option>Fresher</option>
                <option>Experienced</option>
              </select>
            </label>
            {form.experienceType === "Experienced" && (
              <label className="block text-xs font-semibold text-emerald-900">
                Current Company *
                <input className={`${inputCls} mt-1`} required maxLength={100} value={form.currentCompany} onChange={set("currentCompany")} />
              </label>
            )}
            <div className={form.experienceType === "Experienced" ? "grid grid-cols-2 gap-3" : ""}>
              {form.experienceType === "Experienced" && (
                <label className="block text-xs font-semibold text-emerald-900">
                  Experience (years) *
                  <input className={`${inputCls} mt-1`} type="number" min="0" max="60" step="any" required value={form.experienceYears} onChange={set("experienceYears")} />
                </label>
              )}
              <label className="block text-xs font-semibold text-emerald-900">
                Expected Salary (₹/month) *
                <input className={`${inputCls} mt-1`} type="number" min="0" required value={form.expectedSalary} onChange={set("expectedSalary")} />
              </label>
            </div>
            <label className="block text-xs font-semibold text-emerald-900">
              Current Location *
              <input className={`${inputCls} mt-1`} required maxLength={100} value={form.location} onChange={set("location")} />
            </label>
            {form.experienceType === "Experienced" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-emerald-900">
                  Notice Period *
                  <input className={`${inputCls} mt-1`} maxLength={50} required placeholder="e.g. 30 days" value={form.noticePeriod} onChange={set("noticePeriod")} />
                </label>
                <label className="block text-xs font-semibold text-emerald-900">
                  Current Salary (₹/month) *
                  <input className={`${inputCls} mt-1`} type="number" min="0" required value={form.currentSalary} onChange={set("currentSalary")} />
                </label>
              </div>
            )}
            <label className="block text-xs font-semibold text-emerald-900">
              Portfolio Link *
              <input className={`${inputCls} mt-1`} type="url" required placeholder="https://..." value={form.portfolioLink} onChange={set("portfolioLink")} />
            </label>
            <label className="block text-xs font-semibold text-emerald-900">
              Resume (Google Drive link) *
              <input className={`${inputCls} mt-1`} type="url" required placeholder="https://drive.google.com/..." value={form.resumeLink} onChange={set("resumeLink")} />
              <span className="block mt-1 font-normal text-[11px] text-emerald-800/60">Upload your resume to Google Drive, set sharing to &quot;Anyone with the link&quot; and paste the link.</span>
            </label>
            {/* Honeypot: hidden from people, bots fill it */}
            <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.website} onChange={set("website")} />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-linear-to-b from-emerald-600 to-emerald-700 hover:from-emerald-600 hover:to-emerald-800 shadow-lg shadow-emerald-700/30 disabled:opacity-50 text-white font-semibold text-sm py-3 transition-colors"
            >
              {busy ? "Submitting..." : "Submit"}
            </button>
          </form>
      </div>
      {done && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-success-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border border-emerald-100 shadow-2xl p-6 sm:p-7 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
              <FiCheckCircle size={36} />
            </div>
            <h2 id="apply-success-title" className="mt-4 text-xl font-black tracking-tight text-slate-900">
              Thank You for Submitting!
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {done}
            </p>
            <p className="mt-1.5 text-xs text-slate-400">
              Our HR team will review your profile and reach out to you shortly.
            </p>
            <button
              type="button"
              onClick={() => setDone("")}
              className="mt-6 w-full rounded-xl bg-linear-to-b from-emerald-600 to-emerald-700 hover:from-emerald-600 hover:to-emerald-800 shadow-md shadow-emerald-700/25 text-white font-semibold text-sm py-2.5 transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CandidateApply;
