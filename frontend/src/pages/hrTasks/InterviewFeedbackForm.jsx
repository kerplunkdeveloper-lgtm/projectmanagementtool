import { useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import { FiCheckCircle, FiStar } from "react-icons/fi";
import { submitInterviewFeedback } from "../../services/interviewFeedbackService";

const EMPTY = { name: "", phone: "", rating: 0, feedback: "", website: "" };
const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

const inputCls =
  "w-full rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-indigo-900/35 outline-none transition-all hover:border-indigo-300 focus:border-indigo-600 focus:bg-white focus:ring-4 focus:ring-indigo-600/15";

// Public page opened when a candidate scans the Interview Feedback QR. No login needed.
const InterviewFeedbackForm = () => {
  const [form, setForm] = useState(EMPTY);
  const [hover, setHover] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const shown = hover || form.rating;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (form.phone.replace(/\D/g, "").length < 10) return toast.error("Enter a valid 10 digit phone number");
    if (!form.rating) return toast.error("Please select a star rating");
    setBusy(true);
    try {
      const res = await submitInterviewFeedback(form);
      setDone(res.message || "Thank you for your feedback!");
      setForm(EMPTY);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not submit. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-indigo-100 via-violet-50 to-sky-100 flex items-center justify-center p-4">
      <Toaster position="top-center" />
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white border border-indigo-100 shadow-[0_20px_60px_-20px_rgba(67,56,202,0.35)] p-6 sm:p-8">
        {done ? (
          <div className="text-center py-8">
            <FiCheckCircle className="mx-auto text-emerald-600" size={52} />
            <h1 className="mt-4 text-xl font-bold text-slate-900">Thank you!</h1>
            <p className="mt-2 text-sm text-slate-500">{done}</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="-mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-2 px-6 sm:px-8 py-6 bg-linear-to-br from-indigo-700 via-indigo-600 to-violet-600 text-white">
              <h1 className="text-xl font-bold tracking-tight">Interview Feedback</h1>
              <p className="mt-1 text-sm text-indigo-50/90">Tell us how your interview went. It takes less than a minute.</p>
            </div>

            <label className="block text-xs font-semibold text-indigo-900">
              Name *
              <input className={`${inputCls} mt-1`} required maxLength={100} value={form.name} onChange={set("name")} autoComplete="name" />
            </label>
            <label className="block text-xs font-semibold text-indigo-900">
              Phone Number *
              <input className={`${inputCls} mt-1`} type="tel" inputMode="numeric" required maxLength={15} value={form.phone} onChange={set("phone")} autoComplete="tel" />
            </label>

            <div>
              <p className="text-xs font-semibold text-indigo-900">Rating *</p>
              <div className="mt-1.5 flex items-center gap-1.5" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={form.rating === n}
                    aria-label={`${n} star${n > 1 ? "s" : ""}`}
                    onMouseEnter={() => setHover(n)}
                    onClick={() => setForm((f) => ({ ...f, rating: n }))}
                    className="p-0.5 cursor-pointer transition-transform hover:scale-110 active:scale-95"
                  >
                    <FiStar size={34} className={n <= shown ? "text-amber-400 fill-amber-400" : "text-slate-300"} />
                  </button>
                ))}
                <span className="ml-2 text-sm font-semibold text-indigo-700 min-w-[72px]">{LABELS[shown]}</span>
              </div>
            </div>

            <label className="block text-xs font-semibold text-indigo-900">
              Interview Experience *
              <textarea className={`${inputCls} mt-1 resize-none`} rows={4} required minLength={5} maxLength={2000} placeholder="Share your experience about the interview, interviewers and process..." value={form.feedback} onChange={set("feedback")} />
              <span className="block mt-1 text-right font-normal text-[11px] text-indigo-800/50">{form.feedback.length}/2000</span>
            </label>

            {/* Honeypot: hidden from people, bots fill it */}
            <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={form.website} onChange={set("website")} />
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-linear-to-b from-indigo-600 to-indigo-700 hover:from-indigo-600 hover:to-indigo-800 shadow-lg shadow-indigo-700/30 disabled:opacity-50 text-white font-semibold text-sm py-3 transition-colors cursor-pointer">
              {busy ? "Submitting..." : "Submit Feedback"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default InterviewFeedbackForm;
