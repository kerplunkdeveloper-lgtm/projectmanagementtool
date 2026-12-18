import { useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  LuBriefcase,
  LuBuilding2,
  LuCircleCheck,
  LuClock,
  LuCompass,
  LuFileText,
  LuGraduationCap,
  LuIndianRupee,
  LuLink,
  LuLoaderCircle,
  LuMail,
  LuMapPin,
  LuPhone,
  LuShieldCheck,
  LuUser,
} from "react-icons/lu";
import { publicApply } from "../../services/candidateService";
import DesignationSelect from "./DesignationSelect";

const SOURCES = ["Walk-in", "Referral", "Naukri", "LinkedIn", "Indeed", "Instagram", "Google", "Meta Ads", "Website", "Other"];
const EMPTY = {
  fullName: "",
  email: "",
  mobile: "",
  designation: "",
  source: "",
  location: "",
  noticePeriod: "",
  currentSalary: "",
  portfolioLink: "",
  resumeLink: "",
  experienceYears: "",
  expectedSalary: "",
  website: "",
  experienceType: "Fresher",
  currentCompany: "",
};

const fieldCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50/70 !pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all hover:border-emerald-300 focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-600/12";

const Field = ({ label, required, hint, icon: Icon, children }) => (
  <label className="block">
    <span className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
      <span>
        {label}
        {required && <span className="text-emerald-600 ml-0.5">*</span>}
      </span>
    </span>
    <div className="relative">
      {Icon && (
        <Icon
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
        />
      )}
      {children}
    </div>
    {hint && <span className="mt-1.5 block text-[11.5px] leading-snug text-slate-500">{hint}</span>}
  </label>
);

const SectionTitle = ({ step, title }) => (
  <div className="flex items-center gap-2 pt-1">
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">
      {step}
    </span>
    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h2>
    <div className="h-px flex-1 bg-slate-100" />
  </div>
);

