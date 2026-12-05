// Built-in image stickers (WebP, ~5 KB each) served from /public/stickers.
// A sticker message stores the code "img:<id>" in Message.sticker; emoji stickers store the emoji itself.
// To add one: drop a ~260px WebP in public/stickers and add an entry here.

export const IMAGE_STICKERS = [
  { id: "seri-da-ippo-enna", label: "Seri da ippo enna", src: "/stickers/seri-da-ippo-enna.webp" },
  { id: "thambi-thappu", label: "Thambi Thappu", src: "/stickers/thambi-thappu.webp" },
  { id: "tired-look", label: "Tired look", src: "/stickers/tired-look.webp" },
];

const PREFIX = "img:";
const BY_ID = new Map(IMAGE_STICKERS.map((s) => [s.id, s]));

export const stickerCode = (s) => `${PREFIX}${s.id}`;

// Image sticker for a stored code, or null for emoji stickers / unknown codes
export const getImageSticker = (code) =>
  typeof code === "string" && code.startsWith(PREFIX) ? BY_ID.get(code.slice(PREFIX.length)) || null : null;

// Short text for previews (reply bar, share, notifications)
export const stickerLabel = (code) => {
  const img = getImageSticker(code);
  if (img) return img.label;
  if (typeof code === "string" && code.startsWith(PREFIX)) return "Sticker";
  return code || "Sticker";
};
