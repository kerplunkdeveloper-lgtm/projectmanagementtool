// Built-in image stickers (WebP, 5–15 KB each) served from /public/stickers.
// A sticker message stores the code "img:<id>" in Message.sticker; emoji stickers store the emoji itself.
// To add one: drop a ~260px WebP in public/stickers and add an entry here.

export const IMAGE_STICKERS = [
  { id: "seri-da-ippo-enna", label: "Seri da ippo enna", src: "/stickers/seri-da-ippo-enna.webp" },
  { id: "thambi-thappu", label: "Thambi Thappu", src: "/stickers/thambi-thappu.webp" },
  { id: "tired-look", label: "Tired look", src: "/stickers/tired-look.webp" },
  { id: "enn-neenga-sola-matingala", label: "Enn neenga sola matingala", src: "/stickers/enn-neenga-sola-matingala.webp" },
  { id: "complete-database", label: "Complete Database", src: "/stickers/complete-database.webp" },
  { id: "vartaa-mamaey-durr", label: "Vartaa Mamaey durr!", src: "/stickers/vartaa-mamaey-durr.webp" },
  { id: "mirattal-look", label: "Mirattal look", src: "/stickers/mirattal-look.webp" },
  { id: "shock-aagiten", label: "Shock aagiten", src: "/stickers/shock-aagiten.webp" },
  { id: "phone-la-yaaru", label: "Phone la yaaru?", src: "/stickers/phone-la-yaaru.webp" },
  { id: "party-time", label: "Party time", src: "/stickers/party-time.webp" },
  { id: "hello-cutie", label: "Hello Cutie", src: "/stickers/hello-cutie.webp" },
  { id: "sweet-as-can-be", label: "Sweet as can be", src: "/stickers/sweet-as-can-be.webp" },
  { id: "oh-so-cute", label: "Oh! So Cute", src: "/stickers/oh-so-cute.webp" },
  { id: "good-night", label: "Good Night", src: "/stickers/good-night.webp" },
  { id: "baby-pout", label: "Baby pout", src: "/stickers/baby-pout.webp" },
  { id: "baby-wow", label: "Baby wow", src: "/stickers/baby-wow.webp" },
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
