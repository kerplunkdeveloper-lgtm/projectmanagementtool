const mongoose = require("mongoose");

const CHARGE_OPTIONS = ["Barter", "Barter with TA", "less than 10k", "10k - 15k", "15k - 20k", "20k - 25k", "25k & above"];

const CATEGORY_OPTIONS = ["Food Influencers", "Travel & Hospitality Influencers", "Fashion & Lifestyle Influencers", "Parenting & Family Influencers", "Fitness & Wellness Influencers", "Technology & Gadget Influencers", "Real Estate Influencers", "Automobile Influencers", "Business & Finance Influencers", "Entertainment & Comedy Influencers", "Education & Career Influencers", "Beauty & Personal Care Influencers"];

const influencerSchema = new mongoose.Schema(
  {
    influencerName: { type: String, required: [true, "Influencer name is required"], trim: true },
    accountName: { type: String, trim: true, default: "" },
    category: { type: String, enum: [...CATEGORY_OPTIONS, ""], default: "" },
    links: { type: [{ type: String, trim: true }], default: [] },
    followers: { type: Number, min: 0, default: 0 },
    charges: { type: String, enum: [...CHARGE_OPTIONS, ""], default: "" },
    smInContact: { type: String, trim: true, default: "" },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null },
    clientUsed: { type: String, trim: true, default: "" },
    remarks: { type: String, trim: true, default: "" },
    location: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

influencerSchema.index({ influencerName: 1 });
influencerSchema.index({ location: 1 });

module.exports = mongoose.model("Influencer", influencerSchema);
module.exports.CHARGE_OPTIONS = CHARGE_OPTIONS;
module.exports.CATEGORY_OPTIONS = CATEGORY_OPTIONS;