// Public page opened when a candidate scans the QR code. No login needed.
const CandidateApply = () => {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (form.mobile.replace(/\D/g, "").length < 10) return toast.error("Enter a valid 10 digit mobile number");
    setBusy(true);
    try {
      const res = await publicApply(form);
      setDone({
        message: res.message || "Thank you for submitting! Your registration details have been received.",
        name: form.fullName,
        designation: form.designation,
      });
      setForm(EMPTY);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not submit. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-100/80 via-slate-50 to-teal-50/70 px-3 py-5 sm:px-6 sm:py-10 flex items-start sm:items-center justify-center">
      <Toaster position="top-center" />
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white border border-emerald-100/80 shadow-[0_24px_60px_-18px_rgba(6,95,70,0.22)]">
        {/* Hero Header */}
        <div className="relative overflow-hidden bg-linear-to-br from-emerald-800 via-emerald-700 to-teal-600 px-5 pt-6 pb-5 sm:px-8 sm:pt-7 sm:pb-6 text-white">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-12 h-32 w-32 rounded-full bg-teal-300/15 blur-xl" />
          <div className="relative">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Candidate Registration</h1>
            <p className="mt-1 text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
              Fill in your details. Our HR team will get in touch with you.
            </p>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={submit} className="px-5 py-5 sm:px-8 sm:py-7 space-y-5">
          {/* Step 1: Personal Details */}
          <div className="space-y-3.5">
            <SectionTitle step="1" title="Personal Details" />
            <Field label="Full Name" required icon={LuUser}>
              <input
                className={`${fieldCls} pl-10`}
                required
                maxLength={100}
                placeholder="Enter your full name"
                value={form.fullName}
                onChange={set("fullName")}
                autoComplete="name"
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Email Address" required icon={LuMail}>
                <input
                  className={`${fieldCls} pl-10`}
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={set("email")}
                  autoComplete="email"
                />
              </Field>
              <Field label="Phone Number" required icon={LuPhone}>
                <input
                  className={`${fieldCls} pl-10`}
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={15}
                  placeholder="10-digit mobile"
                  value={form.mobile}
                  onChange={set("mobile")}
                  autoComplete="tel"
                />
              </Field>
            </div>
            <Field label="Current Location" required icon={LuMapPin}>
              <input
                className={`${fieldCls} pl-10`}
                required
                maxLength={100}
                placeholder="City / Area (e.g. Chennai)"
                value={form.location}
                onChange={set("location")}
              />
            </Field>
          </div>

          {/* Step 2: Role & Experience */}
          <div className="space-y-3.5">
            <SectionTitle step="2" title="Role & Experience" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Applying For" required icon={LuBriefcase}>
                <DesignationSelect
                  className={`${fieldCls} pl-10`}
                  required
                  value={form.designation}
                  onChange={set("designation")}
                />
              </Field>
              <Field label="How did you find us?" required icon={LuCompass}>
                <select className={`${fieldCls} pl-10`} required value={form.source} onChange={set("source")}>
                  <option value="">Select source</option>
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </Field>
            </div>

            {/* Segmented Fresher / Experienced Toggle */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Experience Level <span className="text-emerald-600">*</span>
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                {[
                  { value: "Fresher", label: "Fresher", icon: LuGraduationCap },
                  { value: "Experienced", label: "Experienced", icon: LuBriefcase },
                ].map((opt) => {
                  const active = form.experienceType === opt.value;
                  const OptIcon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          experienceType: opt.value,
                          ...(opt.value === "Fresher"
                            ? { experienceYears: "", currentCompany: "", noticePeriod: "", currentSalary: "" }
                            : {}),
                        }))
                      }
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200/80"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <OptIcon size={15} />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.experienceType === "Experienced" && (
              <div className="space-y-3.5 rounded-2xl border border-emerald-100 bg-emerald-50/35 p-3.5 sm:p-4">
                <Field label="Current Company" required icon={LuBuilding2}>
                  <input
                    className={`${fieldCls} pl-10 bg-white`}
                    required
                    maxLength={100}
                    placeholder="Company name"
                    value={form.currentCompany}
                    onChange={set("currentCompany")}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Experience (yrs)" required icon={LuBriefcase}>
                    <input
                      className={`${fieldCls} pl-10 bg-white`}
                      type="number"
                      min="0"
                      max="60"
                      step="any"
                      required
                      placeholder="e.g. 2.5"
                      value={form.experienceYears}
                      onChange={set("experienceYears")}
                    />
                  </Field>
                  <Field label="Notice Period" required icon={LuClock}>
                    <input
                      className={`${fieldCls} pl-10 bg-white`}
                      maxLength={50}
                      required
                      placeholder="e.g. 30 days"
                      value={form.noticePeriod}
                      onChange={set("noticePeriod")}
                    />
                  </Field>
                </div>
                <Field label="Current Salary (₹/month)" required icon={LuIndianRupee}>
                  <input
                    className={`${fieldCls} pl-10 bg-white`}
                    type="number"
                    min="0"
                    required
                    placeholder="e.g. 25000"
                    value={form.currentSalary}
                    onChange={set("currentSalary")}
                  />
                </Field>
              </div>
            )}

            <Field label="Expected Salary (₹/month)" required icon={LuIndianRupee}>
              <input
                className={`${fieldCls} pl-10`}
                type="number"
                min="0"
                required
                placeholder="e.g. 30000"
                value={form.expectedSalary}
                onChange={set("expectedSalary")}
              />
            </Field>
          </div>

          {/* Step 3: Portfolio & Resume */}
          <div className="space-y-3.5">
            <SectionTitle step="3" title="Portfolio & Resume" />
            <Field label="Portfolio / Work Link" required icon={LuLink}>
              <input
                className={`${fieldCls} pl-10`}
                type="url"
                required
                placeholder="https://..."
                value={form.portfolioLink}
                onChange={set("portfolioLink")}
              />
            </Field>
            <Field
              label="Resume (Google Drive Link)"
              required
              icon={LuFileText}
              hint='Upload your resume to Google Drive, set sharing to "Anyone with the link", and paste the URL.'
            >
              <input
                className={`${fieldCls} pl-10`}
                type="url"
                required
                placeholder="https://drive.google.com/..."
                value={form.resumeLink}
                onChange={set("resumeLink")}
              />
            </Field>
          </div>

          {/* Honeypot: hidden from people, bots fill it */}
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.website} onChange={set("website")} />

          {/* Submit */}
          <div className="pt-1 space-y-2.5">
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-linear-to-b from-emerald-600 to-emerald-700 hover:from-emerald-600 hover:to-emerald-800 active:scale-[0.99] shadow-lg shadow-emerald-700/25 disabled:opacity-50 text-white font-semibold text-sm py-3.5 transition-all cursor-pointer"
            >
              {busy && <LuLoaderCircle size={17} className="animate-spin" />}
              {busy ? "Submitting Application..." : "Submit Application"}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <LuShieldCheck size={13} className="text-emerald-600" />
              Your information is kept confidential with our HR team.
            </p>
          </div>
        </form>
      </div>

      {/* Success Modal */}
      {done && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-success-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border border-emerald-100 shadow-2xl p-6 sm:p-7 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/70">
              <LuCircleCheck size={36} />
            </div>
            <h2 id="apply-success-title" className="mt-4 text-xl font-bold tracking-tight text-slate-900">
              Application Received!
            </h2>
            {done.name && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                {done.name}{done.designation ? ` · ${done.designation}` : ""}
              </p>
            )}
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{done.message}</p>
            <p className="mt-1.5 text-xs text-slate-400">
              Our HR team will review your profile and reach out to you shortly.
            </p>
            <button
              type="button"
              onClick={() => setDone(null)}
              className="mt-6 w-full rounded-xl bg-linear-to-b from-emerald-600 to-emerald-700 hover:from-emerald-600 hover:to-emerald-800 shadow-md shadow-emerald-700/25 text-white font-semibold text-sm py-3 transition-colors cursor-pointer"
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
