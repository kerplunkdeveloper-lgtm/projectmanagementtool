import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useDeferredValue,
} from "react";

import {
  FiPlus,
  FiEdit,
  FiTrash2,
  FiX,
  FiUsers,
  FiPhone,
  FiMail,
  FiBriefcase,
  FiDollarSign,
  FiPercent,
  FiGlobe,
  FiLayers,
  FiUser,
  FiAlertTriangle,
  FiBookOpen,
  FiSearch,
  FiVideo,
  FiPlusCircle,
  FiHelpCircle,
  FiCalendar,
  FiCheck,
  FiEye,
  FiArrowLeft,
  FiMoreHorizontal,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiCheckCircle,
  FiCamera,
  FiTool,
  FiMinus,
  FiInfo,
  FiEdit2,
  FiMessageSquare,
  FiPhoneCall,
  FiLock,
  FiMapPin,
  FiExternalLink,
  FiRefreshCw,
  FiClock,
} from "react-icons/fi";
import { FaRegBuilding } from "react-icons/fa";
import {
  getClientIconComponent,
  CLIENT_COLORS,
  CLIENT_ICONS,
} from "../../../utils/clientHelpers";
import ServicePlanStep from "./ServicePlanStep";
import axiosInstance from "../../../services/axiosInstance";
import {
  SERVICE_CATALOG,
  normalizeServiceDetails,
  deriveProjectType,
  validateServiceDetails,
  getServiceLabel,
  getServiceMeta,
  getClientProjectFlags,
  describeServiceSchedule,
} from "../../../utils/serviceCatalog";

import { useDispatch, useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { LuSplit, LuArrowRight } from "react-icons/lu";

import {
  getClients,
  createClient,
  updateClient,
  deleteClient,
} from "../../../features/clients/clientslice";

import toast from "react-hot-toast";

const renderUserAvatarSmall = (u, sizeClass = "w-6 h-6 text-[8px]") => {
  if (!u) return null;
  const avatarUrl =
    (typeof u.profile?.profileImage === "object"
      ? u.profile?.profileImage?.url
      : u.profile?.profileImage) ||
    (typeof u.profileImage === "object"
      ? u.profileImage?.url
      : u.profileImage) ||
    u.profilePic ||
    u.avatar ||
    u.profile?.profilePic ||
    u.profile?.avatar;

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={u.name || "User"}
        className={`${sizeClass} rounded-full object-cover border border-slate-200/80 dark:border-white/10 shadow-2xs shrink-0`}
      />
    );
  }

  const initials = (u.name || "U")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();

  const AVATAR_COLORS = [
    "from-violet-500 to-indigo-600",
    "from-cyan-500 to-blue-600",
    "from-emerald-500 to-teal-600",
    "from-orange-500 to-amber-600",
    "from-pink-500 to-rose-600",
  ];
  const colorClass =
    AVATAR_COLORS[((u.name || "U").charCodeAt(0) || 0) % AVATAR_COLORS.length];

  return (
    <div
      className={`${sizeClass} rounded-full bg-gradient-to-br ${colorClass} flex items-center justify-center text-white font-black border border-white/10 shadow-2xs shrink-0`}
    >
      {initials}
    </div>
  );
};

