const mongoose = require("mongoose");

const CHARGE_OPTIONS = ["Barter", "Barter with TA", "less than 10k", "10k - 15k", "15k - 20k", "20k - 25k", "25k & above"];

const CATEGORY_OPTIONS = ["Food Influencers", "Travel & Hospitality Influencers", "Fashion & Lifestyle Influencers", "Parenting & Family Influencers", "Fitness & Wellness Influencers", "Technology & Gadget Influencers", "Real Estate Influencers", "Automobile Influencers", "Business & Finance Influencers", "Entertainment & Comedy Influencers", "Education & Career Influencers", "Beauty & Personal Care Influencers"];

// One follow-up remark. Influencer.remarks always mirrors the newest one (table / search / export).
const remarkSchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    byName: { type: String, trim: true, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const influencerSchema = new mongoose.Schema(
  {
    influencerName: { type: String, required: [true, "Influencer name is required"], trim: true },
    accountName: { type: String, trim: true, default: "" },
    chargeAmount: { type: Number, min: 0, default: null }, // Modal Artist tab: manual amount in INR
    portfolioLink: { type: String, trim: true, default: "" }, // Modal Artist tab
    contactNumber: { type: String, trim: true, default: "" },
    dataType: { type: String, enum: ["influencer", "model"], default: "influencer" }, // which tab the row belongs to
    category: { type: String, enum: [...CATEGORY_OPTIONS, ""], default: "" },
    links: { type: [{ type: String, trim: true }], default: [] },
    followers: { type: Number, min: 0, default: 0 },
    charges: { type: String, enum: [...CHARGE_OPTIONS, ""], default: "" },
    // several people / clients can be linked to one row (older rows stored a single string: the API normalises them)
    smInContact: { type: [{ type: String, trim: true }], default: [] },
    clientId: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Client" }], default: [] },
    clientUsed: { type: [{ type: String, trim: true }], default: [] },
    remarks: { type: String, trim: true, default: "" }, // latest remark text
    remarksUpdatedAt: { type: Date, default: null }, // when the latest remark was added
    remarkHistory: { type: [remarkSchema], default: [] }, // full history, oldest first
    remarksCount: { type: Number, default: 0 },
    location: { type: String, trim: true, default: "" },
    onboardingDate: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

influencerSchema.index({ influencerName: 1 });
influencerSchema.index({ location: 1 });
influencerSchema.index({ dataType: 1 });
// sort / filter columns used by the list screen
influencerSchema.index({ createdAt: -1 });
influencerSchema.index({ updatedAt: -1 });
influencerSchema.index({ onboardingDate: -1 });
influencerSchema.index({ category: 1 });
influencerSchema.index({ charges: 1 });
influencerSchema.index({ clientId: 1 });
influencerSchema.index({ clientUsed: 1 });
influencerSchema.index({ smInContact: 1 });
influencerSchema.index({ createdBy: 1 });

module.exports = mongoose.model("Influencer", influencerSchema);
module.exports.CHARGE_OPTIONS = CHARGE_OPTIONS;
module.exports.CATEGORY_OPTIONS = CATEGORY_OPTIONS;
