const ROLES = [
  "Video Editor",
  "Social Media Executive",
  "Social Media Manager",
  "Front-end Developer",
  "Back-end Developer",
  "App Developer",
  "Designer",
  "Cinematographer",
  "Performance Marketer",
  "SEO",
  "Accounts and Finance",
];
const LEVELS = ["Senior", "Junior"];
const OPTIONS = ROLES.flatMap((r) => LEVELS.map((l) => `${l} ${r}`));

// One field picks both role and level. A value typed before this list existed stays selectable.
const DesignationSelect = ({ value = "", placeholder = "Select designation", ...props }) => (
  <select value={value} {...props}>
    <option value="">{placeholder}</option>
    {value && !OPTIONS.includes(value) && <option value={value}>{value}</option>}
    {ROLES.map((r) => (
      <optgroup key={r} label={r}>
        {LEVELS.map((l) => <option key={l} value={`${l} ${r}`}>{`${l} ${r}`}</option>)}
      </optgroup>
    ))}
  </select>
);

export default DesignationSelect;
