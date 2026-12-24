const mongoose = require("mongoose");

// One document per invoicing account (org = the invoice user's id)
const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  businessName: { type: String, default: "", trim: true },
  gstin: { type: String, default: "", trim: true, uppercase: true },
  pan: { type: String, default: "", trim: true, uppercase: true },
  state: { type: String, default: "", trim: true },
  address: { type: String, default: "", trim: true },
  city: { type: String, default: "", trim: true },
  pincode: { type: String, default: "", trim: true },
  phone: { type: String, default: "", trim: true },
  email: { type: String, default: "", trim: true },
  website: { type: String, default: "", trim: true },
  lutNumber: { type: String, default: "", trim: true },
  bank: {
    accountName: { type: String, default: "" },
    bankName: { type: String, default: "" },
    accountNumber: { type: String, default: "" },
    ifsc: { type: String, default: "" },
    branch: { type: String, default: "" },
    upi: { type: String, default: "" },
  },
  invoicePrefix: { type: String, default: "INV-", trim: true },
  receiptPrefix: { type: String, default: "RCT-", trim: true },
  quotePrefix: { type: String, default: "QT-", trim: true },
  creditNotePrefix: { type: String, default: "CN-", trim: true },
  retainerPrefix: { type: String, default: "ADV-", trim: true },
  challanPrefix: { type: String, default: "DC-", trim: true },
  quoteValidDays: { type: Number, default: 15, min: 0 },
  defaultPaymentDays: { type: Number, default: 15, min: 0 },
  defaultTaxRate: { type: Number, default: 18, min: 0 },
  roundOff: { type: Boolean, default: true },
  defaultTerms: { type: String, default: "" },
  defaultNotes: { type: String, default: "Thank you for your business." },
  signatureName: { type: String, default: "" },
  // How invoices, quotes and credit notes look when printed or shown to the customer
  template: {
    style: { type: String, enum: ["classic", "modern", "minimal", "bold"], default: "classic" },
    accent: { type: String, default: "#059669" },
    font: { type: String, enum: ["sans", "serif", "mono"], default: "sans" },
    paper: { type: String, enum: ["A4", "Letter"], default: "A4" },
    title: { type: String, default: "TAX INVOICE" },
    logo: { type: String, default: "" },
    showLogo: { type: Boolean, default: true },
    headerNote: { type: String, default: "" },
    footerNote: { type: String, default: "" },
    showHsn: { type: Boolean, default: true },
    showBank: { type: Boolean, default: true },
    showSignature: { type: Boolean, default: true },
    showWords: { type: Boolean, default: true },
  },
  // Automatic payment reminders (utils/invoiceReminders.js)
  reminders: {
    enabled: { type: Boolean, default: false },
    beforeDays: { type: [Number], default: [3] },
    onDue: { type: Boolean, default: true },
    afterDays: { type: [Number], default: [3, 7, 14] },
    channels: { type: [String], default: ["email", "whatsapp"] },
    attachPdf: { type: Boolean, default: true },
    sendHour: { type: Number, default: 10, min: 0, max: 23 },
    extraNote: { type: String, default: "" },
  },
  // Connections to outside services. Secrets are stored encrypted and are never sent back to the browser (select: false).
  integrations: {
    email: { host: String, port: Number, secure: Boolean, user: String, passEnc: { type: String, select: false }, fromName: String, fromEmail: String, enabled: Boolean },
    whatsapp: { phoneNumberId: String, tokenEnc: { type: String, select: false }, templateName: String, language: String, enabled: Boolean },
    razorpay: { keyId: String, keySecretEnc: { type: String, select: false }, webhookSecretEnc: { type: String, select: false }, enabled: Boolean },
  },
}, { timestamps: true });

module.exports = mongoose.model("InvoiceSetting", schema);
