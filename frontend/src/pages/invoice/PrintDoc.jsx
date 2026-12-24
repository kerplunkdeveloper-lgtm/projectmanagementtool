import React from "react";
import { invoiceApi, useLoad } from "./invoiceApi";
import DocSheet, { fromDoc, PrintStyle } from "./DocSheet";

export { PrintStyle };

// Printable page for quotes and credit notes, drawn with the account's invoice template.
// `title` is the big heading, `meta` the right-hand details, `footerRows` extra rows under the total, `badge` a red word such as VOID.
const PrintDoc = ({ doc, title, meta = [], footerRows = [], badge, amountLabel = "Total", showWords = true }) => {
  const { data } = useLoad(() => invoiceApi.meta(), []);
  const template = data?.data?.settings?.template;
  return <DocSheet d={fromDoc(doc, { title, meta, footerRows, badge, amountLabel, words: showWords ? undefined : null, template })} />;
};

export default PrintDoc;
