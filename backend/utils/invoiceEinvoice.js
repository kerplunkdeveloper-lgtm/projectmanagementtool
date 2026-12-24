// Builds the JSON files for the government e-invoice portal (IRP) and the e-way bill portal from an issued invoice.
// This prepares and checks the data only. Nothing is sent to the government from here: upload the file on the portal,
// then save the IRN / e-way bill number it gives back on the invoice.
const { findState, checkGstin } = require("./indiaStates");

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const dmy = (d) => { const x = new Date(d); return `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear()}`; };
const UQC = { nos: "NOS", pcs: "PCS", kg: "KGS", ltr: "LTR", mtr: "MTR", box: "BOX", set: "SET", hrs: "OTH", days: "OTH", months: "OTH" };
const isService = (hsn) => String(hsn || "").startsWith("99");
const stateOf = (name) => findState(name);

exports.UQC = UQC;
exports.isService = isService;

exports.buildEinvoice = (inv) => {
  const errors = [];
  const sup = inv.supplier || {};
  const ci = inv.customerInfo || {};
  const bill = ci.billing || {};
  const export_ = inv.gstTreatment === "Overseas";

  if (inv.status !== "Sent") errors.push("Issue the invoice first. Only an issued invoice can be registered.");
  if (inv.eInvoice?.irn && !inv.eInvoice.cancelledAt) errors.push("This invoice already has an IRN.");
  if (!checkGstin(sup.gstin).ok || !sup.gstin) errors.push("Your business GSTIN is missing or not valid (Business Settings).");
  if (!export_) {
    if (!ci.gstin || !checkGstin(ci.gstin).ok) errors.push("E-invoice is for registered (B2B) customers. This customer has no valid GSTIN.");
    if (inv.supplyKind === "none") errors.push("This invoice has no GST on it, so it cannot be an e-invoice.");
  }
  if (!/^[A-Z1-9][A-Z0-9/-]{0,15}$/.test(inv.number || "")) errors.push(`Invoice number "${inv.number}" must be up to 16 characters with capital letters, digits, / or - (and not start with 0). Change the prefix in Settings.`);
  const supState = stateOf(sup.state);
  if (!supState) errors.push("Your business state is missing.");
  if (!/^\d{6}$/.test(sup.pincode || "")) errors.push("Your business PIN code must be 6 digits.");
  if (!(sup.address || "").trim()) errors.push("Your business address is missing.");
  if ((sup.city || "").trim().length < 3) errors.push("Your business city/place must be at least 3 characters.");
  if ((sup.businessName || "").trim().length < 3) errors.push("Your business name must be at least 3 characters.");
  const buyState = export_ ? { code: "96" } : stateOf(bill.state || inv.placeOfSupply);
  const pos = export_ ? { code: "96" } : stateOf(inv.placeOfSupply);
  if (!buyState) errors.push("The customer's billing state is missing.");
  if (!pos) errors.push("Place of supply is missing.");
  if (!export_ && !/^\d{6}$/.test(bill.pincode || "")) errors.push("The customer's billing PIN code must be 6 digits.");
  if (!export_ && !(bill.line1 || "").trim()) errors.push("The customer's billing address is missing.");
  if (!export_ && (bill.city || "").trim().length < 3) errors.push("The customer's billing city must be at least 3 characters.");
  if ((inv.customerName || "").trim().length < 3) errors.push("The customer name must be at least 3 characters.");

  const items = (inv.lines || []).map((l, i) => {
    const hsn = String(l.hsnSac || "");
    if (!/^\d{4}$|^\d{6}$|^\d{8}$/.test(hsn)) errors.push(`Line ${i + 1} (${l.name}): HSN/SAC must be 4, 6 or 8 digits.`);
    const gross = r2(l.gross ?? l.quantity * l.rate);
    const taxable = r2(l.taxable);
    const tax = { cgst: r2(l.cgst), sgst: r2(l.sgst), igst: r2(l.igst) };
    return {
      SlNo: String(i + 1), PrdDesc: String(l.name).slice(0, 300), IsServc: isService(hsn) ? "Y" : "N", HsnCd: hsn,
      Qty: Number(l.quantity), Unit: UQC[String(l.unit || "").toLowerCase()] || "OTH", UnitPrice: Number(l.rate),
      TotAmt: gross, Discount: r2(gross - taxable), AssAmt: taxable, GstRt: Number(l.taxRate) || 0,
      IgstAmt: tax.igst, CgstAmt: tax.cgst, SgstAmt: tax.sgst, TotItemVal: r2(taxable + tax.cgst + tax.sgst + tax.igst),
    };
  });
  if (!items.length) errors.push("The invoice has no line items.");

  const t = inv.totals || {};
  const adj = r2(t.adjustment || 0);
  const val = {
    AssVal: r2(t.taxable), CgstVal: r2(t.cgst), SgstVal: r2(t.sgst), IgstVal: r2(t.igst),
    Disc: adj < 0 ? r2(-adj) : 0, OthChrg: r2((t.shipping || 0) + (adj > 0 ? adj : 0)), RndOffAmt: r2(t.roundOff), TotInvVal: r2(t.total),
  };
  const check = r2(val.AssVal + val.CgstVal + val.SgstVal + val.IgstVal - val.Disc + val.OthChrg + val.RndOffAmt);
  if (Math.abs(check - val.TotInvVal) > 0.05) errors.push(`The invoice totals do not add up for the portal (${check} vs ${val.TotInvVal}).`);

  const payload = {
    Version: "1.1",
    TranDtls: { TaxSch: "GST", SupTyp: export_ ? "EXPWOP" : "B2B", RegRev: "N", IgstOnIntra: "N" },
    DocDtls: { Typ: "INV", No: inv.number, Dt: dmy(inv.date) },
    SellerDtls: { Gstin: sup.gstin, LglNm: sup.businessName, Addr1: (sup.address || "").slice(0, 100), Loc: sup.city, Pin: Number(sup.pincode) || 0, Stcd: supState?.code },
    BuyerDtls: export_
      ? { Gstin: "URP", LglNm: inv.customerName, Pos: "96", Addr1: (bill.line1 || "Overseas").slice(0, 100), Loc: bill.city || "Overseas", Pin: 999999, Stcd: "96" }
      : { Gstin: ci.gstin, LglNm: inv.customerName, Pos: pos?.code, Addr1: (bill.line1 || "").slice(0, 100), Loc: bill.city, Pin: Number(bill.pincode) || 0, Stcd: buyState?.code },
    ItemList: items,
    ValDtls: val,
  };
  return { ok: errors.length === 0, errors, payload: [payload] };
};

