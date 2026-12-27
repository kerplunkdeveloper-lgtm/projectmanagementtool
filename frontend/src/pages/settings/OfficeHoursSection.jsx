import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import axiosInstance from "../../services/axiosInstance";
import { Button, Row, Section } from "./ui";

const DEFAULTS = { startTime: "09:00", endTime: "19:00", breakStartTime: "13:00", breakEndTime: "14:00" };

const ROWS = [
  { label: "Workday", hint: "When the office day starts and ends.", from: "startTime", to: "endTime" },
  { label: "Lunch break", hint: "Running work pauses for this time.", from: "breakStartTime", to: "breakEndTime" },
];

// Company-wide timings: admins and operation managers edit, everyone else reads
const OfficeHoursSection = () => {
  const role = useSelector((s) => s.auth.user?.role);
  const canEdit = role === "admin" || role === "operationmanager";
  const [hours, setHours] = useState(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axiosInstance
      .get("/settings/office-hours")
      .then(({ data }) => {
        if (!data?.success) return;
        setHours((previous) =>
          Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, data.data[key] || previous[key]])),
        );
      })
      .catch((err) => console.error("Failed to fetch office hours:", err))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await axiosInstance.put("/settings/office-hours", hours);
      if (data?.success) toast.success("Office working hours updated successfully!");
    } catch (err) {
      toast.error("Failed to update working hours");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const timeField = (key, label) => (
    <input
      type="time"
      aria-label={label}
      disabled={!canEdit || loading}
      value={hours[key]}
      onChange={(e) => setHours((previous) => ({ ...previous, [key]: e.target.value }))}
      className="app-field h-9 w-32 text-xs font-semibold"
    />
  );

  return (
    <Section
      title="Office hours"
      badge={canEdit ? null : "Read only"}
      description="Used for productivity tracking and the lunch break."
      footer={
        canEdit && (
          <Button variant="primary" onClick={handleSave} disabled={saving || loading}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
        )
      }
    >
      {ROWS.map((row) => (
        <Row key={row.label} label={row.label} hint={row.hint}>
          {timeField(row.from, `${row.label} start`)}
          <span className="text-xs theme-text-secondary">to</span>
          {timeField(row.to, `${row.label} end`)}
        </Row>
      ))}
      <Row label="Sundays and holidays" hint="Sundays are left out of productivity tracking.">
        <span className="text-[13px] font-bold">Closed</span>
      </Row>
    </Section>
  );
};

export default OfficeHoursSection;
