const mongoose = require("mongoose");
const cfg = require("../config/resource");

const userRef = { type: mongoose.Schema.Types.ObjectId, ref: "User" };

// Append-only: one row per status change or comment (spec §7). Names are copied so history survives user edits.
const HistorySchema = new mongoose.Schema(
  { by: userRef, byName: String, action: String, from: String, to: String, remarks: String, at: { type: Date, default: Date.now } },
  { _id: false }
);

// Append-only: every approval decision, never overwritten (spec §9)
const ApprovalSchema = new mongoose.Schema(
  { stage: String, decision: String, by: userRef, byName: String, remarks: String, quantity: Number, at: { type: Date, default: Date.now } },
  { _id: false }
);

const AttachmentSchema = new mongoose.Schema({ key: String, name: String, size: Number, mimetype: String, uploadedBy: userRef });

// Append-only: a revised price is a new quotation, older ones stay (spec §9)
const QuotationSchema = new mongoose.Schema({
  vendorName: String, contact: String, product: String, unitPrice: Number, quantity: Number,
  tax: Number, deliveryCharges: Number, discount: Number, total: Number, deliveryDate: Date,
  warranty: String, paymentTerms: String, notes: String, addedBy: userRef, addedByName: String, at: Date,
});

const ResourceRequestSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, unique: true },
    // Sent by the form so a double click or retry never creates two requests
    clientKey: { type: String },

    requester: { ...userRef, required: true },
    requesterName: String,
    department: { type: String, default: "" },
    designation: { type: String, default: "" },
    location: { type: String, default: "" },
    reportingManager: { ...userRef, default: null },
    reportingManagerName: { type: String, default: "" },

    category: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    quantity: { type: Number, required: true, min: 1 },
    approvedQuantity: { type: Number, default: null },
    unit: { type: String, default: "Nos" },
    requiredBy: { type: Date, required: true },
    priority: { type: String, enum: cfg.PRIORITIES, default: "Normal" },
    requestType: { type: String, enum: cfg.REQUEST_TYPES, default: "New Requirement" },
    specifications: { type: String, default: "", maxlength: 4000 },
    justification: { type: String, required: true, maxlength: 4000 },
    // Money is integer paise; null means "not known", never zero
    estimatedUnitPrice: { type: Number, default: null },
    estimatedTotal: { type: Number, default: null },
    referenceLink: { type: String, default: "" },
    remarks: { type: String, default: "", maxlength: 2000 },
    alternativeSuggestion: { type: String, default: "" },
    attachments: [AttachmentSchema],

    // Three separate statuses besides the overall one (spec §7)
    status: { type: String, enum: cfg.STATUSES, default: "Submitted" },
    approvalStatus: { type: String, default: "Pending Manager Review" },
    procurementStatus: { type: String, default: "Not Started" },
    paymentStatus: { type: String, default: "Not Applicable" },
    expectedDeliveryDate: { type: Date, default: null },
    rejectionReason: { type: String, default: "" },
    holdReason: { type: String, default: "" },

    quotations: [QuotationSchema],
    selectedQuotation: { type: mongoose.Schema.Types.ObjectId, default: null },
    approvedCost: { type: Number, default: null },
    expectedPaymentDate: { type: Date, default: null },
    costedBy: { ...userRef, default: null },
    lastRemindedAt: { type: Date, default: null },
    // Payment and delivery alerts already sent
    alertKeys: [String],
    // Purchase, delivery and payment (spec §6 stages 5-9). Deliveries and payments are append-only.
    plannedPurchaseDate: Date,
    procurementOwner: String,
    instalments: [{ _id: false, date: Date, amount: Number }],
    orderDate: Date,
    orderRef: String,
    vendorName: String,
    orderAmount: { type: Number, default: null },
    trackingRef: String,
    deliveries: [{ _id: false, date: Date, quantity: Number, condition: String, serialNumbers: String, warranty: String, receivedBy: String, remarks: String, byName: String }],
    invoiceNumber: String,
    invoiceAmount: { type: Number, default: null },
    payments: [{ _id: false, amount: Number, date: Date, mode: String, reference: String, byName: String }],
    // Set by Accounts after checking the invoice against the order and delivery
    invoiceVerified: { at: Date, byName: String },
    acknowledgement: { specsOk: Boolean, comments: String, at: Date },
    // Existing equipment this request is about, or was served with
    linkedAsset: { type: mongoose.Schema.Types.ObjectId, ref: "ResourceAsset", default: null },
    assetsRegistered: { type: Boolean, default: false },
    approvals: [ApprovalSchema],
    history: [HistorySchema],
  },
  { timestamps: true }
);

ResourceRequestSchema.index({ requester: 1, createdAt: -1 });
ResourceRequestSchema.index({ department: 1, status: 1 });
ResourceRequestSchema.index({ status: 1, createdAt: -1 });
ResourceRequestSchema.index({ createdAt: -1 });
ResourceRequestSchema.index({ requiredBy: 1 });
ResourceRequestSchema.index({ requester: 1, status: 1 });
ResourceRequestSchema.index({ requester: 1, clientKey: 1 }, { unique: true, partialFilterExpression: { clientKey: { $type: "string" } } });

module.exports = mongoose.model("ResourceRequest", ResourceRequestSchema);
