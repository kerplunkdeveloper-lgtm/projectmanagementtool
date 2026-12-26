// Money maths for quotes, invoices and challans. Discount is applied before tax.
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const clamp = (n, max = 1e9) => Math.min(max, Math.max(0, Number(n) || 0));

exports.r2 = r2;
exports.calc = (rawLines, discountPct, extra = {}) => {
  const lines = (Array.isArray(rawLines) ? rawLines : [])
    .filter((l) => l && String(l.name || "").trim())
    .map((l) => {
      const qty = clamp(l.qty);
      const rate = r2(clamp(l.rate));
      const item = /^[a-f0-9]{24}$/i.test(String(l.item || "")) ? String(l.item) : null;
      return { item, name: String(l.name).trim(), description: String(l.description || "").trim(), qty, rate, taxPct: clamp(l.taxPct, 100), amount: r2(qty * rate) };
    });
  const pct = clamp(discountPct, 100);
  const subTotal = r2(lines.reduce((s, l) => s + l.amount, 0));
  const discount = r2((subTotal * pct) / 100);
  const tax = r2(lines.reduce((s, l) => s + (l.amount * (1 - pct / 100) * l.taxPct) / 100, 0));
  // A manual round-off / correction, plus tax deducted (TDS, on the taxable value) or collected (TCS, on the billed value)
  const adjustment = r2(Math.min(1e9, Math.max(-1e9, Number(extra.adjustment) || 0)));
  const deductType = ["TDS", "TCS"].includes(extra.deductType) ? extra.deductType : "";
  const deductRate = deductType ? clamp(extra.deductRate, 100) : 0;
  const deductAmount = r2(((deductType === "TDS" ? subTotal - discount : subTotal - discount + tax) * deductRate) / 100);
  const total = r2(subTotal - discount + tax + adjustment + (deductType === "TDS" ? -deductAmount : deductAmount));
  return { lines, discountPct: pct, subTotal, discount, tax, adjustment, deductType, deductRate, deductAmount, total };
};
