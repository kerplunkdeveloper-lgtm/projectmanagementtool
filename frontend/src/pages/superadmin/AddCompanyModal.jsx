import { useState } from "react";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { Button, Field, Panel, inputClass } from "./ui";

const FIELDS = [
  { key: "companyName", label: "Company name", required: true },
  { key: "name", label: "Admin name", required: true },
  { key: "email", label: "Admin email", type: "email", required: true },
  { key: "password", label: "Temporary password", type: "password", required: true, minLength: 8, hint: "At least 8 characters" },
  { key: "phone", label: "Phone" },
  { key: "city", label: "City" },
];

const AddCompanyModal = ({ onClose, onCreated }) => {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await axiosInstance.post("/superadmin/organizations", form);
      toast.success(`${res.data.data.name} added`);
      onCreated(res.data.data._id);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add the company");
      setSaving(false);
    }
  };

  return (
    <Panel title="Add company" onClose={onClose}>
      <form onSubmit={submit} className="p-5 space-y-4" autoComplete="off">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FIELDS.map(({ key, label, hint, type = "text", ...rules }) => (
            <Field key={key} label={label} hint={hint}>
              <input
                type={type}
                {...rules}
                autoComplete={type === "password" ? "new-password" : "off"}
                value={form[key] || ""}
                onChange={(e) => setForm((old) => ({ ...old, [key]: e.target.value }))}
                className={inputClass}
              />
            </Field>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Adding..." : "Add company"}
          </Button>
        </div>
      </form>
    </Panel>
  );
};

export default AddCompanyModal;
