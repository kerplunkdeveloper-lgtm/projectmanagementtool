import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { registerCompany, clearError } from "../../features/auth/authSlice";
import { apiSlice } from "../../features/api/apiSlice";
import sorted from "../../assets/sorted.png";

const FIELDS = [
  { name: "companyName", label: "Company name", placeholder: "Acme Studios", required: true },
  { name: "name", label: "Your name (company admin)", placeholder: "Full name", required: true, autoComplete: "name" },
  { name: "email", label: "Work email", type: "email", placeholder: "you@company.com", required: true, autoComplete: "email" },
  { name: "password", label: "Password", type: "password", placeholder: "At least 8 characters", required: true, minLength: 8, autoComplete: "new-password" },
  { name: "phone", label: "Phone (optional)", type: "tel", autoComplete: "tel" },
  { name: "city", label: "City (optional)" },
];

const Register = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, loading, error } = useSelector((state) => state.auth);
  const [form, setForm] = useState({ companyName: "", name: "", email: "", password: "", phone: "", city: "" });

  useEffect(() => {
    if (user) navigate(user.role === "superadmin" ? "/superadmin" : `/${user.role}`, { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearError());
    }
  }, [error, dispatch]);

  const submit = (e) => {
    e.preventDefault();
    dispatch(apiSlice.util.resetApiState());
    dispatch(registerCompany(form));
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-emerald-100 px-4 py-8">
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-xl p-7">
        <img src={sorted} alt="Sorted" className="h-9 mx-auto mb-4" />
        <h1 className="text-center text-lg font-bold text-slate-900">Create your company workspace</h1>
        <p className="text-center text-sm text-slate-500 mt-1 mb-6">You will be the admin and can add your team after signing in.</p>

        <form onSubmit={submit} className="space-y-4">
          {FIELDS.map(({ name, label, type = "text", ...rest }) => (
            <label key={name} className="block">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">{label}</span>
              <input
                type={type}
                value={form[name]}
                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15"
                {...rest}
              />
            </label>
          ))}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Creating..." : "Register company"}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-5">
          Already registered? <Link to="/" className="font-semibold text-emerald-600">Sign in</Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
