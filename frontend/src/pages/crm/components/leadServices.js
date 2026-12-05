// Services a lead / deal can be for (Lead.service is an array). Keep in sync with LEAD_SERVICES in backend/models/Lead.js.
export const SERVICE_OPTIONS = [
  "Digital Marketing",
  "Branding",
  "Website Development",
  "Mobile App Development",
  "Wordpress Development",
  "SEO",
  "Video shoot",
  "Ai Video Editing",
  "Designs",
];

// Lead.service is an array; older records may still hold a single string
export const toServices = (v) => (Array.isArray(v) ? v.filter(Boolean) : v ? [v] : []);
