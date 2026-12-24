const mongoose = require("mongoose");

// Gap-free running numbers per account and series (invoice, receipt)
const schema = new mongoose.Schema({
  org: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  series: { type: String, required: true },
  seq: { type: Number, default: 0 },
});
schema.index({ org: 1, series: 1 }, { unique: true });

schema.statics.next = async function (org, series) {
  const doc = await this.findOneAndUpdate({ org, series }, { $inc: { seq: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return doc.seq;
};

module.exports = mongoose.model("InvoiceCounter", schema);
