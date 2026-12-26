export const KINDS = {
  quotes: { title: "Quotes", one: "Quote", number: "Quote#", ref: "Reference#", date: "Quote Date", due: "Expiry Date", next: { Draft: [["Sent", "Mark as Sent"]], Sent: [["Accepted", "Mark as Accepted"], ["Declined", "Mark as Declined"]], Declined: [["Sent", "Reopen"]] } },
  invoices: { title: "Invoices", one: "Invoice", number: "Invoice#", ref: "Order Number", date: "Invoice Date", due: "Due Date", next: { Draft: [["Sent", "Mark as Sent"], ["Void", "Void"]], Sent: [["Void", "Void"]] } },
  challans: { title: "Delivery Challans", one: "Delivery Challan", number: "Challan#", ref: "Reference#", date: "Challan Date", due: "", next: { Draft: [["Open", "Mark as Open"]], Open: [["Delivered", "Mark as Delivered"], ["Returned", "Mark as Returned"]], Delivered: [["Returned", "Mark as Returned"]] } },
};

const expired = (q) => q.status === "Sent" && !!q.dueDate && q.dueDate < new Date().toLocaleDateString("en-CA");
// The views offered in the heading of each list
export const VIEWS = {
  challans: {
    all: ["All Delivery Challans", () => true], draft: ["Draft Challans", (c) => c.status === "Draft"], open: ["Open Challans", (c) => c.status === "Open"],
    delivered: ["Delivered Challans", (c) => c.status === "Delivered"], returned: ["Returned Challans", (c) => c.status === "Returned"],
    invoiced: ["Invoiced Challans", (c) => c.status === "Invoiced"],
  },
  quotes: {
    all: ["All Quotes", () => true], draft: ["Draft Quotes", (q) => q.status === "Draft"], sent: ["Sent Quotes", (q) => q.status === "Sent"],
    accepted: ["Accepted Quotes", (q) => q.status === "Accepted"], declined: ["Declined Quotes", (q) => q.status === "Declined"],
    invoiced: ["Invoiced Quotes", (q) => q.status === "Invoiced"], expired: ["Expired Quotes", expired],
  },
  invoices: {
    all: ["All Invoices", () => true], draft: ["Draft Invoices", (i) => i.status === "Draft"], sent: ["Sent Invoices", (i) => i.status === "Sent"],
    unpaid: ["Unpaid Invoices", (i) => i.status === "Sent" && i.balance > 0], overdue: ["Overdue Invoices", (i) => i.display === "Overdue"],
    partial: ["Partially Paid Invoices", (i) => i.status === "Sent" && i.paid > 0 && i.balance > 0], paid: ["Paid Invoices", (i) => i.display === "Paid"],
    void: ["Void Invoices", (i) => i.status === "Void"],
  },
};

export const PAYMENT_VIEWS = {
  all: ["All Received Payments", () => true], draft: ["Draft Payments", (p) => p.status === "Draft"],
  paid: ["Paid Payments", (p) => p.status === "Paid"], void: ["Void Payments", (p) => p.status === "Void"],
};
export const PAYMENT_MODES = ["Cash", "Bank Transfer", "UPI", "Cheque", "Card"];

export const CHALLAN_TYPES = ["Job Work", "Supply on Approval", "Supply of Liquid Gas", "Others"];
