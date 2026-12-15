// Help for the Assets Request page. Each person sees the steps their own access allows.
// `where` is the exact tab or button name on screen.

const WHO = [
  ["Employee", "Raises requests, follows their progress, confirms delivery and reports problems with their own assets."],
  ["Department Manager", "Also reviews the team's requests: approve, reject or ask for more information."],
  ["Operations Manager", "Follows every request and watches for delays from the home page. Cannot approve spending unless named as a finance approver."],
  ["HR", "Can view all requests and the Asset Register. No approval rights."],
  ["Finance / Accounts", "Views all requests, records invoices and payments, and uses Fund Planning, Subscriptions and Reports."],
  ["Admin (Managing Partner)", "Does everything: quotations, spending approval, purchase, assets, budgets and settings."],
];

const everyone = [
  {
    title: "Raise a request", where: "Raise a Request (top right)",
    text: "Fill in the form and submit. One request is for one item.",
    points: ["Choose the category and type (new, replacement, repair, upgrade)", "Give the item name, quantity and the date you need it by", "Pick a priority and explain why you need it", "Add an estimated price or a product link if you know it"],
    tip: "For a replacement, repair or upgrade, you can pick the asset you already have.",
  },
  {
    title: "Follow its progress", where: "My Requests",
    text: "Open a request to see the progress bar: Submitted → Manager review → Costing & approval → Purchase → Delivery → Closed. The Activity list shows who did what and when.",
  },
  {
    title: "Answer, edit or cancel", where: "Open the request",
    text: "What you can change depends on how far the request has gone.",
    points: ["Delete: only while the status is Submitted", "Edit: while Submitted or Additional Information Required", "Send reply: when someone asks for more information", "Cancel request: until purchasing starts"],
  },
  {
    title: "Confirm delivery", where: "Open the request → Confirm what you received",
    text: "When the item reaches you, tick what you checked and press Acknowledge receipt. If it does not match what you asked for, write it in the comments.",
  },
];

const manager = {
  title: "Review your team's requests (department managers)", where: "Approvals",
  text: "The Approvals tab appears when something is waiting for you. Open a request and choose one action.",
  points: ["Approve requirement (you can lower the quantity, with a reason)", "Reject, Request information, Place on hold or Suggest alternative"],
  tip: "You get a reminder if a request waits more than 2 days. You cannot approve your own request unless settings allow it.",
};

const myAssets = {
  title: "Look after your assets", where: "My Assets",
  text: "Everything allocated to you is listed here.",
  points: ["Open a new allocation and press “I have received this asset”", "Something broken? Type the problem and press Report issue"],
};

const overview = {
  title: "See every request", where: "All Requests",
  text: "Cards at the top show counts. Below them are the request pipeline (table or board) and, where your access allows, the money needed month by month. Click any request to open it.",
};

const admin = [
  { title: "First-time setup", where: "Settings", text: "Do this once before the team starts using the module.", points: ["Department managers: who reviews each department (press Save changes)", "Finance approvers and their limits", "Extra categories and the monthly budget"] },
  { title: "Check stock before buying", where: "Open the approved request", text: "If a free asset can serve the request, press Allocate this. Nothing is purchased. This works for single-quantity requests." },
  { title: "Add quotations", where: "Open the request → + Add quotation", text: "Record one or more vendor prices, pick one, set the expected payment date and press Send for financial approval." },
  { title: "Approve the spending", where: "Approvals", text: "Choose Approve purchase, Ask revised quotation, Defer or Reject. The box shows the budget and what is already committed that month." },
  { title: "Buy and receive", where: "Open the request → Purchase, delivery and payment", text: "Follow the steps in order.", points: ["Schedule purchase (instalments are optional)", "Mark as ordered", "Save delivery (part deliveries are fine)", "Save invoice and Save payment", "Close request, after the employee acknowledges"] },
  { title: "Keep the Asset Register", where: "Asset Register", text: "After delivery, use Add to register on the request (skip consumables), or + Add asset for older items. Open an asset to allocate, transfer, return or retire it, and to record repair costs." },
];

const payments = { title: "Record invoices and payments", where: "Open the request → Purchase, delivery and payment", text: "Once spending is approved, use Save invoice and Save payment. The outstanding amount updates by itself." };

const money = [
  { title: "Plan the funds", where: "Fund Planning", text: "See what has to be paid each month, compared with budgets, and export it. Admin can also set budgets and move purchases to a later month (preview first)." },
  { title: "Track subscriptions", where: "Subscriptions", text: "Software renewals with amount, date and owner. Use Record payment when one is paid. Admin adds and edits them.", tip: "Never type passwords or card details anywhere." },
];

const reports = { title: "Run reports", where: "Reports", text: "Choose a report and the months, then press Excel (CSV) to download it." };
const ops = { title: "Daily review (Operations Manager)", where: "Home page → Resource Requests Review", text: "Check urgent, overdue, delayed and repair items, open each one that needs follow-up, then press Mark reviewed today." };

export const resourceGuide = ({ admin: isAdmin, seeAll, funds, reports: canReport }) => ({
  title: "Assets Request",
  icon: "layers",
  summary: "Ask for equipment, software or supplies, and follow each request from approval to delivery. The steps below match your access.",
  who: WHO,
  steps: [
    ...everyone,
    !isAdmin && myAssets,
    seeAll && overview,
    manager,
    ...(isAdmin ? admin : []),
    !isAdmin && funds && payments,
    ...(funds ? money : []),
    canReport && reports,
    seeAll && !funds && canReport && ops,
  ].filter(Boolean),
  tips: ["Notifications open the related request or asset directly.", "You see only the tabs your role allows.", "A dash means nothing was recorded. It does not mean zero."],
  terms: [
    ["Costing Pending", "The requirement is approved. Price and quotation are being collected."],
    ["Awaiting Financial Approval", "Waiting for the spending to be approved."],
    ["Committed", "Approved money that is not yet paid."],
    ["Likely", "Estimated money for requests still waiting for approval."],
  ],
  faq: [
    ["Why is my request not moving?", "Open it and check the status and Activity. If it says Additional Information Required, send a reply."],
    ["Can I change a request after approval?", "No. Cancel it if purchasing has not started, and raise a new one."],
    ["Why don't I see the Approvals tab?", "It shows only when you can approve or something is waiting for you."],
  ],
});
