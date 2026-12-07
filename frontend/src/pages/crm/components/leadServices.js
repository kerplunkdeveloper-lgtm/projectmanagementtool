// Services a lead / deal can be for (Lead.service is an array). Keep in sync with LEAD_SERVICES in backend/models/Lead.js.
export const SERVICE_OPTIONS = [
  "Digital Marketing",
  "Performance Marketing",
  "Branding",
  "Website Development",
  "Mobile App Development",
  "Wordpress Development",
  "SEO",
  "Video shoot",
  "Ai Video Editing",
  "Designs",
];

// Merge option lists case-insensitively, keeping the first spelling seen (fixed list first)
export const mergeOptions = (...lists) => {
  const seen = new Map();
  lists.flat().forEach((v) => {
    const s = String(v ?? "").trim();
    if (s && !seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
  });
  return [...seen.values()];
};

// Lead.service is an array; older records may still hold a single string
export const toServices = (v) => (Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []);