const VEHICLE = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;
exports.buildEway = (inv, t = {}) => {
  const errors = [];
  const warnings = [];
  const sup = inv.supplier || {};
  const ci = inv.customerInfo || {};
  const ship = (ci.shipping && ci.shipping.line1 ? ci.shipping : ci.billing) || {};
  if (inv.status !== "Sent") errors.push("Issue the invoice first.");
  if (inv.eWayBill?.number && !inv.eWayBill.cancelledAt) errors.push("This invoice already has an e-way bill.");
  const goods = (inv.lines || []).filter((l) => !isService(l.hsnSac));
  if (!goods.length) errors.push("An e-way bill is for movement of goods. This invoice has only services.");
  if (!checkGstin(sup.gstin).ok || !sup.gstin) errors.push("Your business GSTIN is missing or not valid.");
  const fromState = findState(sup.state);
  const toState = findState(ship.state || inv.placeOfSupply);
  if (!fromState) errors.push("Your business state is missing.");
  if (!toState) errors.push("The delivery state is missing.");
  if (!/^\d{6}$/.test(sup.pincode || "")) errors.push("Your business PIN code must be 6 digits.");
  if (!/^\d{6}$/.test(ship.pincode || "")) errors.push("The delivery PIN code must be 6 digits.");
  const mode = { Road: 1, Rail: 2, Air: 3, Ship: 4 }[t.mode || "Road"];
  if (!mode) errors.push("Choose the transport mode.");
  const distance = Number(t.distanceKm);
  if (!Number.isFinite(distance) || distance < 0 || distance > 4000) errors.push("Distance must be between 0 and 4000 km.");
  const vehicle = String(t.vehicleNo || "").toUpperCase().replace(/[\s-]/g, "");
  if (mode === 1 && !vehicle && !t.transporterId) errors.push("Enter the vehicle number, or the transporter's GSTIN.");
  if (vehicle && !VEHICLE.test(vehicle)) errors.push("Vehicle number format is not valid (for example TN09AB1234).");
  if (t.transporterId && !checkGstin(t.transporterId).ok) errors.push("Transporter GSTIN is not valid.");
  if ((inv.totals?.total || 0) < 50000) warnings.push("An e-way bill is needed only when the consignment value is more than Rs 50,000 (rules differ by state and goods).");

  const t2 = inv.totals || {};
  const payload = {
    version: "1.0.0621",
    billLists: [{
      userGstin: sup.gstin, supplyType: "O", subSupplyType: 1, docType: "INV", docNo: inv.number, docDate: dmy(inv.date),
      fromGstin: sup.gstin, fromTrdName: sup.businessName, fromAddr1: (sup.address || "").slice(0, 120), fromPlace: sup.city, fromPincode: Number(sup.pincode) || 0, fromStateCode: Number(fromState?.code) || 0, actFromStateCode: Number(fromState?.code) || 0,
      toGstin: ci.gstin || "URP", toTrdName: inv.customerName, toAddr1: (ship.line1 || "").slice(0, 120), toPlace: ship.city, toPincode: Number(ship.pincode) || 0, toStateCode: Number(findState(inv.placeOfSupply)?.code) || 0, actToStateCode: Number(toState?.code) || 0,
      totalValue: r2(t2.taxable), cgstValue: r2(t2.cgst), sgstValue: r2(t2.sgst), igstValue: r2(t2.igst), cessValue: 0, totInvValue: r2(t2.total),
      transporterId: t.transporterId || "", transporterName: t.transporterName || "", transDocNo: t.docNo || "", transMode: String(mode || 1), transDistance: String(Math.round(distance) || 0), vehicleNo: vehicle, vehicleType: "R",
      itemList: goods.map((l) => ({
        productName: String(l.name).slice(0, 100), productDesc: String(l.description || l.name).slice(0, 100), hsnCode: Number(l.hsnSac) || 0, quantity: Number(l.quantity), qtyUnit: UQC[String(l.unit || "").toLowerCase()] || "OTH",
        taxableAmount: r2(l.taxable), sgstRate: r2(l.sgst ? l.taxRate / 2 : 0), cgstRate: r2(l.cgst ? l.taxRate / 2 : 0), igstRate: l.igst ? Number(l.taxRate) : 0, cessRate: 0,
      })),
    }],
  };
  return { ok: errors.length === 0, errors, warnings, payload };
};