const getUserColor = (userId) => {
  if (!userId)
    return {
      bg: "bg-slate-50/80 dark:bg-slate-900/10",
      text: "text-slate-400 dark:text-slate-500",
      border: "border-slate-200 dark:border-slate-800",
    };
  let hash = 0;
  const str = String(userId);
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = [
    {
      bg: "bg-indigo-50/80 dark:bg-indigo-950/30",
      text: "text-indigo-600 dark:text-indigo-300",
      border: "border-indigo-100/80 dark:border-indigo-900/40",
    },
    {
      bg: "bg-fuchsia-50/80 dark:bg-fuchsia-950/30",
      text: "text-fuchsia-600 dark:text-fuchsia-300",
      border: "border-fuchsia-100/80 dark:border-fuchsia-900/40",
    },
    {
      bg: "bg-emerald-50/80 dark:bg-emerald-950/30",
      text: "text-emerald-600 dark:text-emerald-300",
      border: "border-emerald-100/80 dark:border-emerald-900/40",
    },
    {
      bg: "bg-rose-50/80 dark:bg-rose-950/30",
      text: "text-rose-600 dark:text-rose-300",
      border: "border-rose-100/80 dark:border-rose-900/40",
    },
    {
      bg: "bg-cyan-50/80 dark:bg-cyan-950/30",
      text: "text-cyan-600 dark:text-cyan-300",
      border: "border-cyan-100/80 dark:border-cyan-900/40",
    },
    {
      bg: "bg-amber-50/80 dark:bg-amber-950/30",
      text: "text-amber-600 dark:text-amber-300",
      border: "border-amber-100/80 dark:border-amber-900/40",
    },
    {
      bg: "bg-teal-50/80 dark:bg-teal-950/30",
      text: "text-teal-600 dark:text-teal-300",
      border: "border-teal-100/80 dark:border-teal-900/40",
    },
    {
      bg: "bg-violet-50/80 dark:bg-violet-950/30",
      text: "text-violet-600 dark:text-violet-300",
      border: "border-violet-100/80 dark:border-violet-900/40",
    },
  ];
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

const getDeptColor = (dept) => {
  if (!dept) return "text-slate-500 dark:text-slate-400";
  const d = dept.toLowerCase().trim();
  if (d.includes("marketing") || d.includes("digital") || d === "dm") {
    return "text-blue-600 dark:text-blue-400";
  }
  if (
    d.includes("design") ||
    d.includes("creative") ||
    d.includes("branding") ||
    d === "gd"
  ) {
    return "text-purple-600 dark:text-purple-400";
  }
  if (
    d.includes("development") ||
    d.includes("tech") ||
    d.includes("website") ||
    d.includes("web") ||
    d === "dev"
  ) {
    return "text-emerald-600 dark:text-emerald-400";
  }
  if (d.includes("seo")) {
    return "text-amber-600 dark:text-amber-400";
  }
  if (
    d.includes("video") ||
    d.includes("production") ||
    d.includes("shoot") ||
    d === "vp"
  ) {
    return "text-rose-600 dark:text-rose-400";
  }
  if (
    d.includes("accounts") ||
    d.includes("finance") ||
    d.includes("sales") ||
    d === "acc"
  ) {
    return "text-teal-600 dark:text-teal-400";
  }
  return "text-indigo-600 dark:text-indigo-400";
};

const getMemberDeptStyle = (dept) => {
  if (!dept) {
    return {
      pillBg:
        "bg-slate-100/90 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600",
      nameColor: "text-slate-800 dark:text-slate-100",
      divider: "bg-slate-300 dark:bg-slate-700",
      deptColor: "text-slate-600 dark:text-slate-400",
    };
  }
  const d = dept.toLowerCase().trim();

  // Video Production / Cinematographer / Editor / Shoot
  if (
    d.includes("video") ||
    d.includes("cinema") ||
    d.includes("editor") ||
    d.includes("shoot") ||
    d === "vp"
  ) {
    return {
      pillBg:
        "bg-purple-100/80 dark:bg-purple-950/50 border-purple-200/90 dark:border-purple-800/60 hover:border-purple-400 dark:hover:border-purple-400",
      nameColor: "text-purple-950 dark:text-purple-100",
      divider: "bg-purple-300/80 dark:bg-purple-700/60",
      deptColor: "text-purple-700 dark:text-purple-300",
    };
  }

  // Graphic Designer / Design / Creative
  if (
    d.includes("graphic") ||
    d.includes("design") ||
    d.includes("creative") ||
    d.includes("art") ||
    d === "gd"
  ) {
    return {
      pillBg:
        "bg-pink-100/80 dark:bg-pink-950/50 border-pink-200/90 dark:border-pink-800/60 hover:border-pink-400 dark:hover:border-pink-400",
      nameColor: "text-pink-950 dark:text-pink-100",
      divider: "bg-pink-300/80 dark:bg-pink-700/60",
      deptColor: "text-pink-700 dark:text-pink-300",
    };
  }

  // Social Media Executive / Social Media Manager / Marketing / SMM
  if (
    d.includes("social") ||
    d.includes("marketing") ||
    d.includes("smm") ||
    d === "dm"
  ) {
    return {
      pillBg:
        "bg-amber-100/80 dark:bg-amber-950/50 border-amber-200/90 dark:border-amber-800/60 hover:border-amber-400 dark:hover:border-amber-400",
      nameColor: "text-amber-950 dark:text-amber-100",
      divider: "bg-amber-300/80 dark:bg-amber-700/60",
      deptColor: "text-amber-700 dark:text-amber-300",
    };
  }

  // Web Developer / Developer / Tech / Engineering
  if (
    d.includes("web") ||
    d.includes("dev") ||
    d.includes("tech") ||
    d.includes("engineering")
  ) {
    return {
      pillBg:
        "bg-cyan-100/80 dark:bg-cyan-950/50 border-cyan-200/90 dark:border-cyan-800/60 hover:border-cyan-400 dark:hover:border-cyan-400",
      nameColor: "text-cyan-950 dark:text-cyan-100",
      divider: "bg-cyan-300/80 dark:bg-cyan-700/60",
      deptColor: "text-cyan-700 dark:text-cyan-300",
    };
  }

  // SEO / Performance Marketer
  if (d.includes("seo") || d.includes("performance")) {
    return {
      pillBg:
        "bg-emerald-100/80 dark:bg-emerald-950/50 border-emerald-200/90 dark:border-emerald-800/60 hover:border-emerald-400 dark:hover:border-emerald-400",
      nameColor: "text-emerald-950 dark:text-emerald-100",
      divider: "bg-emerald-300/80 dark:bg-emerald-700/60",
      deptColor: "text-emerald-700 dark:text-emerald-300",
    };
  }

  // HR / Human Resource / Operations / Admin
  if (
    d.includes("hr") ||
    d.includes("human") ||
    d.includes("operation") ||
    d.includes("admin")
  ) {
    return {
      pillBg:
        "bg-indigo-100/80 dark:bg-indigo-950/50 border-indigo-200/90 dark:border-indigo-800/60 hover:border-indigo-400 dark:hover:border-indigo-400",
      nameColor: "text-indigo-950 dark:text-indigo-100",
      divider: "bg-indigo-300/80 dark:bg-indigo-700/60",
      deptColor: "text-indigo-700 dark:text-indigo-300",
    };
  }

  // Default
  return {
    pillBg:
      "bg-blue-100/80 dark:bg-blue-950/50 border-blue-200/90 dark:border-blue-800/60 hover:border-blue-400 dark:hover:border-blue-400",
    nameColor: "text-blue-950 dark:text-blue-100",
    divider: "bg-blue-300/80 dark:bg-blue-700/60",
    deptColor: "text-blue-700 dark:text-blue-300",
  };
};

const getDeptShortName = (d) => {
  if (!d) return "";
  const str = d.trim();
  const lower = str.toLowerCase();

  if (
    lower.includes("digital marketing") ||
    lower === "dm" ||
    lower.includes("marketing")
  )
    return "DM";
  if (
    lower.includes("graphic design") ||
    lower.includes("designer") ||
    lower.includes("design") ||
    lower === "gd"
  )
    return "GD";
  if (
    lower.includes("video production") ||
    lower.includes("video") ||
    lower.includes("production") ||
    lower === "vp"
  )
    return "VP";
  if (
    lower.includes("web development") ||
    lower.includes("web developer") ||
    lower.includes("tech") ||
    lower.includes("website") ||
    lower === "dev"
  )
    return "DEV";
  if (lower.includes("seo")) return "SEO";
  if (
    lower.includes("content") ||
    lower.includes("copywriter") ||
    lower === "cw"
  )
    return "CW";
  if (
    lower.includes("accounts") ||
    lower.includes("finance") ||
    lower === "acc"
  )
    return "ACC";
  if (
    lower.includes("sales") ||
    lower.includes("bd") ||
    lower.includes("business dev")
  )
    return "BD";
  if (
    lower.includes("operation manager") ||
    lower.includes("operations") ||
    lower === "om"
  )
    return "OM";
  if (lower.includes("admin")) return "ADM";

  if (str.length <= 4) return str.toUpperCase();
  const words = str.split(/[\s_-]+/);
  if (words.length > 1) {
    return words
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .substring(0, 4);
  }
  return str.substring(0, 3).toUpperCase();
};

const MultiSelect = React.memo(({

  label,
  options,
  selectedValues,
  onChange,
  placeholder,
  icon: Icon,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
    }
  }, [isOpen]);

  const toggleOption = (val) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const filteredOptions = useMemo(() => {
    if (!searchQuery) return options;
    const query = searchQuery.toLowerCase();
    return options.filter(
      (opt) =>
        (opt.label || "").toLowerCase().includes(query) ||
        (opt.subLabel || "").toLowerCase().includes(query),
    );
  }, [options, searchQuery]);

  // Group options if 'group' property exists
  const hasGrouping = filteredOptions.some((o) => o.group);

  const groupedOptions = useMemo(() => {
    if (!hasGrouping) return { "": filteredOptions };

    return filteredOptions.reduce((acc, opt) => {
      const g = opt.group || "Others";
      if (!acc[g]) acc[g] = [];
      acc[g].push(opt);
      return acc;
    }, {});
  }, [filteredOptions, hasGrouping]);

  return (
    <div className="relative">
      {label && (
        <label className="block text-[10px] font-extrabold text-slate-500 dark:text-slate-405 uppercase tracking-wide mb-1 flex items-center gap-1.5">
          {Icon && <Icon size={12} className="text-slate-450" />}
          {label}
        </label>
      )}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="w-full min-h-10 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-black px-3.5 flex flex-wrap gap-1.5 items-center cursor-pointer outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-[#3b82f6]/20 focus:border-blue-500 dark:focus:border-[#3b82f6] transition-all"
      >
        {selectedValues.length === 0 ? (
          <span className="text-xs text-slate-400 dark:text-slate-550 font-semibold">
            {placeholder}
          </span>
        ) : (
          selectedValues.map((val) => {
            const opt = options.find((o) => o.value === val);
            const displayLabel = opt ? opt.label : val;
            return (
              <span
                key={val}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-550/5 text-blue-600 border border-blue-200/50 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-900/40"
              >
                {opt && opt.avatarUrl !== undefined && (
                  <div className="shrink-0 -ml-1">
                    {opt.avatarUrl ? (
                      <img
                        src={opt.avatarUrl}
                        alt={displayLabel}
                        className="w-4 h-4 rounded-full object-cover border border-slate-200/80 dark:border-slate-800"
                      />
                    ) : (
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[7px] font-black ${
                          getUserColor(val).bg
                        } ${getUserColor(val).text} border ${
                          getUserColor(val).border
                        }`}
                      >
                        {displayLabel
                          ? displayLabel.charAt(0).toUpperCase()
                          : "?"}
                      </div>
                    )}
                  </div>
                )}
                {displayLabel}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleOption(val);
                  }}
                  className="hover:text-rose-500 dark:hover:text-rose-400 transition-colors p-0.5 focus:outline-none"
                >
                  <FiX size={10} className="stroke-[3]" />
                </button>
              </span>
            );
          })
        )}
        <span className="ml-auto pointer-events-none text-slate-400">
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </span>
      </div>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-[#334155] rounded-xl shadow-xl z-20 max-h-60 overflow-y-auto p-1.5 space-y-1">
            {/* Search Input Box */}
            <div className="sticky top-0 bg-white dark:bg-slate-900 pb-1.5 pt-0.5 px-1 z-10 border-b border-slate-100 dark:border-slate-800 mb-1 flex items-center gap-2">
              <FiSearch className="text-slate-400 shrink-0" size={13} />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                className="w-full bg-slate-50 dark:bg-[#0f172a] text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#334155] outline-none focus:border-emerald-500 text-slate-800 dark:text-white transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery("");
                  }}
                  className="text-slate-450 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                >
                  <FiX size={12} />
                </button>
              )}
            </div>

            {filteredOptions.length === 0 ? (
              <div className="py-4 text-center text-slate-400 dark:text-slate-550 text-xs italic">
                No results found
              </div>
            ) : (
              Object.entries(groupedOptions).map(([groupName, items]) => (
                <div key={groupName} className="space-y-0.5">
                  {groupName && (
                    <div className="px-3 py-1 text-[9px] font-black text-indigo-600 dark:text-[#3b82f6] uppercase tracking-wider bg-indigo-50/40 dark:bg-white/[0.02] rounded-md mb-1 mt-1 font-bold">
                      {groupName}
                    </div>
                  )}
                  {items.map((opt) => {
                    const isSelected = selectedValues.includes(opt.value);
                    return (
                      <div
                        key={opt.value}
                        onClick={() => toggleOption(opt.value)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-indigo-500/5 text-indigo-600 dark:bg-[#3b82f6]/5 dark:text-[#3b82f6]"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-705 dark:text-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="rounded text-indigo-600 dark:text-[#3b82f6] focus:ring-indigo-500 w-3.5 h-3.5 border-slate-350 dark:border-slate-700 bg-transparent cursor-pointer"
                        />
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          {opt.avatarUrl !== undefined && (
                            <div className="shrink-0">
                              {opt.avatarUrl ? (
                                <img
                                  src={opt.avatarUrl}
                                  alt={opt.label}
                                  className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-800"
                                />
                              ) : (
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-white font-black text-[9px] ${
                                    getUserColor(opt.value).bg
                                  } ${getUserColor(opt.value).text} border ${
                                    getUserColor(opt.value).border
                                  }`}
                                >
                                  {opt.label
                                    ? opt.label.charAt(0).toUpperCase()
                                    : "?"}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="flex flex-col min-w-0">
                            <span className="font-bold text-[11px] truncate">
                              {opt.label}
                            </span>
                            {opt.subLabel && (
                              <span className="text-[9px] text-slate-400 dark:text-slate-550 font-medium truncate">
                                {opt.subLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
});

const IndustryCombobox = React.memo(({ value, onChange, existingIndustries = [] }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState(value || "");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = React.useRef(null);
  const inputRef = React.useRef(null);

  const defaultIndustries = useMemo(
    () => [
      "Technology",
      "Software & IT Services",
      "E-Commerce & Retail",
      "Healthcare & Medical",
      "Finance & Banking",
      "Real Estate & Property",
      "Education & EdTech",
      "Hospitality & Tourism",
      "Food & Beverages",
      "Manufacturing & Industrial",
      "Media & Entertainment",
      "Fashion & Lifestyle",
      "Automotive",
      "Digital Marketing & Agency",
      "Logistics & Supply Chain",
      "Construction & Architecture",
      "Fitness & Wellness",
      "Legal & Professional Services",
      "Agriculture",
      "Other",
    ],
    []
  );

  const allIndustryOptions = useMemo(() => {
    const list = [...(existingIndustries || []), ...defaultIndustries];
    const unique = [];
    list.forEach((item) => {
      if (item && !unique.some((u) => u.toLowerCase() === item.toLowerCase())) {
        unique.push(item);
      }
    });
    return unique;
  }, [existingIndustries, defaultIndustries]);

  useEffect(() => {
    setSearch(value || "");
  }, [value]);

  const filteredOptions = useMemo(() => {
    if (!search || !search.trim()) return allIndustryOptions;
    const q = search.toLowerCase().trim();
    return allIndustryOptions.filter((item) =>
      item.toLowerCase().includes(q)
    );
  }, [allIndustryOptions, search]);

  const exactMatchExists = useMemo(() => {
    if (!search || !search.trim()) return true;
    const q = search.toLowerCase().trim();
    return allIndustryOptions.some((item) => item.toLowerCase() === q);
  }, [allIndustryOptions, search]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        if (isOpen) {
          if (search.trim() && search.trim() !== (value || "").trim()) {
            onChange(search.trim());
          }
          setIsOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, search, value, onChange]);

  const selectIndustry = (val) => {
    const cleanVal = (val || "").trim();
    setSearch(cleanVal);
    onChange(cleanVal);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();

      if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        selectIndustry(filteredOptions[highlightedIndex]);
        return;
      }

      if (search.trim()) {
        selectIndustry(search.trim());
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(0);
      } else {
        setHighlightedIndex((prev) =>
          prev < filteredOptions.length - 1 ? prev + 1 : 0
        );
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (isOpen) {
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredOptions.length - 1
        );
      }
      return;
    }

    if (e.key === "Escape") {
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`client-modal-input-wrap flex items-center w-full h-10 px-3.5 border rounded-xl transition-all duration-200 shadow-2xs group ${
          isOpen
            ? "bg-white dark:bg-[#1e293b] ring-2 ring-emerald-500/20 border-emerald-500 dark:border-emerald-400"
            : "border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 hover:border-slate-300 dark:hover:border-[#475569] focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400"
        }`}
      >
        <FiLayers
          size={14}
          className="text-slate-400 dark:text-slate-500 mr-3 shrink-0 group-focus-within:theme-text-accent transition-colors duration-300"
        />

        <input
          ref={inputRef}
          type="text"
          value={search}
          placeholder="Select from list or type & press Enter..."
          onChange={(e) => {
            setSearch(e.target.value);
            if (!isOpen) setIsOpen(true);
            setHighlightedIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent border-none outline-none focus:outline-none focus:ring-0 text-[13px] text-slate-800 dark:text-slate-100 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />

        {search && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSearch("");
              onChange("");
              inputRef.current?.focus();
            }}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors mr-1 cursor-pointer"
            title="Clear"
          >
            <FiX size={13} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-transform cursor-pointer"
        >
          <FiChevronDown
            size={15}
            className={`transition-transform duration-200 ${isOpen ? "rotate-180 text-[var(--accent-color)]" : ""}`}
          />
        </button>
      </div>

      {/* DROPDOWN MENU */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-[#334155] rounded-xl shadow-2xl p-1.5 max-h-60 overflow-y-auto custom-scrollbar space-y-1"
          >
            {/* Custom option when typing something not strictly in the list */}
            {search.trim() && !exactMatchExists && (
              <div
                onClick={() => selectIndustry(search.trim())}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[var(--accent-color)]/10 text-[var(--accent-color)] dark:text-[var(--accent-color-dark)] hover:bg-[var(--accent-color)]/20 cursor-pointer border border-[var(--accent-color)]/25 transition-all mb-1 font-bold text-xs group"
              >
                <div className="flex items-center gap-2 truncate">
                  <FiPlusCircle size={14} className="shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="truncate">Add custom &ldquo;{search.trim()}&rdquo;</span>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-[var(--accent-color)]/20 dark:bg-[var(--accent-color)]/30 px-2 py-0.5 rounded-md shrink-0 ml-2">
                  Enter ↵
                </span>
              </div>
            )}

            {filteredOptions.length === 0 && exactMatchExists ? (
              <div className="py-4 text-center text-xs text-slate-400 font-medium">
                No matching industries
              </div>
            ) : (
              filteredOptions.map((item, idx) => {
                const isSelected = (value || "").toLowerCase() === item.toLowerCase();
                const isHighlighted = idx === highlightedIndex;
                return (
                  <div
                    key={item}
                    onClick={() => selectIndustry(item)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                      isSelected
                        ? "bg-[var(--accent-color)]/15 text-[var(--accent-color)] dark:text-[var(--accent-color-dark)] font-bold"
                        : isHighlighted
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className="truncate">{item}</span>
                    {isSelected && (
                      <FiCheck
                        size={14}
                        className="text-[var(--accent-color)] dark:text-[var(--accent-color-dark)] shrink-0 ml-2"
                      />
                    )}
                  </div>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

const BranchDropdown = React.memo(({ value = "", onChange }) => {
  const isPondiOrChennai = value === "Pondicherry" || value === "Chennai";
  const [selectedOption, setSelectedOption] = useState(
    isPondiOrChennai ? value : (value ? "Other" : "")
  );
  const [customBranch, setCustomBranch] = useState(
    isPondiOrChennai ? "" : (value || "")
  );

  useEffect(() => {
    if (value === "Pondicherry" || value === "Chennai") {
      setSelectedOption(value);
      setCustomBranch("");
    } else if (value) {
      setSelectedOption("Other");
      setCustomBranch(value);
    } else {
      setSelectedOption("");
      setCustomBranch("");
    }
  }, [value]);

  const handleSelectChange = (e) => {
    const val = e.target.value;
    setSelectedOption(val);
    if (val === "Other") {
      onChange(customBranch || "");
    } else {
      onChange(val);
    }
  };

  const handleCustomInputChange = (e) => {
    const text = e.target.value;
    setCustomBranch(text);
    onChange(text);
  };

  return (
    <div className="space-y-2">
      <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group relative">
        <FiMapPin
          size={13}
          className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
        />
        <select
          value={selectedOption}
          onChange={handleSelectChange}
          required
          className={`w-full bg-transparent border-0 outline-none p-0 text-xs cursor-pointer appearance-none [color-scheme:dark] ${
            !selectedOption
              ? "text-slate-400 dark:text-slate-400 font-medium"
              : "text-slate-800 dark:text-white font-semibold"
          }`}
        >
          <option value="" disabled className="bg-[#1e293b] text-slate-400 font-semibold py-1">
            Select the Branch
          </option>
          <option value="Pondicherry" className="bg-[#1e293b] text-white font-semibold py-1">
            Pondicherry
          </option>
          <option value="Chennai" className="bg-[#1e293b] text-white font-semibold py-1">
            Chennai
          </option>
          <option value="Other" className="bg-[#1e293b] text-emerald-400 font-bold py-1">
            + Manual Entry / Other...
          </option>
        </select>
        <div className="pointer-events-none text-slate-400 dark:text-slate-400 absolute right-3">
          <FiChevronDown size={14} />
        </div>
      </div>

      {/* Manual text entry when 'Other' is chosen */}
      {selectedOption === "Other" && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 transition-all duration-200 shadow-2xs group"
        >
          <FiEdit2 size={12} className="text-emerald-600 dark:text-emerald-400 mr-2.5 shrink-0" />
          <input
            type="text"
            placeholder="Type branch location (e.g. Madurai, Bangalore)..."
            value={customBranch}
            onChange={handleCustomInputChange}
            required
            autoFocus
            className="w-full bg-transparent border-0 outline-none p-0 text-xs font-bold text-slate-800 dark:text-white placeholder:text-slate-400 placeholder:font-normal"
          />
        </motion.div>
      )}
    </div>
  );
});

const formatDept = (d) => {
  if (!d) return "";
  const str = d.trim();
  if (str.length <= 3) return str.toUpperCase();
  const words = str.split(/[\s_-]+/);
  if (words.length > 1) {
    return words
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .substring(0, 3);
  }
  return str.substring(0, 3).toUpperCase();
};


const INITIAL_CLIENT_FORM = {
  companyName: "",
  branch: "",
  industry: "",
  onboardingDate: new Date().toISOString().split("T")[0],
  phoneNumber: "",
  locationLink: "",
  spoc: "",
  designation: "",
  budget: "",
  gst: "",
  totalBudget: "",
  service: [],
  serviceDetails: [],
  reels: "",
  posts: "",
  story: "",
  needDslr: "",
  pages: "",
  onpage: false,
  offpage: false,
  assignedTo: [],
  color: "#3b82f6",
  icon: "FaRegBuilding",
  status: "Active",
  isTemporary: false,
  authMethods: [],
};

// Dynamic Service-Based styling helpers (pure, module level)
const getServiceStyles = (service) => {
  switch (service) {
    case "Digital Marketing":
      return {
        bg: "bg-blue-50/50 dark:bg-blue-950/10",
        text: "text-blue-600 dark:text-blue-400",
        border: "border-blue-100 dark:border-blue-900/30",
        pill: "bg-blue-50 text-blue-705 border-blue-200/50 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-800/50",
        gradient: "from-blue-550 to-cyan-500",
        icon: FiLayers,
      };
    case "Website":
      return {
        bg: "bg-emerald-50/50 dark:bg-emerald-950/10",
        text: "text-emerald-600 dark:text-emerald-400",
        border: "border-emerald-100 dark:border-emerald-900/30",
        pill: "bg-emerald-50 text-emerald-707 border-emerald-200/50 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-800/50",
        gradient: "from-emerald-550 to-teal-500",
        icon: FiGlobe,
      };
    case "SEO":
      return {
        bg: "bg-purple-50/50 dark:bg-purple-950/10",
        text: "text-purple-600 dark:text-purple-400",
        border: "border-purple-100 dark:border-purple-900/30",
        pill: "bg-purple-50 text-purple-705 border-purple-200/50 dark:bg-purple-950/20 dark:text-purple-400 dark:border-purple-800/50",
        gradient: "from-purple-550 to-pink-500",
        icon: FiSearch,
      };
    case "Additional work":
      return {
        bg: "bg-amber-50/50 dark:bg-amber-950/10",
        text: "text-amber-600 dark:text-amber-400",
        border: "border-amber-100 dark:border-amber-900/30",
        pill: "bg-amber-50 text-amber-705 border-amber-200/50 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-800/50",
        gradient: "from-amber-550 to-orange-500",
        icon: FiPlusCircle,
      };
    case "Video Production":
      return {
        bg: "bg-rose-50/50 dark:bg-rose-950/10",
        text: "text-rose-600 dark:text-rose-400",
        border: "border-rose-100 dark:border-rose-900/30",
        pill: "bg-rose-50 text-rose-705 border-rose-200/50 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-800/50",
        gradient: "from-rose-550 to-red-500",
        icon: FiVideo,
      };
    case "Social Media Management":
      return {
        bg: "bg-sky-50/50 dark:bg-sky-950/10",
        text: "text-sky-600 dark:text-sky-400",
        border: "border-sky-100 dark:border-sky-900/30",
        pill: "bg-sky-50 text-sky-700 border-sky-200/50 dark:bg-sky-950/20 dark:text-sky-400 dark:border-sky-800/50",
        gradient: "from-sky-500 to-blue-500",
        icon: FiUsers,
      };
    case "Content Marketing":
      return {
        bg: "bg-indigo-50/50 dark:bg-indigo-950/10",
        text: "text-indigo-600 dark:text-indigo-400",
        border: "border-indigo-100 dark:border-indigo-900/30",
        pill: "bg-indigo-50 text-indigo-700 border-indigo-200/50 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-800/50",
        gradient: "from-indigo-500 to-violet-500",
        icon: FiBookOpen,
      };
    case "Branding & Identity":
      return {
        bg: "bg-fuchsia-50/50 dark:bg-fuchsia-950/10",
        text: "text-fuchsia-600 dark:text-fuchsia-400",
        border: "border-fuchsia-100 dark:border-fuchsia-900/30",
        pill: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/50 dark:bg-fuchsia-950/20 dark:text-fuchsia-400 dark:border-fuchsia-800/50",
        gradient: "from-fuchsia-500 to-pink-500",
        icon: FiTool,
      };
    case "Others":
      return {
        bg: "bg-teal-50/50 dark:bg-teal-950/10",
        text: "text-teal-605 dark:text-teal-400",
        border: "border-teal-100 dark:border-teal-900/30",
        pill: "bg-teal-50 text-teal-705 border-teal-200/50 dark:bg-teal-950/20 dark:text-teal-400 dark:border-teal-800/50",
        gradient: "from-teal-550 to-emerald-500",
        icon: FiHelpCircle,
      };
    default:
      return {
        bg: "bg-slate-50/50 dark:bg-slate-800/20",
        text: "text-slate-605 dark:text-slate-400",
        border: "border-slate-100 dark:border-slate-800",
        pill: "bg-slate-50 text-slate-650 border border-slate-200/50 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800",
        gradient: "from-slate-500 to-slate-755",
        icon: FiBriefcase,
      };
  }
};


const BRANCH_FIXED = { pondi: 0, chennai: 1, bangalore: 2, bengaluru: 2, madurai: 3, coimbatore: 4, trichy: 5 };
const getBranchClass = (branch = "") => {
  const b = String(branch).toLowerCase();
  const key = Object.keys(BRANCH_FIXED).find((k) => b.includes(k));
  if (key !== undefined) return `branch-pill branch-c${BRANCH_FIXED[key]}`;
  let h = 0;
  for (let i = 0; i < b.length; i++) h = b.charCodeAt(i) + ((h << 5) - h);
  return `branch-pill branch-c${6 + (Math.abs(h) % 2)}`;
};

// One table row. Memoized so typing in the create/edit modal (or any other
// parent state change) doesn't re-render every row.
const ClientRow = React.memo(function ClientRow({
  client,
  userMap,
  user,
  hasFullAccess,
  canViewBudget,
  isFinance,
  onView,
  onEdit,
  onDelete,
  onStatusChange,
}) {
  const cellClass =
    "px-3 py-2 bg-transparent transition-colors align-middle !border-r-0 !border-l-0";

  const nameColors = [
    "text-blue-900 dark:text-blue-400",
    "text-purple-700 dark:text-purple-400",
    "text-emerald-600 dark:text-emerald-400",
    "text-rose-600 dark:text-rose-400",
    "text-amber-650 dark:text-amber-400",
    "text-cyan-600 dark:text-cyan-400",
    "text-indigo-600 dark:text-indigo-400",
    "text-pink-600 dark:text-pink-400",
    "text-yellow-500 dark:text-yellow-400",
  ];

  // Create a simple hash based on company name length and char codes
  let hash = 0;
  if (client.companyName) {
    for (let i = 0; i < client.companyName.length; i++) {
      hash =
        client.companyName.charCodeAt(i) +
        ((hash << 5) - hash);
    }
  }
  const nameHexes = [
    "#3b82f6", // blue
    "#8b5cf6", // violet
    "#10b981", // emerald
    "#f43f5e", // rose
    "#f59e0b", // amber
    "#06b6d4", // cyan
    "#6366f1", // indigo
    "#ec4899", // pink
    "#eab308", // yellow
  ];
  const colorIndex = Math.abs(hash) % nameColors.length;
  const clientColor =
    client.color && client.color !== "#3b82f6"
      ? client.color
      : nameHexes[colorIndex];


  return (
    <motion.tr
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className={`group transition-colors ${
        client.status === "Inactive"
          ? "bg-rose-50/70 dark:bg-rose-950/20 hover:bg-rose-100/70 dark:hover:bg-rose-950/30"
          : "hover:bg-slate-50/60 dark:hover:bg-white/[0.02]"
      } border-b border-slate-100 dark:border-white/[0.04]`}
    >
      <td className={`${cellClass} relative`}>
        <div className="flex items-center gap-2.5">
          {(() => {
            const ClientIcon = getClientIconComponent(
              client.icon,
            );
            return (
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border shadow-sm transition-all duration-300"
                style={{
                  backgroundColor: `${clientColor}12`,
                  borderColor: `${clientColor}30`,
                  color: clientColor,
                }}
              >
                <ClientIcon size={12} />
              </div>
            );
          })()}
          <div className="min-w-[90px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2
                className={`font-bold transition-colors text-[12px] text-slate-900 dark:text-white truncate max-w-[170px] ${
                  hasFullAccess ||
                  (user?.department || "")
                    .toLowerCase()
                    .includes("social media")
                    ? "cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                    : ""
                }`}
                onClick={() => {
                  if (
                    hasFullAccess ||
                    (user?.department || "")
                      .toLowerCase()
                      .includes("social media")
                  ) {
                    onView(client);
                  }
                }}
              >
                {client.companyName}
              </h2>

              {/* Temporary Client badge with spinning border */}
              {client.isTemporary && (
                <span className="tc-badge" title="Temporary Client">
                  <span className="tc-badge-inner">TC</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-[9px] text-slate-600 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 rounded border border-slate-200/60 dark:border-white/10">
                {client.industry}
              </span>
              {client.onboardingDate && (
                <span className="text-[9px] text-slate-600 dark:text-slate-300 px-1.5 py-0.5 bg-slate-100 rounded dark:bg-white/10 font-medium flex items-center gap-1 border border-slate-200/60 dark:border-white/10">
                  <FiCalendar size={8} />
                  {new Date(
                    client.onboardingDate,
                  ).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "2-digit",
                  })}
                </span>
              )}
            </div>
          </div>
        </div>
      </td>
      <td className={`${cellClass} text-center w-28 px-2`}>
        {client.branch ? (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border shadow-sm ${getBranchClass(client.branch)}`}
            title={`Branch: ${client.branch}`}
          >
            <FiMapPin size={9} className="shrink-0" />
            <span>{client.branch}</span>
          </span>
        ) : (
          <span className="text-slate-400">-</span>
        )}
      </td>
      <td
        className={`${cellClass} text-center w-32 align-middle px-2`}
      >
        <div className="flex flex-col items-center gap-1.5 justify-center py-1">
          {hasFullAccess ? (
            <select
              value={client.status || "Active"}
              onChange={(e) =>
                onStatusChange(client, e.target.value)
              }
              className={`outline-none cursor-pointer pl-2 pr-5 py-0.5 rounded-md font-bold text-[9.5px] border-[1.5px] text-center w-[78px] appearance-none relative bg-no-repeat bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2364748b%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[position:right_6px_center] ${
                client.status === "Inactive"
                  ? "client-status-off bg-rose-100 text-rose-800 border-rose-400"
                  : "client-status-on bg-emerald-100 text-emerald-800 border-emerald-400"
              }`}
            >
              <option
                value="Active"
                className="text-emerald-700 font-bold"
              >
                Active
              </option>
              <option
                value="Inactive"
                className="text-rose-700 bg-white font-bold"
              >
                Inactive
              </option>
            </select>
          ) : (
            <div
              className={`px-2.5 py-0.5 rounded-md font-bold text-[9.5px] border-[1.5px] text-center w-[78px] ${
                client.status === "Inactive"
                  ? "client-status-off bg-rose-100 text-rose-800 border-rose-400"
                  : "client-status-on bg-emerald-100 text-emerald-800 border-emerald-400"
              }`}
            >
              {client.status || "Active"}
            </div>
          )}
          {client.status === "Inactive" &&
            client.inactiveReason && (
              <div
                className="text-[8.5px] text-rose-500/90 dark:text-rose-400/90 italic bg-rose-50/50 dark:bg-rose-900/10 px-1.5 py-0.5 rounded w-full max-w-[110px] text-center leading-tight border border-rose-100/50 dark:border-rose-800/20 break-words"
                title={client.inactiveReason}
              >
                {client.inactiveReason}
              </div>
            )}
        </div>
      </td>
      <td className={cellClass}>
        <div className="flex flex-col gap-1.5 py-0.5">
          {/* Project type badge(s) + service pills (recurring first) */}
          {(() => {
            const flags = getClientProjectFlags(client);
            const svcList = (
              Array.isArray(client.service)
                ? client.service
                : client.service
                  ? [client.service]
                  : []
            ).filter(Boolean);
            const rank = (svc) =>
              getServiceMeta(svc).type === "Recurring" ? 0 : 1;
            const sorted = [...svcList].sort((a, b) => rank(a) - rank(b));
            return (
              <div className="flex flex-wrap items-center gap-1.5">
                {flags.recurring && (
                  <span
                    title="Recurring project — ongoing, billed per cycle"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wider bg-emerald-600 text-white shadow-2xs whitespace-nowrap"
                  >
                    <FiRefreshCw size={9} /> Recurring
                  </span>
                )}
                {flags.oneTime && (
                  <span
                    title="One-time project — fixed scope, start to end"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wider bg-violet-600 text-white shadow-2xs whitespace-nowrap"
                  >
                    <FiLayers size={9} /> One-time
                  </span>
                )}
                {sorted.length > 0 && (flags.recurring || flags.oneTime) && (
                  <span className="w-px h-3.5 bg-slate-200 dark:bg-slate-700" />
                )}
                {sorted.map((svc) => {
                  const sConf = getServiceStyles(svc);
                  const SIcon = sConf.icon;
                  const isRecurring = rank(svc) === 0;
                  const detail = (client.serviceDetails || []).find(
                    (d) => d.name === svc,
                  );
                  return (
                    <span
                      key={svc}
                      title={`${getServiceLabel(svc)} — ${
                        detail
                          ? describeServiceSchedule(detail)
                          : isRecurring
                            ? "Recurring"
                            : "One-time"
                      }`}
                      className={`inline-flex px-2 py-0.5 rounded-full text-[8.5px] font-extrabold tracking-wider uppercase border ${sConf.pill} items-center gap-1 shadow-2xs whitespace-nowrap shrink-0`}
                    >
                      {isRecurring ? <FiRefreshCw size={9} /> : <SIcon size={9.5} />}
                      {svc}
                      {isRecurring &&
                        detail?.billingCycle &&
                        detail.billingCycle !== "Monthly" && (
                          <span className="opacity-70 normal-case">
                            · {detail.billingCycle}
                          </span>
                        )}
                    </span>
                  );
                })}
              </div>
            );
          })()}

          {/* Members - User Name & Dept Name with Dept Background Colors */}
          <div className="flex flex-wrap items-center gap-1 max-w-[360px]">
            {client.assignedTo &&
            (Array.isArray(client.assignedTo)
              ? client.assignedTo.length > 0
              : true) ? (
              Array.isArray(client.assignedTo) ? (
                client.assignedTo.map((member) => {
                  const fullUser = userMap.get(String(member._id || member));
                  const dept = fullUser?.department || "";
                  const memberName =
                    member.name || member.email || "Member";
                  const formattedDept = dept
                    ? dept.charAt(0).toUpperCase() +
                      dept.slice(1)
                    : "";
                  const mStyle = getMemberDeptStyle(dept);
                  return (
                    <span
                      key={member._id || member}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ${mStyle.pillBg} shadow-2xs border transition-all cursor-default whitespace-nowrap shrink-0 pr-2.5`}
                      title={`${memberName}${formattedDept ? ` · ${formattedDept}` : ""}`}
                    >
                      {renderUserAvatarSmall(
                        fullUser,
                        "w-[18px] h-[18px] text-[8.5px]",
                      )}
                      <span className={`text-[10px] font-bold ${mStyle.nameColor} whitespace-nowrap`}>
                        {memberName}
                      </span>
                      {formattedDept && (
                        <>
                          <span className={`w-[1px] h-2.5 ${mStyle.divider} shrink-0`}></span>
                          <span
                            className={`text-[8.5px] font-extrabold ${mStyle.deptColor} whitespace-nowrap`}
                          >
                            {formattedDept}
                          </span>
                        </>
                      )}
                    </span>
                  );
                })
              ) : (
                (() => {
                  const singleMember = client.assignedTo;
                  const fullUser = userMap.get(String(singleMember._id || singleMember));
                  const dept = fullUser?.department || "";
                  const memberName =
                    singleMember.name ||
                    singleMember.email ||
                    "Member";
                  const formattedDept = dept
                    ? dept.charAt(0).toUpperCase() +
                      dept.slice(1)
                    : "";
                  const mStyle = getMemberDeptStyle(dept);
                  return (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ${mStyle.pillBg} shadow-2xs border transition-all cursor-default whitespace-nowrap shrink-0 pr-2.5`}
                      title={`${memberName}${formattedDept ? ` · ${formattedDept}` : ""}`}
                    >
                      {renderUserAvatarSmall(
                        fullUser,
                        "w-[18px] h-[18px] text-[8.5px]",
                      )}
                      <span className={`text-[10px] font-bold ${mStyle.nameColor} whitespace-nowrap`}>
                        {memberName}
                      </span>
                      {formattedDept && (
                        <>
                          <span className={`w-[1px] h-2.5 ${mStyle.divider} shrink-0`}></span>
                          <span
                            className={`text-[8.5px] font-extrabold ${mStyle.deptColor} whitespace-nowrap`}
                          >
                            {formattedDept}
                          </span>
                        </>
                      )}
                    </span>
                  );
                })()
              )
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-white/10 italic text-[9.5px] whitespace-nowrap shrink-0">
                <FiUser size={9} />
                <span>Unassigned</span>
              </span>
            )}
          </div>
        </div>
      </td>
      <td className={cellClass}>
        <div className="flex flex-wrap items-center gap-1 max-w-[300px] py-0.5">
          {client.posts > 0 && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 font-bold text-[9.5px]"
              title="Posts"
            >
              <FiLayers
                size={10}
                className="text-blue-500"
              />
              {client.posts} Posts
            </span>
          )}
          {client.reels > 0 && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60 font-bold text-[9.5px]"
              title="Reels"
            >
              <FiVideo
                size={10}
                className="text-purple-500"
              />
              {client.reels} Reels
            </span>
          )}
          {client.story > 0 && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 font-bold text-[9.5px]"
              title="Stories"
            >
              <FiVideo
                size={10}
                className="text-rose-500"
              />
              {client.story} Stories
            </span>
          )}
          {client.needDslr &&
            client.needDslr !== "No DSLR" && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 font-bold text-[9.5px]"
                title="DSLR Requirement"
              >
                <FiVideo
                  size={10}
                  className="text-amber-500"
                />
                DSLR: {client.needDslr}
              </span>
            )}
          {client.pages > 0 && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 font-bold text-[9.5px]"
              title="Website Pages"
            >
              <FiGlobe
                size={10}
                className="text-emerald-500"
              />
              {client.pages} Pages
            </span>
          )}
          {client.onpage && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 font-bold text-[9.5px]"
              title="SEO On-Page"
            >
              <FiSearch
                size={10}
                className="text-orange-500"
              />
              On-Page
            </span>
          )}
          {client.offpage && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 font-bold text-[9.5px]"
              title="SEO Off-Page"
            >
              <FiSearch
                size={10}
                className="text-orange-500"
              />
              Off-Page
            </span>
          )}
          {!client.posts &&
            !client.reels &&
            !client.story &&
            !client.pages &&
            !client.onpage &&
            !client.offpage && (
              <span className="text-[10.5px] text-slate-400 dark:text-slate-400 italic px-1 font-medium">
                No deliverables set.
              </span>
            )}
        </div>
      </td>
      {canViewBudget && (
        <td className={`${cellClass} text-left w-36`}>
          <div className="flex flex-col gap-0.5 py-1">
            <div className="flex items-baseline gap-1 font-extrabold text-[12px] text-slate-900 dark:text-slate-100">
              <span className="text-[10px] text-slate-400 dark:text-slate-400 font-semibold">₹</span>
              <span>
                {Number(
                  client.totalBudget || client.budget || 0
                ).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[9.5px] text-slate-500 dark:text-slate-400 font-medium">
              <span>Base: ₹{Number(client.budget || 0).toLocaleString("en-IN")}</span>
              {Number(client.gst) > 0 ? (
                <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/10">
                  +{client.gst}% GST
                </span>
              ) : null}
            </div>
          </div>
        </td>
      )}
      <td className={`${cellClass} text-left w-36`}>
        {client.locationLink ? (
          <a
            href={normalizeMapUrl(client.locationLink)}
            target="_blank"
            rel="noopener noreferrer"
            title="Open location in Maps"
            className="group relative block w-28 h-12 overflow-hidden rounded-xl border border-slate-200/80 dark:border-slate-700/60 shadow-sm hover:shadow-md hover:border-emerald-400 transition-all"
            style={{
              backgroundColor: "#e8f1ec",
              backgroundImage:
                "linear-gradient(135deg, rgba(16,185,129,0.14) 0 30%, transparent 30% 100%), linear-gradient(rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.35) 1px, transparent 1px)",
              backgroundSize: "100% 100%, 14px 14px, 14px 14px",
            }}
          >
            <span className="absolute left-0 right-0 top-[55%] h-[3px] -rotate-6 bg-white/90" />
            <span className="absolute inset-0 flex items-center justify-center pb-2">
              <FiMapPin size={20} className="text-rose-500 drop-shadow group-hover:scale-110 transition-transform" />
            </span>
            <span className="absolute bottom-0 inset-x-0 flex items-center justify-center gap-1 bg-slate-900/70 py-0.5 text-[9px] font-bold text-white">
              View Map <FiExternalLink size={9} />
            </span>
          </a>
        ) : (
          <span className="text-[10.5px] italic text-slate-400">No location</span>
        )}
      </td>
      {user?.role === "team" && !isFinance && (
        <td className={cellClass}>
          <div className="flex items-center gap-1">
            {client.createdBy ? (
              (() => {
                const uCol = getUserColor(
                  client.createdBy._id || client.createdBy,
                );
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md ${uCol.bg} ${uCol.text} border ${uCol.border} font-bold text-[10.5px]`}
                  >
                    <FiUser size={10} />
                    <span>
                      {client.createdBy.name ||
                        client.createdBy.email}
                    </span>
                  </span>
                );
              })()
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-dashed border-slate-205 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/10 text-slate-450 dark:text-slate-500 italic text-[10.5px]">
                <FiUser size={10} />
                <span>System / Admin</span>
              </span>
            )}
          </div>
        </td>
      )}
      <td className={`${cellClass} text-center w-20`}>
          <div className="flex items-center justify-center gap-1.5">
            <button
              onClick={() => {
                onView(client);
              }}
              className="w-7 h-7 flex items-center justify-center bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100 dark:hover:bg-teal-500/25 text-teal-600 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 rounded-lg transition-all shadow-2xs hover:shadow active:scale-95 cursor-pointer"
              title="View Record"
            >
              <FiEye size={12} className="stroke-[2.5]" />
            </button>
            {hasFullAccess && (
              <>
                <button
                  onClick={() => onEdit(client)}
                  className="w-7 h-7 flex items-center justify-center bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-600 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 rounded-lg transition-all shadow-2xs hover:shadow active:scale-95 cursor-pointer"
                  title="Edit Record"
                >
                  <FiEdit size={12} className="stroke-[2.5]" />
                </button>
                <button
                  onClick={() => onDelete(client)}
                  className="w-7 h-7 flex items-center justify-center bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-lg transition-all shadow-2xs hover:shadow active:scale-95 cursor-pointer"
                  title="Delete Record"
                >
                  <FiTrash2
                    size={12}
                    className="stroke-[2.5]"
                  />
                </button>
              </>
            )}
          </div>
        </td>
    </motion.tr>
  );
});

const normalizeMapUrl = (link) => (/^https?:\/\//i.test(link) ? link : `https://${link}`);

const ClientMapPreview = ({ link }) => {
  const [state, setState] = useState({ link: "", query: "", failed: false });
  const href = normalizeMapUrl(link);

  useEffect(() => {
    let active = true;
    axiosInstance
      .get("/clients/map-embed", { params: { url: href } })
      .then((res) => {
        const query = res?.data?.query ?? res?.query ?? "";
        if (active) setState({ link, query, failed: !query });
      })
      .catch(() => active && setState({ link, query: "", failed: true }));
    return () => {
      active = false;
    };
  }, [link, href]);

  const loading = state.link !== link;
  const embed = state.query
    ? `https://maps.google.com/maps?q=${encodeURIComponent(state.query)}&z=16&output=embed`
    : "";

  return (
    <div className="col-span-full min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/60 bg-white dark:bg-slate-900 shadow-sm">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-800">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <FiMapPin size={12} className="text-rose-500" /> Location
        </span>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
        >
          Open in Maps <FiExternalLink size={10} />
        </a>
      </div>
      <div className="relative h-60 sm:h-72 lg:h-80 bg-slate-100 dark:bg-slate-800">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
          </div>
        ) : embed ? (
          <iframe
            title="Client location map"
            src={embed}
            className="absolute inset-0 h-full w-full border-0"
            loading="lazy"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4 text-center">
            <FiMapPin size={22} className="text-slate-400" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Map preview unavailable for this link</p>
            <p className="text-[11px] text-slate-400">Use “Open in Maps” to view the location.</p>
          </div>
        )}
      </div>
    </div>
  );
};

/* ───────── MOBILE CARD (shown < md only; desktop keeps the table) ───────── */
const MOBILE_DELIVERABLES = [
  { key: "posts", label: (v) => `${v} Posts`, cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60", icon: FiLayers },
  { key: "reels", label: (v) => `${v} Reels`, cls: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60", icon: FiVideo },
  { key: "story", label: (v) => `${v} Stories`, cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60", icon: FiVideo },
  { key: "pages", label: (v) => `${v} Pages`, cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60", icon: FiGlobe },
];

const ClientCard = React.memo(function ClientCard({
  client,
  userMap,
  user,
  hasFullAccess,
  canViewBudget,
  isFinance,
  onView,
  onEdit,
  onDelete,
  onStatusChange,
}) {
  const nameHexes = ["#3b82f6", "#8b5cf6", "#10b981", "#f43f5e", "#f59e0b", "#06b6d4", "#6366f1", "#ec4899", "#eab308"];
  let hash = 0;
  for (let i = 0; i < (client.companyName || "").length; i++) {
    hash = client.companyName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const clientColor =
    client.color && client.color !== "#3b82f6"
      ? client.color
      : nameHexes[Math.abs(hash) % nameHexes.length];
  const ClientIcon = getClientIconComponent(client.icon);
  const inactive = client.status === "Inactive";
  const canOpen =
    hasFullAccess ||
    (user?.department || "").toLowerCase().includes("social media");

  const flags = getClientProjectFlags(client);
  const svcList = (
    Array.isArray(client.service) ? client.service : client.service ? [client.service] : []
  ).filter(Boolean);
  const rank = (svc) => (getServiceMeta(svc).type === "Recurring" ? 0 : 1);
  const services = [...svcList].sort((a, b) => rank(a) - rank(b));

  const members = Array.isArray(client.assignedTo)
    ? client.assignedTo
    : client.assignedTo
      ? [client.assignedTo]
      : [];

  const hasDeliverables =
    MOBILE_DELIVERABLES.some((d) => client[d.key] > 0) ||
    (client.needDslr && client.needDslr !== "No DSLR") ||
    client.onpage ||
    client.offpage;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`rounded-2xl border shadow-xs overflow-hidden ${
        inactive
          ? "bg-rose-50/70 dark:bg-rose-950/20 border-rose-200/70 dark:border-rose-900/40"
          : "theme-bg-card border-slate-200/80 dark:border-white/[0.06]"
      }`}
    >
      {/* accent bar */}
      <div className="h-1" style={{ backgroundColor: clientColor }} />

      <div className="p-3.5 space-y-3">
        {/* Header: icon + name + status */}
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              backgroundColor: `${clientColor}14`,
              borderColor: `${clientColor}35`,
              color: clientColor,
            }}
          >
            <ClientIcon size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2
                onClick={() => canOpen && onView(client)}
                className="text-[14px] font-extrabold leading-tight text-slate-900 dark:text-white truncate"
              >
                {client.companyName}
              </h2>
              {client.isTemporary && (
                <span className="tc-badge shrink-0" title="Temporary Client">
                  <span className="tc-badge-inner">TC</span>
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
              {client.industry && <span>{client.industry}</span>}
              {client.industry && client.onboardingDate && <span className="opacity-40">•</span>}
              {client.onboardingDate && (
                <span className="inline-flex items-center gap-1">
                  <FiCalendar size={10} />
                  {new Date(client.onboardingDate).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "2-digit",
                  })}
                </span>
              )}
            </div>
          </div>

          {hasFullAccess ? (
            <select
              value={client.status || "Active"}
              onChange={(e) => onStatusChange(client, e.target.value)}
              className={`shrink-0 h-8 pl-2.5 pr-2 rounded-lg font-bold text-[11px] border-[1.5px] outline-none cursor-pointer ${
                inactive
                  ? "client-status-off bg-rose-100 text-rose-800 border-rose-400"
                  : "client-status-on bg-emerald-100 text-emerald-800 border-emerald-400"
              }`}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          ) : (
            <span
              className={`shrink-0 px-2.5 py-1 rounded-lg font-bold text-[11px] border-[1.5px] ${
                inactive
                  ? "client-status-off bg-rose-100 text-rose-800 border-rose-400"
                  : "client-status-on bg-emerald-100 text-emerald-800 border-emerald-400"
              }`}
            >
              {client.status || "Active"}
            </span>
          )}
        </div>

        {inactive && client.inactiveReason && (
          <div className="text-[11px] italic text-rose-600 dark:text-rose-300 bg-rose-100/60 dark:bg-rose-900/20 border border-rose-200/60 dark:border-rose-800/30 rounded-lg px-2.5 py-1.5 leading-snug">
            {client.inactiveReason}
          </div>
        )}

        {/* Branch + project type + services */}
        <div className="flex flex-wrap items-center gap-1.5">
          {client.branch && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${getBranchClass(client.branch)}`}>
              <FiMapPin size={9} />
              {client.branch}
            </span>
          )}
          {flags.recurring && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wider bg-emerald-600 text-white">
              <FiRefreshCw size={9} /> Recurring
            </span>
          )}
          {flags.oneTime && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wider bg-violet-600 text-white">
              <FiLayers size={9} /> One-time
            </span>
          )}
          {services.map((svc) => {
            const sConf = getServiceStyles(svc);
            const SIcon = sConf.icon;
            const isRecurring = rank(svc) === 0;
            return (
              <span
                key={svc}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold tracking-wider uppercase border ${sConf.pill}`}
              >
                {isRecurring ? <FiRefreshCw size={9} /> : <SIcon size={9.5} />}
                {svc}
              </span>
            );
          })}
        </div>

        {/* Members */}
        <div>
          <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
            Team
          </div>
          {members.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {members.map((member) => {
                const fullUser = userMap.get(String(member._id || member));
                const dept = fullUser?.department || "";
                const mStyle = getMemberDeptStyle(dept);
                const memberName = member.name || member.email || fullUser?.name || "Member";
                const formattedDept = dept ? dept.charAt(0).toUpperCase() + dept.slice(1) : "";
                return (
                  <span
                    key={member._id || member}
                    className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border ${mStyle.pillBg}`}
                  >
                    {renderUserAvatarSmall(fullUser, "w-[20px] h-[20px] text-[9px]")}
                    <span className={`text-[11px] font-bold ${mStyle.nameColor}`}>{memberName}</span>
                    {formattedDept && (
                      <span className={`text-[9px] font-extrabold ${mStyle.deptColor}`}>{formattedDept}</span>
                    )}
                  </span>
                );
              })}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] italic text-slate-400">
              <FiUser size={10} /> Unassigned
            </span>
          )}
        </div>

        {/* Deliverables */}
        {hasDeliverables && (
          <div>
            <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
              Deliverables
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MOBILE_DELIVERABLES.filter((d) => client[d.key] > 0).map((d) => {
                const DIcon = d.icon;
                return (
                  <span key={d.key} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border font-bold text-[10.5px] ${d.cls}`}>
                    <DIcon size={10} />
                    {d.label(client[d.key])}
                  </span>
                );
              })}
              {client.needDslr && client.needDslr !== "No DSLR" && (
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border font-bold text-[10.5px] bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60">
                  <FiVideo size={10} /> DSLR: {client.needDslr}
                </span>
              )}
              {client.onpage && (
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border font-bold text-[10.5px] bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60">
                  <FiSearch size={10} /> On-Page
                </span>
              )}
              {client.offpage && (
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border font-bold text-[10.5px] bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60">
                  <FiSearch size={10} /> Off-Page
                </span>
              )}
            </div>
          </div>
        )}

        {/* Budget + Location */}
        {(canViewBudget || client.locationLink) && (
          <div className="grid grid-cols-2 gap-2">
            {canViewBudget && (
              <div className={`rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.06] px-3 py-2 ${client.locationLink ? "" : "col-span-2"}`}>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">Budget</div>
                <div className="text-[15px] font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                  ₹{Number(client.totalBudget || client.budget || 0).toLocaleString("en-IN")}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  Base ₹{Number(client.budget || 0).toLocaleString("en-IN")}
                  {Number(client.gst) > 0 ? ` · +${client.gst}% GST` : ""}
                </div>
              </div>
            )}
            {client.locationLink && (
              <a
                href={normalizeMapUrl(client.locationLink)}
                target="_blank"
                rel="noopener noreferrer"
                className={`rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 flex flex-col items-center justify-center gap-1 py-2 active:scale-[0.98] transition-transform ${canViewBudget ? "" : "col-span-2"}`}
              >
                <FiMapPin size={18} className="text-rose-500" />
                <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                  View Map <FiExternalLink size={10} />
                </span>
              </a>
            )}
          </div>
        )}

        {/* Assigned by (team role only, same rule as the table) */}
        {user?.role === "team" && !isFinance && (
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400">
            <span className="font-extrabold uppercase tracking-wider text-[9.5px] text-slate-400">Assigned by</span>
            <span className="font-bold">
              {client.createdBy ? client.createdBy.name || client.createdBy.email : "System / Admin"}
            </span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={() => onView(client)}
            className="flex-1 h-10 rounded-xl flex items-center justify-center gap-1.5 text-[12px] font-bold bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 active:scale-[0.97] transition-transform cursor-pointer"
          >
            <FiEye size={14} /> View
          </button>
          {hasFullAccess && (
            <>
              <button
                onClick={() => onEdit(client)}
                className="flex-1 h-10 rounded-xl flex items-center justify-center gap-1.5 text-[12px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 active:scale-[0.97] transition-transform cursor-pointer"
              >
                <FiEdit size={14} /> Edit
              </button>
              <button
                onClick={() => onDelete(client)}
                aria-label="Delete client"
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 active:scale-[0.97] transition-transform cursor-pointer"
              >
                <FiTrash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
});

const Clients = () => {
  const dispatch = useDispatch();

  const { clients, loading } = useSelector((state) => state.clients);
  const { users } = useSelector((state) => state.users);
  const { user } = useSelector((state) => state.auth);
  const { projects } = useSelector((state) => state.projects);
  const { tasks } = useSelector((state) => state.tasks);

  const deptLower = (
    user?.department ||
    user?.profile?.department ||
    ""
  ).toLowerCase();
  const roleLower = (user?.role || "").toLowerCase().replace(/[\s_-]+/g, "");
  const desigLower = (user?.designation || "").toLowerCase();

  const isFinance =
    deptLower.includes("finance") ||
    deptLower.includes("account") ||
    roleLower === "finance" ||
    roleLower === "accountant" ||
    desigLower.includes("finance") ||
    desigLower.includes("account");

  const isSocialMediaManager =
    roleLower === "socialmediamanager" ||
    roleLower === "socialmediahead" ||
    deptLower.includes("social media head") ||
    deptLower.includes("social media manager") ||
    location.pathname.includes("/socialmediamanager");

  const isAdminOrOperationManager =
    roleLower === "admin" ||
    roleLower === "operationmanager" ||
    roleLower === "operation manager" ||
    deptLower.includes("managing partner") ||
    deptLower.includes("operation manager") ||
    roleLower.includes("managing partner") ||
    roleLower.includes("operation manager");

  const canManageClients =
    (roleLower === "admin" ||
    roleLower === "operationmanager" ||
    isFinance) &&
    !isSocialMediaManager;

  const canViewBudget =
    (roleLower === "admin" || roleLower === "operationmanager" || isFinance) &&
    !isSocialMediaManager;

  const hasFullAccess = canManageClients;

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [serviceFilter, setServiceFilter] = useState("All");
  // "All" | "Recurring" | "One-time" — a client with both kinds matches either
  const [projectTypeFilter, setProjectTypeFilter] = useState("All");
  const [clientNameFilter, setClientNameFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [temporaryFilter, setTemporaryFilter] = useState("All"); // All | Temporary | Regular
  const [branchFilter, setBranchFilter] = useState("All");
  const [memberFilter, setMemberFilter] = useState("All");
  const [showMemberFilterDropdown, setShowMemberFilterDropdown] =
    useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [clientToDelete, setClientToDelete] = useState(null);
  const [viewClient, setViewClient] = useState(null);
  const [showViewOffcanvas, setShowViewOffcanvas] = useState(false);
  const [showContactsOffcanvas, setShowContactsOffcanvas] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [viewOffcanvasTab, setViewOffcanvasTab] = useState("Overview");
  const [activeTab, setActiveTab] = useState("profile"); // 'profile', 'service', 'finance'
  const [editingRowIndex, setEditingRowIndex] = useState(null);
  const [editRowData, setEditRowData] = useState(null);

  const predefinedAuthMethods = [
    {
      method: "Email OTP",
      subtitle: "OTP will be sent to email",
      defaultStatus: "Not Configured",
    },
    {
      method: "WhatsApp OTP",
      subtitle: "OTP will be sent via WhatsApp",
      defaultStatus: "Not Configured",
    },
    {
      method: "Two-Factor Authentication",
      subtitle: "Additional layer of security",
      defaultStatus: "Not Configured",
    },
    {
      method: "SMS / Message OTP",
      subtitle: "OTP will be sent via SMS",
      defaultStatus: "Not Configured",
    },
    {
      method: "Voice Call OTP",
      subtitle: "OTP will be sent via voice call",
      defaultStatus: "Not Configured",
    },
    {
      method: "Authenticator App",
      subtitle: "TOTP / Authenticator app",
      defaultStatus: "Not Configured",
    },
    {
      method: "Selfie Verification",
      subtitle: "Verify using selfie",
      defaultStatus: "Disabled",
    },
    {
      method: "Backup Codes",
      subtitle: "Use backup codes to login",
      defaultStatus: "Not Configured",
    },
  ];
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(7);


  const initialForm = INITIAL_CLIENT_FORM;

  const [formData, setFormData] = useState(initialForm);

  const handleServiceChange = useCallback((services) => {
    setFormData((prev) => ({
      ...prev,
      service: services,
    }));
  }, []);

  const handleAssignedChange = useCallback((assigned) => {
    setFormData((prev) => ({
      ...prev,
      assignedTo: assigned,
    }));
  }, []);

  const handleChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  }, []);

  const calculateTotal = useCallback(() => {
    const budget = Number(formData.budget || 0);
    const gst = Number(formData.gst || 0);
    return budget + (budget * gst) / 100;
  }, [formData.budget, formData.gst]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.companyName || formData.companyName.trim() === "") {
      toast.error("Company Name is required");
      return;
    }

    if (!formData.branch || formData.branch.trim() === "") {
      toast.error("Branch is required");
      return;
    }
    
    if (!formData.industry || formData.industry.trim() === "") {
      toast.error("Industry is required");
      return;
    }
    
    // Phone number is optional

    const serviceError = validateServiceDetails(formData.serviceDetails);
    if (serviceError) {
      toast.error(serviceError);
      setActiveTab("service");
      return;
    }

    const payload = {
      ...formData,
      service: formData.serviceDetails.map((d) => d.name),
      projectType: deriveProjectType(formData.serviceDetails),
      budget: formData.budget === "" ? 0 : Number(formData.budget),
      gst: formData.gst === "" ? 18 : Number(formData.gst),
      reels: formData.reels === "" ? 0 : Number(formData.reels),
      posts: formData.posts === "" ? 0 : Number(formData.posts),
      story: formData.story === "" ? 0 : Number(formData.story),
      pages: formData.pages === "" ? 0 : Number(formData.pages),
      totalBudget: calculateTotal(),
    };

    if (!canViewBudget) {
      delete payload.budget;
      delete payload.gst;
      delete payload.totalBudget;
    }

    if (!payload.assignedTo) {
      delete payload.assignedTo;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (editId) {
        await dispatch(updateClient({ id: editId, data: payload })).unwrap();
      } else {
        await dispatch(createClient(payload)).unwrap();
      }

      setShowModal(false);
      setFormData(initialForm);
      setEditId(null);
    } catch (err) {
      toast.error(err || "Failed to save client");
    } finally {
      setIsSubmitting(false);
    }
  };

  
  const handleNextStep = () => {
    if (activeTab === "profile") {
      if (!formData.companyName || formData.companyName.trim() === "") {
        toast.error("Company Name is required");
        return;
      }
      if (!formData.branch || formData.branch.trim() === "") {
        toast.error("Branch is required");
        return;
      }
      if (!formData.industry || formData.industry.trim() === "") {
        toast.error("Industry Sector is required");
        return;
      }
      setActiveTab("branding");
    } else if (activeTab === "branding") {
      setActiveTab("service");
    } else if (activeTab === "service") {
      const serviceError = validateServiceDetails(formData.serviceDetails);
      if (serviceError) {
        toast.error(serviceError);
        return;
      }
      if (canViewBudget) {
        setActiveTab("finance");
      }
    }
  };

  const handleEdit = useCallback((client) => {
    setFormData({
      ...client,
      branch: client.branch || "",
      color: client.color || "#3b82f6",
      icon: client.icon || "FaRegBuilding",
      status: client.status || "Active",
      spoc: client.spoc || "",
      designation: client.designation || "",
      locationLink: client.locationLink || "",
      onboardingDate: client.onboardingDate
        ? new Date(client.onboardingDate).toISOString().split("T")[0]
        : "",
      service: Array.isArray(client.service)
        ? client.service
        : client.service
          ? [client.service]
          : [],
      serviceDetails: normalizeServiceDetails(client),
      assignedTo: Array.isArray(client.assignedTo)
        ? client.assignedTo.map((u) => u._id || u)
        : client.assignedTo
          ? [client.assignedTo._id || client.assignedTo]
          : [],
      authMethods: client.authMethods || [],
    });
    setEditId(client._id);
    setActiveTab("profile");
    setShowModal(true);
  }, []);

  const handleViewClient = useCallback((client) => {
    setViewClient(client);
    setShowViewOffcanvas(true);
  }, []);

  
  // Escape modal listener
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape" && showModal) {
        setShowModal(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [showModal]);

  const handleStatusChange = useCallback(async (client, newStatus) => {
    if (client.status === newStatus) return;

    let reason = "";
    if (newStatus === "Inactive") {
      reason = window.prompt(
        "Please enter a reason for making the client Inactive:",
      );
      if (reason === null) return; // User cancelled
    }

    const payload = {
      ...client,
      status: newStatus,
      inactiveReason: reason,
      assignedTo: Array.isArray(client.assignedTo)
        ? client.assignedTo.map((u) => u._id || u)
        : client.assignedTo
          ? [client.assignedTo._id || client.assignedTo]
          : [],
    };
    await dispatch(updateClient({ id: client._id, data: payload }));
  }, [dispatch]);

  const allUsers = useMemo(() => {
    return users || [];
  }, [users]);

  // Instant O(1) Lookups for User details and Project counts (Performance Optimization)
  const userMap = useMemo(() => {
    const map = new Map();
    if (users && Array.isArray(users)) {
      for (let i = 0; i < users.length; i++) {
        const u = users[i];
        if (u._id) map.set(String(u._id), u);
        if (u.id) map.set(String(u.id), u);
      }
    }
    return map;
  }, [users]);

  // Filter clients by branch for Social Media Head (Chennai branch only)
  const scopedClients = useMemo(() => {
    if (!clients) return [];
    if (isSocialMediaManager) {
      return clients.filter(
        (c) => (c.branch || "").trim().toLowerCase() === "chennai"
      );
    }
    return clients;
  }, [clients, isSocialMediaManager]);

  const uniqueClientNames = useMemo(() => {
    const names = (scopedClients || []).map((c) => c.companyName).filter(Boolean);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [scopedClients]);

  const uniqueIndustries = useMemo(() => {
    const industries = (scopedClients || []).map((c) => c.industry).filter(Boolean);
    return [...new Set(industries)].sort((a, b) => a.localeCompare(b));
  }, [scopedClients]);

  const uniqueBranches = useMemo(() => {
    const branches = (scopedClients || clients || [])
      .map((c) => (c.branch || "").trim())
      .filter(Boolean);
    const set = new Set(["Pondicherry", "Chennai"]);
    branches.forEach((b) => set.add(b));
    return Array.from(set);
  }, [scopedClients, clients]);

  // Typing stays instant; the list filters on a deferred value
  const deferredSearch = useDeferredValue(searchTerm);

  const filteredClients = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return (
      (scopedClients || [])
        .filter((client) => {
          const matchesSearch =
            !q ||
            (client.companyName || "").toLowerCase().includes(q) ||
            (client.industry || "").toLowerCase().includes(q);

          const matchesService =
            serviceFilter === "All"
              ? true
              : Array.isArray(client.service)
                ? client.service.includes(serviceFilter)
                : client.service === serviceFilter;

          const flags = getClientProjectFlags(client);
          const matchesProjectType =
            projectTypeFilter === "All" ||
            (projectTypeFilter === "Recurring" && flags.recurring) ||
            (projectTypeFilter === "One-time" && flags.oneTime);

          const matchesClientName =
            clientNameFilter === "All"
              ? true
              : client.companyName === clientNameFilter;

          const matchesStatus =
            statusFilter === "All" ? true : client.status === statusFilter;

          const matchesTemporary =
            temporaryFilter === "All"
              ? true
              : temporaryFilter === "Temporary"
                ? !!client.isTemporary
                : !client.isTemporary;

          const matchesBranch =
            branchFilter === "All"
              ? true
              : (client.branch || "").trim().toLowerCase() ===
                branchFilter.trim().toLowerCase();

          const matchesMember =
            memberFilter === "All"
              ? true
              : Array.isArray(client.assignedTo)
                ? client.assignedTo.some((m) => (m._id || m) === memberFilter)
                : client.assignedTo &&
                  (client.assignedTo._id || client.assignedTo) === memberFilter;

          return (
            matchesSearch &&
            matchesService &&
            matchesProjectType &&
            matchesClientName &&
            matchesStatus &&
            matchesTemporary &&
            matchesBranch &&
            matchesMember
          );
        })
        // Sort A → Z by company name (ascending)
        .sort((a, b) =>
          (a.companyName || "").localeCompare(b.companyName || "", undefined, {
            sensitivity: "base",
          }),
        )
    );
  }, [
    scopedClients,
    deferredSearch,
    serviceFilter,
    projectTypeFilter,
    clientNameFilter,
    memberFilter,
    statusFilter,
    temporaryFilter,
    branchFilter,
  ]);

  // Reset pagination to page 1 when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [deferredSearch, serviceFilter, projectTypeFilter, clientNameFilter, memberFilter, statusFilter, temporaryFilter, branchFilter]);

  const totalItems = filteredClients.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  const paginatedClients = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredClients.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredClients, currentPage, itemsPerPage]);

  // One pass over the clients for every tab / chip count
  const {
    totalClientsCount,
    activeClientsCount,
    inactiveClientsCount,
    temporaryClientsCount,
    projectTypeCounts,
  } = useMemo(() => {
    const acc = {
      totalClientsCount: 0,
      activeClientsCount: 0,
      inactiveClientsCount: 0,
      temporaryClientsCount: 0,
      projectTypeCounts: { recurring: 0, oneTime: 0 },
    };
    for (const c of scopedClients || []) {
      acc.totalClientsCount += 1;
      if (c.status === "Inactive") acc.inactiveClientsCount += 1;
      else acc.activeClientsCount += 1;
      if (c.isTemporary) acc.temporaryClientsCount += 1;
      const f = getClientProjectFlags(c);
      if (f.recurring) acc.projectTypeCounts.recurring += 1;
      if (f.oneTime) acc.projectTypeCounts.oneTime += 1;
    }
    return acc;
  }, [scopedClients]);

  return (
    <div className="min-h-screen pb-12 transition-colors duration-300">
      {/* QUICK METRICS & STATUS TABS (No.of Clients & Active/Inactive filter) */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div className="cl-scroll-row flex items-center gap-1 sidebar-bg p-1 rounded-xl shadow-2xs">
          {/* All Clients Tab */}
          <button
            type="button"
            onClick={() => setStatusFilter("All")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              statusFilter === "All"
                ? "bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-sm ring-1 ring-slate-200 dark:ring-slate-700"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            <FiBriefcase
              size={12}
              className={
                statusFilter === "All" ? "text-blue-500" : "opacity-60"
              }
            />
            <span>All Clients</span>
            <span
              className={`px-1.5 py-px rounded-full text-[9.5px] font-black ${
                statusFilter === "All"
                  ? "bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {totalClientsCount}
            </span>
          </button>

          {/* Active Clients Tab */}
          <button
            type="button"
            onClick={() => setStatusFilter("Active")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              statusFilter === "Active"
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 shadow-sm ring-1 ring-emerald-300 dark:ring-emerald-700"
                : "text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Active Clients</span>
            <span className="px-1.5 py-px rounded-full text-[9.5px] font-black bg-emerald-100/80 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
              {activeClientsCount}
            </span>
          </button>

          {/* Inactive Clients Tab */}
          <button
            type="button"
            onClick={() => setStatusFilter("Inactive")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              statusFilter === "Inactive"
                ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 shadow-sm ring-1 ring-rose-300 dark:ring-rose-700"
                : "text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span>Inactive Clients</span>
            <span className="px-1.5 py-px rounded-full text-[9.5px] font-black bg-rose-100/80 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300">
              {inactiveClientsCount}
            </span>
          </button>

          {/* Temporary Clients Tab (click again to clear) */}
          <button
            type="button"
            aria-pressed={temporaryFilter === "Temporary"}
            title={
              temporaryFilter === "Temporary"
                ? "Click to show all clients"
                : "Show temporary clients only"
            }
            onClick={() =>
              setTemporaryFilter(temporaryFilter === "Temporary" ? "All" : "Temporary")
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              temporaryFilter === "Temporary"
                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 shadow-sm ring-1 ring-amber-300 dark:ring-amber-700"
                : "text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400"
            }`}
          >
            <FiClock size={12} className={temporaryFilter === "Temporary" ? "text-amber-500" : "opacity-60"} />
            <span>Temporary Clients</span>
            <span className="px-1.5 py-px rounded-full text-[9.5px] font-black bg-amber-100/80 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
              {temporaryClientsCount}
            </span>
          </button>
        </div>

        {/* PROJECT TYPE FILTER (Recurring / One-time) — click again to clear */}
        <div className="cl-scroll-row flex items-center gap-1 sidebar-bg p-1 rounded-xl shadow-2xs">
          {[
            {
              id: "Recurring",
              hint: "Ongoing monthly services (DM, SEO)",
              icon: FiRefreshCw,
              count: projectTypeCounts.recurring,
              active:
                "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-300 dark:ring-emerald-700",
              iconCls: "text-emerald-600 dark:text-emerald-400",
              countCls:
                "bg-emerald-100/80 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300",
            },
            {
              id: "One-time",
              hint: "Fixed scope, start-end (Branding, Website)",
              icon: FiLayers,
              count: projectTypeCounts.oneTime,
              active:
                "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 ring-1 ring-violet-300 dark:ring-violet-700",
              iconCls: "text-violet-600 dark:text-violet-400",
              countCls:
                "bg-violet-100/80 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300",
            },
          ].map((t) => {
            const isOn = projectTypeFilter === t.id;
            const TIcon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                title={`${t.hint}${isOn ? " — click to show all" : ""}`}
                aria-pressed={isOn}
                onClick={() => setProjectTypeFilter(isOn ? "All" : t.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  isOn
                    ? `${t.active} shadow-sm`
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <TIcon size={12} className={isOn ? t.iconCls : "opacity-60"} />
                <span>{t.id} Project</span>
                <span className={`px-1.5 py-px rounded-full text-[9.5px] font-black ${t.countCls}`}>
                  {t.count}
                </span>
                {isOn && <FiCheck size={12} className={`stroke-[3] ${t.iconCls}`} />}
              </button>
            );
          })}
        </div>

        {/* Filter Results Count Indicator */}
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span>Showing:</span>
          <span className="px-2.5 py-1 rounded-lg sidebar-bg text-slate-700 dark:text-slate-200 font-extrabold shadow-2xs">
            {filteredClients.length} of {totalClientsCount} Clients
          </span>
        </div>
      </div>

      {/* SEARCH + FILTER CONTROLS */}
      <div className="mb-4 flex flex-nowrap max-md:flex-wrap items-center justify-between gap-1.5 max-md:gap-2 w-full">
        {/* LEFT: Search & Filter */}
        <div className="flex flex-nowrap max-md:grid max-md:grid-cols-2 items-center gap-1.5 flex-1 min-w-0 max-md:w-full">
          {/* SEARCH BOX */}
          <div className="relative flex-1 min-w-[130px] max-w-[210px] max-md:max-w-none max-md:col-span-2 shrink">
           
            <input
              type="text"
              placeholder="Search company or industry..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-8 max-md:h-10 py-0! pl-8! pr-3! leading-none! rounded-lg sidebar-bg text-[11px]! text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>

          {/* CLIENT NAME FILTER */}
          <div className="relative w-28 sm:w-32 shrink-0 max-md:w-full">
            <select
              value={clientNameFilter}
              onChange={(e) => setClientNameFilter(e.target.value)}
              className="w-full h-8 max-md:h-10 py-0! pl-3! pr-6! leading-none! rounded-lg sidebar-bg text-[11px]! text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-semibold cursor-pointer appearance-none truncate"
            >
              <option value="All">All Clients</option>
              {uniqueClientNames.map((name, idx) => (
                <option key={idx} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>
          </div>

          {/* STATUS FILTER */}
          <div className="relative w-24 sm:w-28 shrink-0 max-md:w-full">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-8 max-md:h-10 py-0! pl-3! pr-6! leading-none! rounded-lg sidebar-bg text-[11px]! text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-semibold cursor-pointer appearance-none truncate"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>
          </div>

          {/* BRANCH FILTER (Admin & Operation Manager) */}
          {isAdminOrOperationManager && (
            <div className="relative w-28 sm:w-32 shrink-0 max-md:w-full">
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="w-full h-8 max-md:h-10 py-0! pl-3! pr-6! leading-none! rounded-lg sidebar-bg text-[11px]! text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-semibold cursor-pointer appearance-none truncate"
              >
                <option value="All">All Branches</option>
                {uniqueBranches.map((branch, idx) => (
                  <option key={idx} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </div>
            </div>
          )}

          {/* SERVICE FILTER */}
          <div className="relative w-28 sm:w-32 shrink-0 max-md:w-full">
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="w-full h-8 max-md:h-10 py-0! pl-3! pr-6! leading-none! rounded-lg sidebar-bg text-[11px]! text-slate-800 dark:text-white outline-none transition-all font-semibold cursor-pointer appearance-none truncate"
            >
              <option value="All">All Services</option>
              {SERVICE_CATALOG.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>
          </div>

          {/* MEMBERS FILTER */}
          <div className="relative w-28 sm:w-32 shrink-0 max-md:w-full">
            <div
              onClick={() => {
                setShowMemberFilterDropdown(!showMemberFilterDropdown);
                if (showMemberFilterDropdown) setMemberSearchQuery("");
              }}
              className="w-full h-8 max-md:h-10 py-0! pl-3! pr-6! leading-none! rounded-lg sidebar-bg text-[11px]! text-slate-800 dark:text-white outline-none flex items-center transition-all font-semibold cursor-pointer truncate"
            >
              {memberFilter === "All"
                ? "All Members"
                : (() => {
                    const selectedUser = allUsers.find(
                      (u) => u._id === memberFilter,
                    );
                    if (!selectedUser) return "All Members";
                    return (
                      <div className="flex items-center gap-1.5 truncate">
                        {renderUserAvatarSmall(
                          selectedUser,
                          "w-4 h-4 text-[8px] shrink-0",
                        )}
                        <span className="truncate">
                          {selectedUser.name || selectedUser.email}
                        </span>
                      </div>
                    );
                  })()}
            </div>

            {memberFilter !== "All" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMemberFilter("All");
                  setMemberSearchQuery("");
                }}
                className="absolute right-6 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                title="Reset to All Members"
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            )}

            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>

            {showMemberFilterDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => {
                    setShowMemberFilterDropdown(false);
                    setMemberSearchQuery("");
                  }}
                />
                <div className="absolute top-full left-0 mt-1 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 flex flex-col overflow-hidden">
                  {/* Search Bar with Search Button / Icon */}
                  <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        placeholder="Search member..."
                        value={memberSearchQuery}
                        onChange={(e) => setMemberSearchQuery(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full bg-slate-50 dark:bg-slate-800 text-xs pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 outline-none focus:border-blue-500 text-slate-800 dark:text-white transition-colors"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-2.5 text-slate-400 hover:text-blue-500 transition-colors"
                        title="Search"
                      >
                       
                      </button>
                      {memberSearchQuery && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMemberSearchQuery("");
                          }}
                          className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                          title="Clear"
                        >
                          <FiX size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto no-scrollbar">
                    <div
                      className={`px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${memberFilter === "All" ? "text-blue-600 bg-blue-50 dark:bg-blue-900/20" : "text-slate-700 dark:text-slate-300"}`}
                      onClick={() => {
                        setMemberFilter("All");
                        setShowMemberFilterDropdown(false);
                        setMemberSearchQuery("");
                      }}
                    >
                      All Members
                    </div>

                    {(() => {
                      const filtered = allUsers.filter((u) => {
                        if (!memberSearchQuery.trim()) return true;
                        const q = memberSearchQuery.toLowerCase().trim();
                        const name = (u.name || "").toLowerCase();
                        const email = (u.email || "").toLowerCase();
                        const dept = (u.department || "").toLowerCase();
                        return (
                          name.includes(q) ||
                          email.includes(q) ||
                          dept.includes(q)
                        );
                      });

                      const depts = {};
                      filtered.forEach((u) => {
                        const dept = u.department || "Other";
                        if (!depts[dept]) depts[dept] = [];
                        depts[dept].push(u);
                      });

                      const sortedDepts = Object.keys(depts).sort();

                      if (sortedDepts.length === 0) {
                        return (
                          <div className="px-3 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                            No members found
                          </div>
                        );
                      }

                      return sortedDepts.map((dept) => (
                        <div key={dept}>
                          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider sticky top-0 border-y border-slate-100 dark:border-slate-800/50 z-10 backdrop-blur-sm">
                            {dept}
                          </div>
                          {depts[dept]
                            .sort((a, b) =>
                              (a.name || a.email).localeCompare(
                                b.name || b.email,
                              ),
                            )
                            .map((u) => (
                              <div
                                key={u._id}
                                className={`flex items-center gap-2.5 px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${memberFilter === u._id ? "bg-blue-50 dark:bg-blue-900/10" : ""}`}
                                onClick={() => {
                                  setMemberFilter(u._id);
                                  setShowMemberFilterDropdown(false);
                                  setMemberSearchQuery("");
                                }}
                              >
                                {renderUserAvatarSmall(
                                  u,
                                  "w-6 h-6 text-[10px] shrink-0",
                                )}
                                <span
                                  className={`truncate ${memberFilter === u._id ? "text-blue-700 dark:text-blue-400 font-bold" : "text-slate-700 dark:text-slate-200"}`}
                                >
                                  {u.name || u.email}
                                </span>
                              </div>
                            ))}
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* RIGHT: View Client Split + Add Button */}
        <div className="shrink-0 flex items-center gap-2 max-md:w-full max-md:flex-wrap cl-actions">
          <button
            type="button"
            onClick={() => {
              setContactSearch("");
              setShowContactsOffcanvas(true);
            }}
            title="View client contact details"
            className="h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-100 hover:border-emerald-500 hover:text-emerald-600 shadow-2xs active:scale-[0.98] transition-all cursor-pointer"
          >
            <FiPhone size={13} className="shrink-0" />
            Client Contact Details
          </button>
          {(roleLower === "admin" || roleLower === "operationmanager") && (
            <Link
              to={`/${roleLower}/client-split`}
              title="Open Client Split — see which executive handles which client"
              className="group h-8 pl-2.5 pr-2 rounded-lg flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-100 hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)] shadow-2xs active:scale-[0.98] transition-all"
            >
              <LuSplit size={13} className="shrink-0" />
              View Client Split
              <LuArrowRight
                size={12}
                className="shrink-0 transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          )}
          {hasFullAccess && (
            <button
              onClick={() => {
                setFormData(initialForm);
                setEditId(null);
                setActiveTab("profile");
                setShowModal(true);
              }}
              className="dashboard-btn-primary h-8 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-md hover:shadow-lg text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <FiPlus size={14} className="stroke-[3]" />
              Add Client
            </button>
          )}
        </div>
      </div>

      {/* MAIN CONTENT TABLE (Skeleton only on initial empty load; no loader flash on cached refresh) */}
      <div className="overflow-hidden theme-bg-card rounded-2xl border border-slate-200/80 dark:border-white/[0.05] shadow-xs max-md:bg-transparent max-md:border-0 max-md:shadow-none max-md:rounded-none max-md:overflow-visible">
        {/* MOBILE: card list */}
        <div className="md:hidden space-y-3">
          {loading && (!clients || clients.length === 0) ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={`cc-skel-${i}`} className="skel h-52 rounded-2xl" />
            ))
          ) : filteredClients.length > 0 ? (
            paginatedClients.map((client, index) => (
              <ClientCard
                key={client._id || client.id || `client-card-${index}`}
                client={client}
                userMap={userMap}
                user={user}
                hasFullAccess={hasFullAccess}
                canViewBudget={canViewBudget}
                isFinance={isFinance}
                onView={handleViewClient}
                onEdit={handleEdit}
                onDelete={setClientToDelete}
                onStatusChange={handleStatusChange}
              />
            ))
          ) : (
            <div className="theme-bg-card rounded-2xl border border-slate-200/80 dark:border-white/[0.06] py-14 px-6 text-center">
              <div className="w-12 h-12 rounded-full theme-bg-main flex items-center justify-center mx-auto mb-3">
                <FiUsers className="text-blue-500" size={20} />
              </div>
              <h2 className="text-[14px] font-extrabold theme-text-primary">No Registered Clients Found</h2>
              <p className="text-[11px] theme-text-secondary mt-1 leading-relaxed">
                Try changing the filters or add a new client.
              </p>
            </div>
          )}
        </div>

        {/* DESKTOP: table */}
        <div className="hidden md:block overflow-x-auto w-full">
          <table className="client-page-table w-full text-left text-[10.5px]">
            <thead>
              <tr className="text-slate-400 dark:text-slate-500 font-extrabold uppercase tracking-wider text-[9.5px] whitespace-nowrap">
                <th className="px-3.5 py-2.5 font-extrabold bg-transparent text-left">
                  <div className="flex items-center justify-start gap-1.5">
                    <FaRegBuilding size={11} className="opacity-70" />
                    Client
                  </div>
                </th>
                <th className="px-2 py-2.5 font-extrabold bg-transparent text-center w-28">
                  <div className="flex items-center justify-center gap-1.5">
                    <FiMapPin size={11} className="opacity-70" />
                    Branch
                  </div>
                </th>
                <th className="px-2 py-2.5 font-extrabold bg-transparent text-center w-20">
                  Status
                </th>
                <th className="px-3.5 py-2.5 font-extrabold bg-transparent text-left">
                  Service & Members
                </th>
                <th className="px-3.5 py-2.5 font-extrabold bg-transparent text-left">
                  Deliverables
                </th>

                {canViewBudget && (
                  <th className="px-3.5 py-2.5 font-extrabold bg-transparent text-left w-32">
                    <div className="flex items-center gap-1.5">
                      <FiDollarSign size={11} className="opacity-70" />
                      Budget Details
                    </div>
                  </th>
                )}

                <th className="px-3.5 py-2.5 font-extrabold bg-transparent text-left w-36">
                  <div className="flex items-center gap-1.5">
                    <FiMapPin size={11} className="opacity-70" />
                    Location
                  </div>
                </th>

                {user?.role === "team" && !isFinance && (
                  <th className="px-3.5 py-2.5 font-extrabold bg-transparent text-center">
                    Assigned By
                  </th>
                )}
                <th className="px-3 py-2.5 font-extrabold bg-transparent text-center w-28">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
              {loading && (!clients || clients.length === 0) ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr
                    key={`client-skel-${idx}`}
                    className="border-b border-slate-100 dark:border-white/[0.04]"
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="skel w-7 h-7 rounded-lg shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <div
                            className="skel h-3 rounded"
                            style={{ width: `${95 + ((idx * 17) % 45)}px` }}
                          />
                          <div className="flex items-center gap-1.5">
                            <div className="skel h-3.5 w-14 rounded" />
                            <div className="skel h-3.5 w-16 rounded" />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center w-28">
                      <div className="skel h-5 w-20 rounded mx-auto" />
                    </td>
                    <td className="px-2 py-2.5 text-center w-20">
                      <div className="skel h-5 w-[72px] rounded-[25px] mx-auto" />
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <div className="skel h-4 w-16 rounded-md" />
                          <div className="skel h-4 w-24 rounded-full" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="skel h-5 w-28 rounded-full" />
                          <div className="skel h-5 w-24 rounded-full" />
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <div className="skel h-5 w-14 rounded-md" />
                        <div className="skel h-5 w-14 rounded-md" />
                      </div>
                    </td>
                    {canViewBudget && (
                      <td className="px-3.5 py-2.5 w-32">
                        <div className="space-y-1">
                          <div className="skel h-3.5 w-16 rounded" />
                          <div className="skel h-2.5 w-20 rounded" />
                        </div>
                      </td>
                    )}
                    <td className="px-3.5 py-2.5 w-36">
                      <div className="skel h-14 w-32 rounded-xl" />
                    </td>
                    {user?.role === "team" && !isFinance && (
                      <td className="px-3.5 py-2.5">
                        <div className="skel h-5 w-20 rounded-md mx-auto" />
                      </td>
                    )}
                    <td className="px-3 py-2.5 w-28">
                      <div className="flex items-center justify-center gap-1.5">
                        <div className="skel w-7 h-7 rounded-lg" />
                        {hasFullAccess && (
                          <>
                            <div className="skel w-7 h-7 rounded-lg" />
                            <div className="skel w-7 h-7 rounded-lg" />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <>
                  {filteredClients.length > 0 ? (
                    paginatedClients.map((client, index) => (
                      <ClientRow
                        key={client._id || client.id || `client-row-${index}`}
                        client={client}
                        userMap={userMap}
                        user={user}
                        hasFullAccess={hasFullAccess}
                        canViewBudget={canViewBudget}
                        isFinance={isFinance}
                        onView={handleViewClient}
                        onEdit={handleEdit}
                        onDelete={setClientToDelete}
                        onStatusChange={handleStatusChange}
                      />
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={
                          1 + // Client Name
                          1 + // Branch
                          1 + // Status
                          2 + // Services & Deliverables
                          (canViewBudget ? 1 : 0) +
                          1 + // Location
                          (user?.role === "team" && !isFinance && !isSocialMediaManager ? 1 : 0) +
                          1 // Actions
                        }
                        className="px-5 py-24 text-center"
                      >
                        <div className="flex flex-col items-center justify-center text-center">
                          <div className="w-14 h-14 rounded-full theme-bg-main flex items-center justify-center mb-3">
                            <FiUsers
                              className="text-blue-500 animate-pulse"
                              size={22}
                            />
                          </div>
                          <h2 className="text-[14px] font-extrabold theme-text-primary">
                            No Registered Clients Found
                          </h2>
                          <p className="text-[11px] theme-text-secondary mt-1 max-w-xs leading-relaxed">
                            Add a new client and configure budgets, services,
                            and commitment deliverables.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
          </div>

          {/* Premium Pagination Controls */}
          {totalItems > itemsPerPage && (
            <div className="px-5 py-4 border-t theme-border flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/20 dark:bg-[#111111]/10 max-md:mt-3 max-md:px-3 max-md:rounded-2xl max-md:border max-md:theme-bg-card">
              {/* Left Side: Info */}
              <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Showing{" "}
                <span className="font-extrabold text-slate-700 dark:text-slate-350">
                  {Math.min((currentPage - 1) * itemsPerPage + 1, totalItems)}
                </span>{" "}
                to{" "}
                <span className="font-extrabold text-slate-700 dark:text-slate-350">
                  {Math.min(currentPage * itemsPerPage, totalItems)}
                </span>{" "}
                of{" "}
                <span className="font-extrabold text-slate-700 dark:text-slate-350">
                  {totalItems}
                </span>{" "}
                clients
              </div>

              {/* Right Side: Page buttons */}
              <div className="flex items-center gap-1 max-md:flex-wrap max-md:justify-center">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="px-2.5 py-1 rounded-lg border border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-bold theme-text-primary disabled:opacity-40 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
                >
                  Previous
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (page) => {
                    const isSelected = page === currentPage;
                    return (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`h-6 w-6 rounded-md text-[10px] font-extrabold flex items-center justify-center transition-all ${
                          isSelected
                            ? "theme-bg-accent text-white dark:text-black font-black"
                            : "bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {page}
                      </button>
                    );
                  },
                )}

                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(p + 1, totalPages))
                  }
                  disabled={currentPage === totalPages}
                  className="px-2.5 py-1 rounded-lg border border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-bold theme-text-primary disabled:opacity-40 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

      {/* CREATE & EDIT CLIENT MODAL */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowModal(false);
            }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 12 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className={`client-modal bg-white dark:bg-[#0f172a] w-full ${activeTab === "service" ? "max-w-4xl" : "max-w-2xl"} rounded-2xl overflow-hidden shadow-2xl border border-slate-200 dark:border-[#1e293b] flex flex-col transition-[max-width] duration-200`}
            >
              {/* MODAL HEADER */}
              <div className="client-modal-header px-6 py-3.5 border-b border-slate-100 dark:border-[#1e293b] flex items-center justify-between bg-slate-50/80 dark:bg-[#0b1120] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shadow-xs">
                    <FiUsers size={17} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-800 dark:text-white leading-tight">
                      {editId ? "Update Client Details" : "Register New Client"}
                    </h2>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {editId
                        ? "Modify client profile, deliverables & commercial agreement"
                        : "Complete client onboarding details and contract scope"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="client-modal-btn-secondary w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 dark:bg-[#1e293b] dark:border-[#334155] flex items-center justify-center text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition-all cursor-pointer shadow-xs active:scale-95"
                  title="Close (Esc)"
                >
                  <FiX size={15} />
                </button>
              </div>

              {/* COMPACT ELEGANT STEPPER TABS (NO HORIZONTAL OVERFLOW) */}
              <div className="client-modal-stepper-wrap px-6 py-2.5 border-b border-slate-100 dark:border-[#1e293b] bg-slate-50/50 dark:bg-[#0b1120] shrink-0">
                <div className={`client-modal-stepper-inner grid ${canViewBudget ? "grid-cols-4" : "grid-cols-3"} gap-1.5 p-1 bg-slate-100/80 dark:bg-[#131c31] rounded-xl border border-slate-200/50 dark:border-[#1e293b]`}>
                  {[
                    { id: "profile", label: "Company", step: 1, icon: FaRegBuilding },
                    { id: "branding", label: "Identity", step: 2, icon: FiTool },
                    { id: "service", label: "Services", step: 3, icon: FiLayers },
                    canViewBudget && { id: "finance", label: "Budget", step: 4, icon: FiDollarSign },
                  ].filter(Boolean).map((tab, idx) => {
                    const isActive = activeTab === tab.id;
                    const TabIcon = tab.icon;
                    const isCompleted =
                      (tab.id === "profile" && formData.companyName && formData.industry) ||
                      (tab.id === "branding" && formData.icon && formData.color) ||
                      (tab.id === "service" && Array.isArray(formData.service) && formData.service.length > 0) ||
                      (tab.id === "finance" && formData.budget);

                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer relative ${
                          isActive
                            ? "client-modal-tab-active bg-white dark:bg-[#1e293b] text-emerald-600 dark:text-emerald-400 shadow-xs font-bold border border-slate-200/70 dark:border-[#334155]"
                            : "client-modal-tab-inactive text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-[#1e293b]/50"
                        }`}
                      >
                        <span
                          className={`w-4.5 h-4.5 rounded-full text-[10px] flex items-center justify-center font-bold shrink-0 ${
                            isActive
                              ? "bg-emerald-500 text-white shadow-2xs"
                              : isCompleted
                                ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                                : "bg-slate-200/80 dark:bg-[#334155] text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {isCompleted && !isActive ? (
                            <FiCheck size={10} className="stroke-[3]" />
                          ) : (
                            idx + 1
                          )}
                        </span>
                        <TabIcon
                          size={12}
                          className={isActive ? "text-emerald-500 dark:text-emerald-400" : "opacity-60"}
                        />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* MODAL FORM CONTAINER - FIXED UNIFORM HEIGHT ACROSS ALL TABS */}
              <form
                onSubmit={handleSubmit}
                className="flex-1 flex flex-col min-h-0 overflow-hidden"
              >
                <div className="client-modal-body h-[430px] max-h-[60vh] overflow-y-auto p-5 md:p-6 custom-scrollbar space-y-4 bg-white dark:bg-[#0f172a]">
                  <AnimatePresence mode="wait">
                    {/* TAB 1: COMPANY DETAILS */}
                    {activeTab === "profile" && (
                      <motion.div
                        key="profile"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="space-y-3.5"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {/* Company Name */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Company Name <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] font-semibold text-rose-500">
                                Required
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group">
                              <FaRegBuilding
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <input
                                type="text"
                                name="companyName"
                                value={formData.companyName}
                                onChange={handleChange}
                                placeholder="Enter Client or Company Name"
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                required
                              />
                            </div>
                          </div>

                          {/* Branch Location */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Branch Location <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] font-semibold text-rose-500">
                                Required
                              </span>
                            </div>
                            <BranchDropdown
                              value={formData.branch}
                              onChange={(val) =>
                                setFormData((prev) => ({ ...prev, branch: val }))
                              }
                            />
                          </div>

                          {/* Industry Sector (Combobox) */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Industry Sector <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] font-semibold text-rose-500">
                                Required
                              </span>
                            </div>
                            <IndustryCombobox
                              value={formData.industry}
                              onChange={(val) =>
                                setFormData((prev) => ({ ...prev, industry: val }))
                              }
                              existingIndustries={uniqueIndustries}
                            />
                          </div>

                          {/* Onboarding Date */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Onboarding Date <span className="text-rose-500">*</span>
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                Start Date
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group">
                              <FiCalendar
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <input
                                type="date"
                                name="onboardingDate"
                                value={formData.onboardingDate}
                                onChange={handleChange}
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer [color-scheme:dark]"
                                required
                              />
                            </div>
                          </div>

                          {/* Status */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Status
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                Account State
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group relative">
                              <FiCheckCircle
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <select
                                name="status"
                                value={formData.status}
                                onChange={handleChange}
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer appearance-none [color-scheme:dark]"
                              >
                                <option value="Active" className="bg-[#1e293b] text-emerald-400 font-bold py-1">Active</option>
                                <option value="Inactive" className="bg-[#1e293b] text-rose-400 font-bold py-1">Inactive</option>
                              </select>
                              <div className="pointer-events-none text-slate-400 dark:text-slate-400 absolute right-3">
                                <FiChevronDown size={14} />
                              </div>
                            </div>
                          </div>

                          {/* Account Manager / SPOC */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Account Manager / SPOC
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                Optional
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group">
                              <FiUser
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <input
                                type="text"
                                name="spoc"
                                value={formData.spoc}
                                onChange={handleChange}
                                placeholder="Representative Name (optional)"
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                              />
                            </div>
                          </div>

                          {/* Designation */}
                          <div>
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Designation
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                Optional
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group">
                              <FiBriefcase
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <input
                                type="text"
                                name="designation"
                                value={formData.designation}
                                onChange={handleChange}
                                placeholder="e.g. Marketing Manager (optional)"
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                              />
                            </div>
                          </div>

                          {/* Phone Number */}
                          <div className="md:col-span-2">
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Phone Number
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                Optional
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group">
                              <FiPhone
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <input
                                type="tel"
                                maxLength={15}
                                name="phoneNumber"
                                value={formData.phoneNumber}
                                onChange={handleChange}
                                placeholder="Enter Phone Number (optional)"
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                              />
                            </div>
                          </div>

                          {/* Location Link */}
                          <div className="md:col-span-2">
                            <div className="flex items-center justify-between mb-1 ml-1">
                              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Location Link
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                Optional
                              </span>
                            </div>
                            <div className="client-modal-input-wrap flex items-center w-full h-10 px-3.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl focus-within:bg-white dark:focus-within:bg-[#1e293b] focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 hover:border-slate-300 dark:hover:border-[#475569] transition-all duration-200 shadow-2xs group">
                              <FiMapPin
                                size={13}
                                className="text-slate-400 dark:text-slate-400 mr-2.5 shrink-0 group-focus-within:text-emerald-500 dark:group-focus-within:text-emerald-400 transition-colors"
                              />
                              <input
                                type="url"
                                name="locationLink"
                                value={formData.locationLink || ""}
                                onChange={handleChange}
                                placeholder="Paste Google Maps / Location link (optional)"
                                className="w-full bg-transparent border-0 outline-none p-0 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                              />
                            </div>
                          </div>

                          {/* Temporary Client toggle (default OFF) */}
                          <div className="md:col-span-2">
                            <div className="flex items-center justify-between w-full px-3.5 py-2.5 border border-slate-200 dark:border-[#334155] bg-slate-50/80 dark:bg-[#1e293b]/70 rounded-xl">
                              <div>
                                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                  Temporary Client
                                </div>
                                <div className="text-[10px] font-semibold text-slate-400">
                                  Temporary clients are not shown in Client Split
                                </div>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={!!formData.isTemporary}
                                onClick={() =>
                                  setFormData((prev) => ({ ...prev, isTemporary: !prev.isTemporary }))
                                }
                                className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                                  formData.isTemporary ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                                    formData.isTemporary ? "translate-x-5" : ""
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {/* TAB 2: BRAND IDENTITY */}
                    {activeTab === "branding" && (
                      <motion.div
                        key="branding"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="space-y-4"
                      >
                        {/* Live Brand Preview Card */}
                        <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] p-3.5 rounded-xl border border-slate-200/80 dark:border-[#1e293b] flex items-center justify-between shadow-2xs">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm transition-all duration-300 shrink-0"
                              style={{ backgroundColor: formData.color }}
                            >
                              {React.createElement(
                                CLIENT_ICONS[formData.icon] || FaRegBuilding,
                                { size: 18, className: "drop-shadow-sm" }
                              )}
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-800 dark:text-white leading-tight">
                                {formData.companyName || "Client Brand Name"}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                                {formData.industry || "Industry Sector"}
                              </div>
                            </div>
                          </div>

                          <div
                            className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full border shadow-2xs tracking-wider"
                            style={{
                              backgroundColor: `${formData.color}15`,
                              borderColor: `${formData.color}40`,
                              color: formData.color,
                            }}
                          >
                            Live Preview
                          </div>
                        </div>

                        {/* Icon Selection */}
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <FiBriefcase size={11} className="text-slate-400" />
                            Brand Identity Icon
                          </label>
                          <div className="client-modal-card grid grid-cols-5 sm:grid-cols-10 gap-2 bg-slate-50/80 dark:bg-[#131c31] p-3 rounded-xl border border-slate-200/60 dark:border-[#1e293b] shadow-2xs">
                            {Object.entries(CLIENT_ICONS).map(
                              ([key, IconComponent]) => {
                                const isSelected = formData.icon === key;
                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    onClick={() =>
                                      setFormData((prev) => ({
                                        ...prev,
                                        icon: key,
                                      }))
                                    }
                                    className={`w-9 h-9 rounded-lg flex flex-col items-center justify-center transition-all duration-150 cursor-pointer ${
                                      isSelected
                                        ? "shadow-sm scale-105 ring-2 ring-offset-2 dark:ring-offset-[#0f172a] bg-white dark:bg-[#1e293b]"
                                        : "hover:scale-105 hover:bg-white dark:hover:bg-[#1e293b]/70"
                                    }`}
                                    style={{
                                      color: isSelected
                                        ? formData.color
                                        : "rgb(148, 163, 184)",
                                      ringColor: isSelected
                                        ? formData.color
                                        : "transparent",
                                    }}
                                    title={key
                                      .replace("Fa", "")
                                      .replace("Fi", "")}
                                  >
                                    <IconComponent size={16} />
                                  </button>
                                );
                              }
                            )}
                          </div>
                        </div>

                        {/* Color Selection */}
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                            Brand Theme Color
                          </label>
                          <div className="client-modal-card flex flex-wrap items-center gap-2 bg-slate-50/80 dark:bg-[#131c31] p-3 rounded-xl border border-slate-200/60 dark:border-[#1e293b] shadow-2xs">
                            {CLIENT_COLORS.map((colorItem) => {
                              const c = colorItem.value || colorItem;
                              const isSelected = formData.color === c;
                              return (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() =>
                                    setFormData((prev) => ({
                                      ...prev,
                                      color: c,
                                    }))
                                  }
                                  className={`w-7 h-7 rounded-full transition-all duration-150 cursor-pointer flex items-center justify-center ${
                                    isSelected
                                      ? "scale-110 shadow-sm ring-2 ring-offset-2 dark:ring-offset-[#0f172a]"
                                      : "hover:scale-110"
                                  }`}
                                  style={{
                                    backgroundColor: c,
                                    ringColor: isSelected ? c : "transparent",
                                  }}
                                >
                                  {isSelected && (
                                    <FiCheck
                                      size={12}
                                      className="text-white drop-shadow-sm stroke-[3]"
                                    />
                                  )}
                                </button>
                              );
                            })}

                            <div className="w-px h-6 bg-slate-200 dark:bg-[#334155] mx-1" />

                            <label
                              className={`relative h-7 px-2.5 rounded-lg border bg-white dark:bg-[#1e293b] cursor-pointer flex items-center justify-center shadow-2xs transition-all ${
                                !CLIENT_COLORS.some(
                                  (colorItem) =>
                                    (colorItem.value || colorItem) ===
                                    formData.color
                                )
                                  ? "border-solid shadow-sm ring-2 ring-offset-2 dark:ring-offset-[#0f172a] scale-105 border-emerald-500"
                                  : "border-slate-300 dark:border-[#334155] hover:scale-105"
                              }`}
                              style={{
                                borderColor: !CLIENT_COLORS.some(
                                  (colorItem) =>
                                    (colorItem.value || colorItem) ===
                                    formData.color
                                )
                                  ? formData.color
                                  : undefined,
                              }}
                            >
                              <div className="flex items-center gap-1.5">
                                <div
                                  className="w-3 h-3 rounded-full border border-black/10 dark:border-white/10"
                                  style={{ backgroundColor: formData.color }}
                                />
                                <span className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                                  Custom
                                </span>
                              </div>
                              <input
                                type="color"
                                name="color"
                                value={formData.color}
                                onChange={handleChange}
                                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                              />
                            </label>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {/* TAB 3: SERVICE CATEGORIES & COMMITMENTS */}
                    {activeTab === "service" && (
                      <motion.div
                        key="service"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="space-y-3.5"
                      >
                        <ServicePlanStep
                          formData={formData}
                          setFormData={setFormData}
                          membersSlot={
                          <MultiSelect
                            label=""
                            placeholder="Select members"
                            options={allUsers.map((u) => ({
                              value: u._id,
                              label: u.name,
                              subLabel: u.email,
                              avatarUrl:
                                u.profile?.profileImage?.url ||
                                u.profileImage?.url ||
                                u.profile?.avatar ||
                                u.avatar ||
                                "",
                              group: u.department
                                ? u.department.toUpperCase()
                                : "UNASSIGNED",
                            }))}
                            selectedValues={formData.assignedTo || []}
                            onChange={handleAssignedChange}
                            icon={FiUsers}
                          />
                          }
                        />

                        {/* Commitments Dynamic Blocks */}
                        {formData.service &&
                          (Array.isArray(formData.service)
                            ? formData.service.length > 0
                            : formData.service) && (
                            <div className="pt-1 space-y-3">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                <FiBookOpen size={11} />
                                Deliverables Setup
                              </label>

                              {/* Digital Marketing commitments */}
                              {((Array.isArray(formData.service) &&
                                formData.service.includes("Digital Marketing")) ||
                                formData.service === "Digital Marketing") && (
                                <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] border border-slate-200/80 dark:border-[#1e293b] rounded-xl p-3.5 space-y-3 shadow-2xs">
                                  <h4 className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                                    <FiLayers size={13} /> Digital Marketing Deliverables
                                  </h4>
                                  <div className="grid grid-cols-3 gap-2.5">
                                    <div>
                                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                        Reels
                                      </label>
                                      <input
                                        type="number"
                                        name="reels"
                                        value={formData.reels}
                                        onChange={handleChange}
                                        placeholder="Count"
                                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                        Posts
                                      </label>
                                      <input
                                        type="number"
                                        name="posts"
                                        value={formData.posts}
                                        onChange={handleChange}
                                        placeholder="Count"
                                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                        Story
                                      </label>
                                      <input
                                        type="number"
                                        name="story"
                                        value={formData.story}
                                        onChange={handleChange}
                                        placeholder="Count"
                                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                                      />
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                      DSLR requirement
                                    </label>
                                    <select
                                      name="needDslr"
                                      value={formData.needDslr}
                                      onChange={handleChange}
                                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 font-semibold cursor-pointer w-full md:w-52 appearance-none [color-scheme:dark]"
                                    >
                                      <option value="" className="bg-[#1e293b] text-slate-200">Select Option</option>
                                      <option value="Need DSLR" className="bg-[#1e293b] text-slate-200">Need DSLR</option>
                                      <option value="No DSLR" className="bg-[#1e293b] text-slate-200">No DSLR</option>
                                    </select>
                                  </div>
                                </div>
                              )}

                              {/* Website commitments */}
                              {((Array.isArray(formData.service) &&
                                formData.service.includes("Website")) ||
                                formData.service === "Website") && (
                                <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] border border-slate-200/80 dark:border-[#1e293b] rounded-xl p-3.5 shadow-2xs">
                                  <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 mb-2">
                                    <FiGlobe size={13} /> Website Deliverables
                                  </h4>
                                  <div className="w-full md:w-1/2">
                                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                      Estimated Web Pages
                                    </label>
                                    <input
                                      type="number"
                                      name="pages"
                                      value={formData.pages}
                                      onChange={handleChange}
                                      placeholder="e.g. 5 Pages"
                                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/20 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                                    />
                                  </div>
                                </div>
                              )}

                              {/* SEO commitments */}
                              {((Array.isArray(formData.service) &&
                                formData.service.includes("SEO")) ||
                                formData.service === "SEO") && (
                                <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] border border-slate-200/80 dark:border-[#1e293b] rounded-xl p-3.5 shadow-2xs">
                                  <h4 className="text-xs font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1.5 mb-2">
                                    <FiSearch size={13} /> SEO Deliverables
                                  </h4>
                                  <div className="flex flex-wrap gap-2.5">
                                    <label className="flex items-center gap-2 bg-white dark:bg-[#1e293b] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#334155] text-xs text-slate-700 dark:text-slate-200 cursor-pointer font-semibold">
                                      <input
                                        type="checkbox"
                                        name="onpage"
                                        checked={formData.onpage}
                                        onChange={handleChange}
                                        className="rounded text-purple-600 focus:ring-purple-500"
                                      />
                                      On-Page SEO
                                    </label>

                                    <label className="flex items-center gap-2 bg-white dark:bg-[#1e293b] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#334155] text-xs text-slate-700 dark:text-slate-200 cursor-pointer font-semibold">
                                      <input
                                        type="checkbox"
                                        name="offpage"
                                        checked={formData.offpage}
                                        onChange={handleChange}
                                        className="rounded text-purple-600 focus:ring-purple-500"
                                      />
                                      Off-Page Link Building
                                    </label>
                                  </div>
                                </div>
                              )}

                              {/* Video Production commitments */}
                              {((Array.isArray(formData.service) &&
                                formData.service.includes("Video Production")) ||
                                formData.service === "Video Production") && (
                                <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] border border-slate-200/80 dark:border-[#1e293b] rounded-xl p-3.5 space-y-3 shadow-2xs">
                                  <h4 className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                    <FiVideo size={13} /> Video Production Deliverables
                                  </h4>
                                  <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                        Story Count
                                      </label>
                                      <input
                                        type="number"
                                        name="story"
                                        value={formData.story}
                                        onChange={handleChange}
                                        placeholder="Count"
                                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-rose-500/20 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                        Reels Count
                                      </label>
                                      <input
                                        type="number"
                                        name="reels"
                                        value={formData.reels}
                                        onChange={handleChange}
                                        placeholder="Count"
                                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-rose-500/20 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                                      />
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                                      DSLR requirement
                                    </label>
                                    <select
                                      name="needDslr"
                                      value={formData.needDslr}
                                      onChange={handleChange}
                                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-rose-500/20 font-semibold cursor-pointer w-full md:w-52 appearance-none [color-scheme:dark]"
                                    >
                                      <option value="" className="bg-[#1e293b] text-slate-200">Select Option</option>
                                      <option value="Need DSLR" className="bg-[#1e293b] text-slate-200">Need DSLR</option>
                                      <option value="No DSLR" className="bg-[#1e293b] text-slate-200">No DSLR</option>
                                    </select>
                                  </div>
                                </div>
                              )}

                              {/* Additional work commitments */}
                              {((Array.isArray(formData.service) &&
                                formData.service.includes("Additional work")) ||
                                formData.service === "Additional work") && (
                                <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] border border-slate-200/80 dark:border-[#1e293b] rounded-xl p-3 shadow-2xs">
                                  <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mb-1">
                                    <FiPlusCircle size={13} /> Additional Work Details
                                  </h4>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
                                    Additional deliverables and project-specific tasks can be
                                    added directly via project boards or milestone notes.
                                  </p>
                                </div>
                              )}

                              {/* Others commitments */}
                              {((Array.isArray(formData.service) &&
                                formData.service.includes("Others")) ||
                                formData.service === "Others") && (
                                <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] border border-slate-200/80 dark:border-[#1e293b] rounded-xl p-3 shadow-2xs">
                                  <h4 className="text-xs font-bold text-teal-600 dark:text-teal-400 flex items-center gap-1.5 mb-1">
                                    <FiHelpCircle size={13} /> Custom Service Deliverables
                                  </h4>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
                                    Configure specific milestones and guidelines directly with
                                    the assigned team members.
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                      </motion.div>
                    )}

                    {/* TAB 4: FINANCIALS & GST SETUP */}
                    {canViewBudget && activeTab === "finance" && (
                      <motion.div
                        key="finance"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="space-y-3.5"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <FiDollarSign size={11} className="text-slate-400" />
                              Base Budget (INR)
                            </label>
                            <input
                              type="number"
                              name="budget"
                              value={formData.budget}
                              onChange={handleChange}
                              placeholder="e.g. 50000"
                              className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 dark:focus:border-emerald-400 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                              required
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <FiPercent size={11} className="text-slate-400" />
                              GST Slab (%)
                            </label>
                            <input
                              type="number"
                              name="gst"
                              value={formData.gst}
                              onChange={handleChange}
                              placeholder="e.g. 18"
                              className="w-full h-10 rounded-xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] px-3 text-xs text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 dark:focus:border-emerald-400 font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500 [color-scheme:dark]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                              Grand Total (Inc. GST)
                            </label>
                            <div className="w-full h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 px-3 flex items-center text-emerald-600 dark:text-emerald-400 font-extrabold text-xs">
                              ₹{Number(calculateTotal()).toLocaleString("en-IN")}
                            </div>
                          </div>
                        </div>

                        {/* Summary Card Before Submission */}
                        <div className="client-modal-card bg-slate-50/80 dark:bg-[#131c31] rounded-xl p-3.5 border border-slate-200/80 dark:border-[#1e293b] mt-2 space-y-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                            Summary Confirmation
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">Client</div>
                              <div className="font-bold text-slate-800 dark:text-white truncate">
                                {formData.companyName || "—"}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">Industry</div>
                              <div className="font-bold text-slate-800 dark:text-white truncate">
                                {formData.industry || "—"}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">Services</div>
                              <div className="font-bold text-slate-800 dark:text-white truncate">
                                {Array.isArray(formData.service) && formData.service.length > 0
                                  ? formData.service.map(getServiceLabel).join(", ")
                                  : "None"}
                              </div>
                              <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                {deriveProjectType(formData.serviceDetails) || "—"} Project
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">Status</div>
                              <div className="font-bold text-slate-800 dark:text-white">
                                {formData.status || "Active"}
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* STICKY ACTION FOOTER */}
                <div className="client-modal-footer px-6 py-3.5 border-t border-slate-100 dark:border-[#1e293b] bg-slate-50/80 dark:bg-[#0b1120] backdrop-blur-sm flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    {activeTab !== "profile" ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (activeTab === "finance") setActiveTab("service");
                          else if (activeTab === "service") setActiveTab("branding");
                          else if (activeTab === "branding") setActiveTab("profile");
                        }}
                        className="client-modal-btn-secondary flex items-center gap-1 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#334155] font-semibold transition-all text-xs cursor-pointer shadow-2xs active:scale-95"
                      >
                        <FiChevronLeft size={13} />
                        Back
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-400 px-1">
                        {`Step 1 of ${canViewBudget ? "4" : "3"}: Company Profile`}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="client-modal-btn-secondary px-4 py-2 rounded-xl border border-slate-200 dark:border-[#334155] bg-white dark:bg-[#1e293b] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#334155] font-semibold transition-all text-xs cursor-pointer shadow-2xs active:scale-95"
                    >
                      Cancel
                    </button>

                    {activeTab !== (canViewBudget ? "finance" : "service") ? (
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-xs cursor-pointer shadow-md hover:shadow-lg transition-all active:scale-95 text-white bg-emerald-600 hover:bg-emerald-500"
                      >
                        <span>
                          {activeTab === "profile"
                            ? "Next: Brand Identity"
                            : activeTab === "branding"
                              ? "Next: Service Plan"
                              : "Next: Budget"}
                        </span>
                        <FiChevronRight size={13} />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-xs cursor-pointer shadow-md hover:shadow-xl transition-all hover:scale-[1.02] active:scale-95 text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:scale-100"
                      >
                        {isSubmitting ? (
                          <FiRefreshCw size={14} className="animate-spin" />
                        ) : (
                          <FiCheck size={14} />
                        )}
                        <span>
                          {isSubmitting
                            ? editId
                              ? "Updating..."
                              : "Registering..."
                            : editId
                              ? "Update Client"
                              : "Register Client"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CONFIRM DELETE WARNING POPUP */}
      <AnimatePresence>
        {clientToDelete && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-800 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl p-5 border border-rose-100/50 dark:border-rose-950/20 text-slate-850 dark:text-slate-200"
            >
              <h2 className="text-[15px] font-black text-rose-600 dark:text-rose-405 flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <FiAlertTriangle size={15} />
                </span>
                Confirm Client Deletion
              </h2>

              <p className="text-xs text-slate-600 dark:text-slate-350 mt-3 leading-relaxed font-semibold">
                Are you sure you want to permanently delete the client record
                for{" "}
                <span className="text-rose-600 dark:text-rose-400 font-extrabold inline-flex items-center gap-1 mx-1 translate-y-0.5">
                  <FaRegBuilding size={11} />"{clientToDelete.companyName}"
                </span>
                ?
              </p>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 leading-relaxed font-medium">
                This will purge all commitment details, taxation configurations,
                and related project assignments from the system. This operation
                is irreversible.
              </p>

              {/* POPUP BUTTON ACTIONS */}
              <div className="flex justify-end gap-2 mt-5">
                <button
                  type="button"
                  onClick={() => setClientToDelete(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950 text-slate-500 dark:text-slate-400 font-bold transition-all text-xs cursor-pointer"
                >
                  No, Keep Record
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await dispatch(deleteClient(clientToDelete._id));
                    setClientToDelete(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 text-white font-bold shadow-md hover:scale-[1.01] transition-all text-xs cursor-pointer"
                >
                  Yes, Purge Client
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CLIENT CONTACT DETAILS OFFCANVAS */}
      <AnimatePresence>
        {showContactsOffcanvas && (
          <React.Fragment>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowContactsOffcanvas(false)}
              className="fixed inset-0 z-40 bg-black/40"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 right-0 z-50 w-full md:w-[520px] bg-slate-50 dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
            >
              <div className="px-4.5 py-3 flex items-center justify-between bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center">
                    <FiPhone size={14} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">
                      Client Contact Details
                    </h2>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      {(scopedClients || []).length} clients
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContactsOffcanvas(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-rose-500 transition-colors"
                >
                  <FiX size={14} />
                </button>
              </div>

              <div className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div className="relative">
                  <input
                    type="text"
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    placeholder="Search client, account manager or phone..."
                    className="w-full h-8 !pl-3 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-medium text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {(() => {
                  const q = contactSearch.trim().toLowerCase();
                  const list = [...(scopedClients || [])]
                    .filter(
                      (c) =>
                        !q ||
                        (c.companyName || "").toLowerCase().includes(q) ||
                        (c.spoc || "").toLowerCase().includes(q) ||
                        (c.phoneNumber || "").toLowerCase().includes(q),
                    )
                    .sort((a, b) =>
                      (a.companyName || "").localeCompare(
                        b.companyName || "",
                        undefined,
                        { sensitivity: "base" },
                      ),
                    );

                  if (list.length === 0) {
                    return (
                      <div className="py-10 text-center text-xs italic text-slate-400">
                        No clients found
                      </div>
                    );
                  }

                  return list.map((c) => {
                    const ClientIcon = getClientIconComponent(c.icon);
                    const col = c.color || "#3b82f6";
                    return (
                      <div
                        key={c._id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs"
                      >
                        <div className="flex items-center gap-2.5 pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                          <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: `${col}15`,
                              borderColor: `${col}30`,
                              color: col,
                            }}
                          >
                            <ClientIcon size={13} />
                          </div>
                          <span
                            className="text-[12.5px] font-extrabold text-slate-800 dark:text-slate-100 truncate"
                            title={c.companyName}
                          >
                            {c.companyName}
                          </span>
                          {c.status === "Inactive" && (
                            <span className="ml-auto px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-400 font-bold text-[9px] border border-rose-200 dark:border-rose-800/60">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 min-w-0">
                            <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                              <FiUser size={10} /> Account Manager
                            </span>
                            <span
                              className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs"
                              title={c.spoc || "-"}
                            >
                              {c.spoc || "-"}
                            </span>
                          </div>
                          <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 min-w-0">
                            <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                              <FiPhone size={10} /> Phone Number
                            </span>
                            {c.phoneNumber ? (
                              <a
                                href={`tel:${c.phoneNumber}`}
                                className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline truncate block text-xs"
                              >
                                {c.phoneNumber}
                              </a>
                            ) : (
                              <span className="font-bold text-slate-800 dark:text-slate-100 block text-xs">
                                -
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </motion.div>
          </React.Fragment>
        )}
      </AnimatePresence>

      {/* VIEW CLIENT OFFCANVAS */}
      <AnimatePresence>
        {showViewOffcanvas && viewClient && (
          <React.Fragment>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowViewOffcanvas(false)}
              className="fixed inset-0 z-40 bg-black/40"
            />
            {/* Offcanvas Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 right-0 z-50 w-full max-md:h-[100dvh] md:w-[800px] lg:w-[1000px] bg-slate-50 dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
            >
              {/* Header Top */}
              <div className="px-4.5 max-md:px-3 py-3 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => setShowViewOffcanvas(false)}
                    className="w-7 h-7 max-md:w-9 max-md:h-9 shrink-0 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                  >
                    <FiArrowLeft size={14} />
                  </button>
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-base max-md:text-[15px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {viewClient.companyName}
                    </h2>
                    {viewClient.status === "Inactive" ? (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-400 font-bold text-[9px] border border-rose-200 dark:border-rose-800/60">
                        Inactive
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 font-bold text-[9px] border border-emerald-200 dark:border-emerald-800/60">
                        Active
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setShowViewOffcanvas(false)}
                  className="w-7 h-7 max-md:w-9 max-md:h-9 shrink-0 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 hover:border-rose-200 dark:hover:border-rose-800 transition-colors"
                >
                  <FiX size={14} />
                </button>
              </div>

              {/* Tabs */}
              <div className="px-4.5 max-md:px-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-6 max-md:gap-5 overflow-x-auto no-scrollbar">
                  {["Overview", "Authentication & Verification"].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setViewOffcanvasTab(tab)}
                      className={`py-2 max-md:py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                        viewOffcanvasTab === tab
                          ? "border-emerald-500 text-slate-800 dark:text-slate-100"
                          : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sidebar-bg overscroll-contain">
                {viewOffcanvasTab === "Overview" &&
                  (() => {
                    // Calculate Stats
                    const clientProjects = projects.filter((p) => {
                      const cId = p.client?._id || p.client;
                      return cId === viewClient._id;
                    });

                    const clientTasks = tasks.filter((t) => {
                      const cId =
                        t.client?._id ||
                        t.client ||
                        t.project?.client?._id ||
                        t.project?.client;
                      return cId === viewClient._id;
                    });

                    const totalTasks = clientTasks.length;
                    const inProgressTasks = clientTasks.filter(
                      (t) =>
                        t.status === "In Progress" ||
                        t.status === "Not Started",
                    ).length;
                    const completedTasks = clientTasks.filter(
                      (t) => t.status === "Completed",
                    ).length;
                    const overdueTasks = clientTasks.filter((t) => {
                      if (t.status === "Completed") return false;
                      return (
                        t.status === "Overdue" ||
                        (t.dueDate && new Date(t.dueDate) < new Date())
                      );
                    }).length;



                    return (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full">
                        {/* Left Column */}
                        <div className="lg:col-span-7 xl:col-span-7 space-y-4">
                          {/* Section 1: Client Profile (Compact & Clean Grid UX) */}
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-md:p-3.5 shadow-sm">
                            {/* Header */}
                            <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-2.5">
                                {(() => {
                                  const ClientIcon = getClientIconComponent(
                                    viewClient.icon,
                                  );
                                  return (
                                    <div
                                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border shadow-2xs"
                                      style={{
                                        backgroundColor: `${viewClient.color || "#3b82f6"}15`,
                                        borderColor: `${viewClient.color || "#3b82f6"}30`,
                                        color: viewClient.color || "#3b82f6",
                                      }}
                                    >
                                      <ClientIcon size={13} />
                                    </div>
                                  );
                                })()}
                                <h3 className="text-[12px] font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                                  Client Profile
                                </h3>
                              </div>

                              {/* Status Badge */}
                              {viewClient.status === "Inactive" ? (
                                <span className="px-2.5 py-0.5 rounded-full text-rose-700 dark:text-rose-400 font-extrabold text-[10.5px] bg-rose-100/80 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50">
                                  Inactive
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full text-emerald-700 dark:text-emerald-400 font-extrabold text-[10.5px] bg-emerald-100/80 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/50">
                                  Active
                                </span>
                              )}
                            </div>

                            {/* Profile Fields Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                              {/* Company Name */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Company Name
                                </span>
                                <span
                                  className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs"
                                  title={viewClient.companyName}
                                >
                                  {viewClient.companyName}
                                </span>
                              </div>

                              {/* Industry */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Industry
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs">
                                  {viewClient.industry || "-"}
                                </span>
                              </div>

                              {/* Branch */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Branch
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs flex items-center gap-1">
                                  <FiMapPin size={11} className="text-emerald-500 shrink-0" />
                                  <span>{viewClient.branch || "Pondicherry"}</span>
                                </span>
                              </div>

                              {/* Account Manager */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Account Manager
                                </span>
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <div className="w-4.5 h-4.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold text-[8.5px] shrink-0">
                                    {viewClient.spoc
                                      ? viewClient.spoc.charAt(0).toUpperCase()
                                      : "-"}
                                  </div>
                                  <span
                                    className="font-bold text-slate-800 dark:text-slate-100 truncate text-xs"
                                    title={viewClient.spoc || "-"}
                                  >
                                    {viewClient.spoc || "-"}
                                  </span>
                                </div>
                              </div>

                              {/* Phone */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Phone
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs">
                                  {viewClient.phoneNumber || "-"}
                                </span>
                              </div>

                              {/* Onboard Date */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Onboard Date
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs">
                                  {viewClient.onboardingDate
                                    ? new Date(
                                        viewClient.onboardingDate,
                                      ).toLocaleDateString("en-GB", {
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                      })
                                    : "-"}
                                </span>
                              </div>

                              {/* Designation */}
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Designation
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate block text-xs">
                                  {viewClient.designation ||
                                    viewClient.contactPerson ||
                                    "-"}
                                </span>
                              </div>

                            </div>

                            {/* Financial Fields (Role-Based for Admin / OM / Finance) */}
                            {canViewBudget && (
                              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 max-md:grid-cols-2 gap-2.5 text-xs">
                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                  <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-0.5">
                                    Base Budget
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-slate-100">
                                    ₹
                                    {(viewClient.budget || 0).toLocaleString(
                                      "en-IN",
                                    )}
                                  </span>
                                </div>

                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                  <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-0.5">
                                    GST Slab
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-slate-100">
                                    {viewClient.gst || 18}%
                                  </span>
                                </div>

                                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/50">
                                  <span className="text-[9.5px] font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block mb-0.5">
                                    Grand Total
                                  </span>
                                  <span className="font-black text-emerald-600 dark:text-emerald-400">
                                    ₹
                                    {(
                                      viewClient.totalBudget ||
                                      viewClient.budget ||
                                      0
                                    ).toLocaleString("en-IN")}
                                  </span>
                                </div>
                              </div>
                            )}
                            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5 text-xs">
                              {/* Location Link */}
                              <div className="col-span-2 min-w-0 overflow-hidden p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                                  Location Link
                                </span>
                                {viewClient.locationLink ? (
                                  <a
                                    href={
                                      /^https?:\/\//i.test(viewClient.locationLink)
                                        ? viewClient.locationLink
                                        : `https://${viewClient.locationLink}`
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={viewClient.locationLink}
                                    className="flex items-center justify-between gap-2 w-full min-w-0 font-bold text-emerald-600 dark:text-emerald-400 hover:underline text-xs"
                                  >
                                    <span className="flex items-center gap-1.5 min-w-0 flex-1">
                                      <FiMapPin size={12} className="shrink-0" />
                                      <span className="truncate">{viewClient.locationLink}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60">
                                      Open <FiExternalLink size={10} />
                                    </span>
                                  </a>
                                ) : (
                                  <span className="font-bold text-slate-800 dark:text-slate-100 block text-xs">
                                    -
                                  </span>
                                )}
                              </div>
                              {viewClient.locationLink && <ClientMapPreview link={viewClient.locationLink} />}
                            </div>
                          </div>


                        </div>

                        {/* Right Column */}
                        <div className="lg:col-span-5 xl:col-span-5 space-y-4 w-full">
                          {/* Section 2: Projects Card */}
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-md:p-3.5 shadow-sm w-full">
                            <div className="flex items-center justify-between mb-4">
                              <h3 className="text-[12px] font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                                Projects ({clientProjects.length})
                              </h3>
                              <Link to={`/${user.role}/projects`}>
                                <span className="text-[10.5px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer">
                                  View All
                                </span>
                              </Link>
                            </div>

                            <div className="space-y-2">
                              {clientProjects.slice(0, 5).map((project) => (
                                <Link
                                  key={project._id}
                                  to={`/${user.role}/projects?id=${project._id}`}
                                  className="block"
                                >
                                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-800/30 transition-colors hover:bg-blue-50/80 dark:hover:bg-blue-950/20 hover:border-blue-200/50 dark:hover:border-blue-800/50 cursor-pointer group">
                                    <div className="flex items-center gap-2.5">
                                      <div
                                        className="w-6.5 h-6.5 rounded-lg flex items-center justify-center text-white shadow-sm"
                                        style={{
                                          background:
                                            project.color ||
                                            "var(--accent-gradient)",
                                        }}
                                      >
                                        <FiBriefcase size={12} />
                                      </div>
                                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                        {project.name}
                                      </span>
                                    </div>
                                    <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                                      {project.status || "Active"}
                                    </span>
                                  </div>
                                </Link>
                              ))}
                              {clientProjects.length === 0 && (
                                <div className="flex flex-col items-center justify-center py-4 text-slate-400">
                                  <FiBriefcase
                                    size={20}
                                    className="mb-1.5 opacity-30"
                                  />
                                  <span className="text-[11px] font-bold">
                                    No projects assigned yet.
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Section 3: Tasks Summary Card */}
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-md:p-3.5 shadow-sm w-full">
                            <h3 className="text-[12px] font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-4">
                              Tasks Summary
                            </h3>
                            <div className="grid grid-cols-2 gap-2.5">
                              {/* Total */}
                              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40">
                                <span className="text-xl font-black text-blue-700 dark:text-blue-400 mb-0.5">
                                  {totalTasks}
                                </span>
                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-center">
                                  Total
                                </span>
                              </div>
                              {/* In Progress */}
                              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
                                <span className="text-xl font-black text-amber-600 dark:text-amber-400 mb-0.5">
                                  {inProgressTasks}
                                </span>
                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-center">
                                  Active
                                </span>
                              </div>
                              {/* Completed */}
                              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                                <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mb-0.5">
                                  {completedTasks}
                                </span>
                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-center">
                                  Done
                                </span>
                              </div>
                              {/* Overdue */}
                              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40">
                                <span className="text-xl font-black text-rose-600 dark:text-rose-400 mb-0.5">
                                  {overdueTasks}
                                </span>
                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-center">
                                  Overdue
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {viewOffcanvasTab === "Authentication & Verification" && (
                  <div className="w-full flex flex-col xl:flex-row gap-5">
                    {/* Main Content: Methods List */}
                    <div className="flex-1">
                      <div className="flex justify-between items-center mb-4">
                        <div>
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-md bg-purple-100 text-purple-600 flex items-center justify-center">
                              <FiCheckCircle size={14} />
                            </span>
                            Authentication & Verification
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Manage multi-factor authentication and verification
                            methods for this client.
                          </p>
                        </div>
                      </div>

                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto shadow-sm">
                        <table className="w-full max-md:min-w-[620px] text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400">
                              <th className="px-4 py-3 w-[240px]">Method</th>
                              <th className="px-4 py-3 w-full">
                                Configuration
                              </th>
                              <th className="px-4 py-3 text-center w-[180px]">
                                Status
                              </th>
                              <th className="px-4 py-3 text-center w-[90px]">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {predefinedAuthMethods.map((predef, idx) => {
                              const currentData =
                                (viewClient?.authMethods || []).find(
                                  (m) => m.method === predef.method,
                                ) || predef;
                              const isEditingThisRow = editingRowIndex === idx;

                              let icon = (
                                <FiCheckCircle
                                  size={14}
                                  className="text-slate-600"
                                />
                              );
                              let iconBg = "bg-slate-100";
                              let subtitle = predef.subtitle;
                              if (predef.method === "Email OTP") {
                                icon = (
                                  <FiMail
                                    size={14}
                                    className="text-purple-600"
                                  />
                                );
                                iconBg = "bg-purple-100";
                              } else if (predef.method === "WhatsApp OTP") {
                                icon = (
                                  <FiPhone
                                    size={14}
                                    className="text-emerald-600"
                                  />
                                );
                                iconBg = "bg-emerald-100";
                              } else if (
                                predef.method === "Two-Factor Authentication"
                              ) {
                                icon = (
                                  <FiCheckCircle
                                    size={14}
                                    className="text-blue-600"
                                  />
                                );
                                iconBg = "bg-blue-100";
                              } else if (
                                predef.method === "SMS / Message OTP"
                              ) {
                                icon = (
                                  <FiMessageSquare
                                    size={14}
                                    className="text-blue-600"
                                  />
                                );
                                iconBg = "bg-blue-100";
                              } else if (predef.method === "Voice Call OTP") {
                                icon = (
                                  <FiPhoneCall
                                    size={14}
                                    className="text-orange-600"
                                  />
                                );
                                iconBg = "bg-orange-100";
                              } else if (
                                predef.method === "Authenticator App"
                              ) {
                                icon = (
                                  <FiLock
                                    size={14}
                                    className="text-purple-600"
                                  />
                                );
                                iconBg = "bg-purple-100";
                              } else if (
                                predef.method === "Selfie Verification"
                              ) {
                                icon = (
                                  <FiCamera
                                    size={14}
                                    className="text-slate-600"
                                  />
                                );
                                iconBg = "bg-slate-100";
                              } else if (predef.method === "Backup Codes") {
                                icon = (
                                  <FiTool
                                    size={14}
                                    className="text-emerald-600"
                                  />
                                );
                                iconBg = "bg-emerald-100";
                              }

                              return (
                                <tr
                                  key={idx}
                                  className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors"
                                >
                                  <td className="px-4 py-3 align-middle">
                                    <div className="flex items-center gap-3">
                                      <div
                                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}
                                      >
                                        {icon}
                                      </div>
                                      <div>
                                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                          {predef.method}
                                        </div>
                                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                          {subtitle}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="px-4 py-3 align-middle text-xs text-slate-600 dark:text-slate-300 font-medium">
                                    {isEditingThisRow ? (
                                      <input
                                        type="text"
                                        value={editRowData.config}
                                        onChange={(e) =>
                                          setEditRowData({
                                            ...editRowData,
                                            config: e.target.value,
                                          })
                                        }
                                        placeholder="Enter configuration..."
                                        className="w-full py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                                      />
                                    ) : (
                                      currentData.config || (
                                        <span className="text-slate-400 italic">
                                          {currentData.status ===
                                            "Configured" ||
                                          currentData.status === "Enabled"
                                            ? "Enabled"
                                            : "Not configured"}
                                        </span>
                                      )
                                    )}
                                  </td>

                                  <td className="px-4 py-3 align-middle text-center">
                                    {isEditingThisRow ? (
                                      <select
                                        value={editRowData.status}
                                        onChange={(e) =>
                                          setEditRowData({
                                            ...editRowData,
                                            status: e.target.value,
                                          })
                                        }
                                        className="w-full min-w-[130px] py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                                      >
                                        <option value="Enabled">Enabled</option>
                                        <option value="Configured">
                                          Configured
                                        </option>
                                        <option value="Not Configured">
                                          Not Configured
                                        </option>
                                        <option value="Disabled">
                                          Disabled
                                        </option>
                                      </select>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center justify-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                          currentData.status === "Enabled"
                                            ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                            : currentData.status ===
                                                "Configured"
                                              ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                              : currentData.status ===
                                                  "Disabled"
                                                ? "bg-rose-50 text-rose-600 border border-rose-200"
                                                : "bg-orange-50 text-orange-600 border border-orange-200"
                                        }`}
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                                        {currentData.status ||
                                          predef.defaultStatus}
                                      </span>
                                    )}
                                  </td>

                                  <td className="px-4 py-3 align-middle text-center w-[120px]">
                                    {isEditingThisRow ? (
                                      <div className="flex items-center justify-center gap-2">
                                        <button
                                          onClick={handleCancelEditRow}
                                          className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center hover:bg-rose-100 transition-colors border border-rose-200 shadow-sm"
                                        >
                                          <FiX size={12} strokeWidth={3} />
                                        </button>
                                        <button
                                          onClick={handleSaveRow}
                                          className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center hover:bg-emerald-100 transition-colors border border-emerald-200 shadow-sm"
                                        >
                                          <FiCheck size={12} strokeWidth={3} />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex justify-center">
                                        {hasFullAccess ? (
                                          predef.method === "Backup Codes" ? (
                                            <button
                                              onClick={() =>
                                                handleEditRow(idx, currentData)
                                              }
                                              className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-purple-600 text-[10px] font-bold hover:bg-purple-100 transition-colors shadow-sm"
                                            >
                                              Manage
                                            </button>
                                          ) : currentData.status === "Disabled" ||
                                            currentData.status ===
                                              "Not Configured" ? (
                                            <button
                                              onClick={() =>
                                                handleEditRow(idx, currentData)
                                              }
                                              className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 transition-all shadow-sm"
                                            >
                                              <FiEdit2 size={12} />
                                            </button>
                                          ) : (
                                            <button
                                              onClick={() =>
                                                handleEditRow(idx, currentData)
                                              }
                                              className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 transition-all shadow-sm"
                                            >
                                              <FiEdit2 size={12} />
                                            </button>
                                          )
                                        ) : (
                                          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold italic">View only</span>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </React.Fragment>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Clients;
