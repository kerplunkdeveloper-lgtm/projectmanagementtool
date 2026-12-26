import React from "react";
import { LuChevronDown, LuX } from "react-icons/lu";
import Menu from "./Menu";

// Replaces the list heading of the side rail while rows are ticked
const BulkBar = ({ rows, chosen, setPicked, onActive, onDelete }) => (
  <header className="inv-bulk">
    <input type="checkbox" aria-label="Select all" checked={chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((r) => r._id) : [])} />
    <Menu button={<>Bulk Actions <LuChevronDown size={13} /></>}>
      {(close) => <>
        <button type="button" onClick={() => { close(); onActive(chosen, false); }}>Mark as Active</button>
        <button type="button" onClick={() => { close(); onActive(chosen, true); }}>Mark as Inactive</button>
        <button type="button" onClick={() => { close(); onDelete(chosen); }}>Delete</button>
      </>}
    </Menu>
    <span className="count"><b>{chosen.length}</b> Selected</span>
    <button type="button" className="inv-icon danger" onClick={() => setPicked([])} aria-label="Clear selection"><LuX size={17} /></button>
  </header>
);

export default BulkBar;
