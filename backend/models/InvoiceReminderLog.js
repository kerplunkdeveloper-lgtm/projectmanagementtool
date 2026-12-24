const mongoose = require("mongoose");

// One row per automatic reminder. The unique (invoice, key) pair is the claim that stops the same reminder going out twice,
// even when two servers run the check at the same moment.
const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
  invoiceNumber: { type: String, default: "" },
  customerName: { type: String, default: "" },
  // "o-3" = 3 days before the due date, "o0" = on the due date, "o7" = 7 days after
  key: { type: String, required: true },
  offset: { type: Number, required: true },
  channel: { type: String, enum: ["email", "whatsapp", ""], default: "" },
  to: { type: String, default: "" },
  status: { type: String, enum: ["pending", "sent", "failed", "skipped"], default: "pending" },
  attempts: { type: Number, default: 0 },
  error: { type: String, default: "" },
  sentAt: { type: Date },
}, { timestamps: true });

schema.index({ invoice: 1, key: 1 }, { unique: true });
schema.index({ org: 1, createdAt: -1 });

module.exports = mongoose.model("InvoiceReminderLog", schema);
