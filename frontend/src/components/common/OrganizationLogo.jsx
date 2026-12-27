import { useState } from "react";

const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

// The company's image, or its initials when there is none (or it fails to load)
const OrganizationLogo = ({ url, name, className = "" }) => {
  const [broken, setBroken] = useState("");

  if (url && url !== broken) {
    return (
      <img
        src={url}
        alt={`${name} logo`}
        onError={() => setBroken(url)}
        className={`shrink-0 rounded-xl bg-white object-contain border border-slate-200/80 dark:border-white/10 ${className}`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`shrink-0 rounded-xl flex items-center justify-center bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-black ${className}`}
    >
      {initials(name)}
    </span>
  );
};

export default OrganizationLogo;
