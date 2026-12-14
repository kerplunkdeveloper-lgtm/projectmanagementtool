import React from "react";
import { inputCls } from "./resourceUi";

// Picks one month, and which date of the request that month applies to
const MonthFilter = ({ month, dateField, onChange }) => (
  <div className="flex items-center gap-1">
    <select aria-label="Date to filter by" className={`${inputCls} !w-auto`} value={dateField} onChange={(e) => onChange({ dateField: e.target.value })}>
      <option value="createdAt">Entry date</option>
      <option value="requiredBy">Required by</option>
      <option value="expectedDeliveryDate">Delivery date</option>
    </select>
    <input aria-label="Month" type="month" className={`${inputCls} !w-auto`} value={month} onChange={(e) => onChange({ month: e.target.value })} />
  </div>
);

export default MonthFilter;
