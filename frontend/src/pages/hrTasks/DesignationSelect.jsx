import { useState } from "react";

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
const CUSTOM_VALUE = "__custom__";

// One field picks both role and level, with an optional Custom Designation input.
const DesignationSelect = ({
  value = "",
  placeholder = "Select designation",
  allowCustom = true,
  className = "",
  required,
  onChange,
  ...props
}) => {
  const [customMode, setCustomMode] = useState(false);
  const isCustomActive = allowCustom && customMode;

  const handleSelectChange = (e) => {
    const next = e.target.value;
    if (allowCustom && next === CUSTOM_VALUE) {
      setCustomMode(true);
      if (OPTIONS.includes(value)) {
        onChange?.({ target: { value: "" } });
      }
      return;
    }
    setCustomMode(false);
    onChange?.(e);
  };

  return (
    <>
      <select
        value={isCustomActive ? CUSTOM_VALUE : value}
        onChange={handleSelectChange}
        className={className}
        required={!isCustomActive && required}
        {...props}
      >
        <option value="">{placeholder}</option>
        {!isCustomActive && value && !OPTIONS.includes(value) && <option value={value}>{value}</option>}
        {ROLES.map((r) => (
          <optgroup key={r} label={r}>
            {LEVELS.map((l) => <option key={l} value={`${l} ${r}`}>{`${l} ${r}`}</option>)}
          </optgroup>
        ))}
        {allowCustom && (
          <optgroup label="Custom Designation">
            <option value={CUSTOM_VALUE}>+ Enter custom designation...</option>
          </optgroup>
        )}
      </select>
      {isCustomActive && (
        <input
          type="text"
          className={`${className} mt-1.5`}
          required={required}
          maxLength={100}
          placeholder="Type custom designation..."
          value={OPTIONS.includes(value) ? "" : value}
          onChange={onChange}
          autoFocus
        />
      )}
    </>
  );
};

export default DesignationSelect;
