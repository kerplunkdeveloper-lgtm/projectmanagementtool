import { money, showDate } from "./api";
import { KINDS } from "./kinds";

// There is no mail server yet: these open the person's own mail app or WhatsApp with the text filled in
const message = (kind, doc, business) => [
  `Dear ${doc.customer?.name || "Customer"},`,
  "",
  `${KINDS[kind].one} ${doc.number} dated ${showDate(doc.date)}${kind === "challans" ? "" : ` for ${money(doc.total)}`}.`,
  doc.subject,
  "",
  "Thank you,",
  business,
].filter((x) => x !== undefined).join("\n");

export const summary = message;
export const emailDoc = (kind, doc, business) => {
  const subject = `${KINDS[kind].one} ${doc.number}${business ? ` from ${business}` : ""}`;
  window.location.href = `mailto:${encodeURIComponent(doc.customer?.email || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message(kind, doc, business))}`;
};
export const whatsappDoc = (kind, doc, business) => {
  const c = doc.customer || {};
  const digits = (c.mobile ? `${c.mobileCode}${c.mobile}` : c.workPhone ? `${c.workCode}${c.workPhone}` : "").replace(/\D/g, "");
  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(message(kind, doc, business))}`, "_blank", "noopener");
};

export const emailPayment = (payment, business) => {
  const body = [`Dear ${payment.customer?.name || "Customer"},`, "", `Thank you for your payment of ${money(payment.amount)} received on ${showDate(payment.date)} (payment ${payment.number}).`, "", "Regards,", business].join("\n");
  window.location.href = `mailto:${encodeURIComponent(payment.customer?.email || "")}?subject=${encodeURIComponent(`Thank you for your payment${business ? ` - ${business}` : ""}`)}&body=${encodeURIComponent(body)}`;
};
