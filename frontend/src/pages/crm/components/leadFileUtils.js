import toast from "react-hot-toast";
import { fetchLeadFileBlob } from "../../../services/leadService";

// Estimate / Proposal documents attached to a lead (image or PDF, one per slot).

export const LEAD_FILE_FIELDS = [
  { key: "estimate", label: "Estimate", tile: "from-indigo-500 to-violet-600" },
  { key: "proposal", label: "Proposal", tile: "from-teal-500 to-emerald-600" },
];
export const FILE_LABEL = Object.fromEntries(LEAD_FILE_FIELDS.map((f) => [f.key, f.label]));
export const FILE_TILE = Object.fromEntries(LEAD_FILE_FIELDS.map((f) => [f.key, f.tile]));

export const LEAD_FILE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,application/pdf";
export const LEAD_FILE_MAX_MB = 15; // keep in sync with backend/routes/leadRoutes.js
const TYPE_RE = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/;

export const validateLeadFile = (file) => {
  if (!file) return "Please choose a file";
  if (!TYPE_RE.test(file.type || "")) return "Only images (JPG, PNG, WEBP, GIF) or PDF files are allowed";
  if (file.size > LEAD_FILE_MAX_MB * 1024 * 1024) return `File is too large (max ${LEAD_FILE_MAX_MB} MB)`;
  return null;
};

// Works for both saved file docs ({ mimetype }) and browser File objects ({ type }).
const mimeOf = (f) => f?.mimetype || f?.type || "";
export const isImageFile = (f) => mimeOf(f).startsWith("image/");

// The bucket is private: the API adds a short-lived signed `viewUrl` for display.
export const fileSrc = (f) => f?.viewUrl || f?.url || "";

export const formatBytes = (n = 0) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;

export const formatFileDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- Download / print ----------
// Both go through the API (same origin) so they work regardless of the bucket's CORS rules.

export const downloadLeadFile = async (leadId, field, file) => {
  const blob = await fetchLeadFileBlob(leadId, field);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file?.name || field;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

// The previous print frame is kept until the next print: removing it while the
// browser's print dialog is still open can blank the printout.
let lastPrintFrame = null;

export const printLeadFile = async (leadId, field, file) => {
  const blob = await fetchLeadFileBlob(leadId, field);
  if (lastPrintFrame) {
    URL.revokeObjectURL(lastPrintFrame.dataset.blobUrl);
    lastPrintFrame.remove();
  }
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.dataset.blobUrl = url;
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  lastPrintFrame = frame;

  await new Promise((resolve, reject) => {
    frame.onload = () => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        resolve();
      } catch (err) {
        reject(err);
      }
    };
    if (isImageFile(file)) {
      // A one-page document that fits the image on the sheet.
      frame.srcdoc = `<!doctype html><html><head><title>${escapeHtml(file?.name || field)}</title><style>
        @page{margin:10mm}html,body{margin:0;height:100%}
        body{display:flex;align-items:center;justify-content:center}
        img{max-width:100%;max-height:100%;object-fit:contain}
      </style></head><body><img src="${url}" alt=""></body></html>`;
    } else {
      frame.src = url;
    }
    document.body.appendChild(frame);
  });
};

const runWithToast = async (task, { loading, error }) => {
  const id = toast.loading(loading);
  try {
    await task();
    toast.dismiss(id);
  } catch (err) {
    let message = err?.response?.data?.message;
    // Error bodies of blob requests arrive as a Blob.
    if (!message && err?.response?.data instanceof Blob) {
      try {
        message = JSON.parse(await err.response.data.text()).message;
      } catch {
        /* not JSON */
      }
    }
    toast.error(message || error, { id });
  }
};

export const downloadWithToast = (leadId, field, file) =>
  runWithToast(() => downloadLeadFile(leadId, field, file), {
    loading: `Preparing ${FILE_LABEL[field].toLowerCase()}…`,
    error: "Download failed",
  });

export const printWithToast = (leadId, field, file) =>
  runWithToast(() => printLeadFile(leadId, field, file), {
    loading: "Opening print…",
    error: "Could not print this file",
  });
