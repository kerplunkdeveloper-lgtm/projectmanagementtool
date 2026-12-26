const mongoose = require("mongoose");

// All models of the invoicing workspace. Collections are prefixed "inv_" and every row belongs to one account (org).
const { Schema } = mongoose;
const org = { type: Schema.Types.ObjectId, ref: "User", required: true, index: true };
const str = { type: String, trim: true, default: "" };
const num = { type: Number, default: 0 };

const make = (name, fields, collection) => {
  const schema = new Schema({ org, ...fields }, { timestamps: true, minimize: false });
  return mongoose.models[name] || mongoose.model(name, schema, collection);
};

exports.Setting = make("InvSetting", {
  businessName: str, address: str, state: str, gstin: str, email: str, phone: str,
  logo: str, template: { type: String, default: "standard" },
  colors: { background: { type: String, default: "#ffffff" }, label: { type: String, default: "#333333" }, font: { type: String, default: "#333333" } },
  upiId: str, bankDetails: str, notes: str, terms: str,
  prefs: { type: Schema.Types.Mixed, default: {} }, // which optional fields and address lines are shown
  numbering: { type: Schema.Types.Mixed, default: {} }, // per kind: { manual, prefix, pad }
  customFields: [String], // extra field names offered on quotes, invoices and challans
  setupDone: { type: [Number], default: [] },
  features: { quotes: { type: Boolean, default: true }, challans: { type: Boolean, default: true }, expenses: { type: Boolean, default: true }, time: { type: Boolean, default: true } },
}, "inv_settings");

const address = new Schema({ attention: str, country: str, street1: str, street2: str, city: str, state: str, pincode: str, phone: str }, { _id: false });
const contact = new Schema({ salutation: str, firstName: str, lastName: str, email: str, workPhone: str, mobile: str }, { _id: false });
const custom = new Schema({ label: str, value: str }, { _id: false });
const attached = new Schema({ name: str, size: num });
exports.Customer = make("InvCustomer", {
  name: { ...str, required: true }, // display name
  customerType: { type: String, enum: ["Business", "Individual"], default: "Business" },
  salutation: str, firstName: str, lastName: str, company: str, email: str,
  workCode: str, workPhone: str, mobileCode: str, mobile: str, language: str,
  pan: str, gstin: str, paymentTerms: num, portal: { type: Boolean, default: false },
  website: str, department: str, designation: str, x: str, skype: str, facebook: str,
  billing: { type: address, default: () => ({}) }, shipping: { type: address, default: () => ({}) },
  contacts: [contact], customFields: [custom], remarks: str, documents: [attached],
  inactive: { type: Boolean, default: false },
  comments: [new Schema({ text: str, at: { type: Date, default: Date.now } })],
  // Worked out from the fields above when saving; printed on documents and used for the GST split
  phone: str, address: str, state: str,
}, "inv_customers");
// Customer attachments are kept in the database, so only the signed-in account can fetch them
exports.File = make("InvFile", { customer: { type: Schema.Types.ObjectId, ref: "InvCustomer", default: null }, doc: { type: Schema.Types.ObjectId, ref: "InvDoc", default: null }, payment: { type: Schema.Types.ObjectId, ref: "InvPayment", default: null }, name: str, size: num, data: Buffer }, "inv_files");
exports.Item = make("InvItem", {
  name: { ...str, required: true }, itemType: { type: String, enum: ["Goods", "Service"], default: "Service" },
  description: str, hsn: str, unit: str, rate: num, taxPct: num,
  inactive: { type: Boolean, default: false },
  history: [new Schema({ text: str, at: { type: Date, default: Date.now } }, { _id: false })],
}, "inv_items");
exports.Expense = make("InvExpense", { date: str, category: { ...str, required: true }, vendor: str, amount: num, customer: { type: Schema.Types.ObjectId, ref: "InvCustomer", default: null }, notes: str, invoice: { type: Schema.Types.ObjectId, default: null } }, "inv_expenses");
exports.Time = make("InvTime", { date: str, project: { ...str, required: true }, task: str, hours: num, rate: num, customer: { type: Schema.Types.ObjectId, ref: "InvCustomer", default: null }, invoice: { type: Schema.Types.ObjectId, default: null } }, "inv_time");

const line = new Schema({ item: { type: Schema.Types.ObjectId, ref: "InvItem", default: null }, name: str, description: str, qty: num, rate: num, taxPct: num, amount: num }, { _id: false });
exports.Doc = make("InvDoc", {
  kind: { type: String, enum: ["quotes", "invoices", "challans"], required: true },
  number: { type: String, required: true },
  reference: str, // order / reference number
  customer: { type: Schema.Types.ObjectId, ref: "InvCustomer", required: true },
  date: str, dueDate: str,
  status: { type: String, default: "Draft" },
  lines: [line],
  subject: str, salesperson: str, project: str, challanType: str,
  adjustment: num, deductType: { type: String, enum: ["", "TDS", "TCS"], default: "" }, deductRate: num, deductAmount: num,
  attachments: [new Schema({ name: str, size: num })],
  customFields: [new Schema({ label: str, value: str }, { _id: false })],
  discountPct: num, subTotal: num, discount: num, tax: num, interState: { type: Boolean, default: false }, total: num, paid: num,
  notes: str, terms: str,
  source: { type: Schema.Types.ObjectId, default: null },
}, "inv_docs");

// Money received from a customer. It can be split over several invoices; only "Paid" ones count against them.
exports.Payment = make("InvPayment", {
  customer: { type: Schema.Types.ObjectId, ref: "InvCustomer" },
  number: str, date: str, amount: num, bankCharges: num, mode: str, reference: str, notes: str,
  tds: { type: Boolean, default: false },
  status: { type: String, enum: ["Draft", "Paid", "Void"], default: "Paid" },
  allocations: [new Schema({ invoice: { type: Schema.Types.ObjectId, ref: "InvDoc" }, amount: num, tds: num, date: str }, { _id: false })],
  attachments: [new Schema({ name: str, size: num })],
  invoice: { type: Schema.Types.ObjectId, ref: "InvDoc", default: null }, // payments saved before allocations existed
}, "inv_payments");

const counter = new Schema({ org, series: String, seq: { type: Number, default: 0 } });
counter.index({ org: 1, series: 1 }, { unique: true });
exports.Counter = mongoose.models.InvCounter || mongoose.model("InvCounter", counter, "inv_counters");
