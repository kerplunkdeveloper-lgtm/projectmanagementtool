import React, { useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiDownload, FiUpload, FiFileText } from "react-icons/fi";
import { GhostBtn } from "../seo/seoUi";
import { btnCls } from "./resourceUi";
import { resourceApi, apiError } from "./resourceApi";

const HEADINGS = "Category,Resource Name,Quantity,Unit,Required By,Priority,Request Type,Justification,Specifications,Estimated Unit Price,Reference Link,Remarks";

const save = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Export follows the screen's scope and filters. Import raises the rows as your own new requests.
const ImportExport = ({ params, onImported }) => {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  const exportFile = async () => {
    setBusy(true);
    try {
      save(await resourceApi.exportCsv(params), `resource-requests-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch {
      toast.error("Export failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { toast.error("Save the file as CSV and choose it again"); return; }
    setBusy(true);
    try {
      // The same file gives the same key, so choosing it twice does not duplicate the requests
      const r = await resourceApi.importCsv(await file.text(), `import-${file.name}-${file.size}-${file.lastModified}`);
      toast.success(r.created ? `${r.created} request(s) imported` : "This file was already imported");
      onImported();
    } catch (err) {
      toast.error(apiError(err), { duration: 8000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <GhostBtn className={btnCls} type="button" onClick={() => save(new Blob(["\uFEFF" + HEADINGS + "\r\n"], { type: "text/csv" }), "resource-import-template.csv")}>
        <FiFileText className="inline mr-1" />Template
      </GhostBtn>
      <GhostBtn className={btnCls} type="button" disabled={busy} onClick={() => input.current.click()}>
        <FiUpload className="inline mr-1" />Import
      </GhostBtn>
      <GhostBtn className={btnCls} type="button" disabled={busy} onClick={exportFile}>
        <FiDownload className="inline mr-1" />Export
      </GhostBtn>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={importFile} />
    </div>
  );
};

export default ImportExport;
