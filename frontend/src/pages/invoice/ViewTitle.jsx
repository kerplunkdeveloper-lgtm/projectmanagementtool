import React from "react";
import { LuChevronDown, LuChevronUp, LuStar } from "react-icons/lu";
import Menu from "./Menu";

// The list heading that doubles as a view switcher. The starred view is the one that opens first.
const ViewTitle = ({ views, current, favourite, onPick, onStar }) => (
  <Menu className="inv-title" button={(open) => <><span>{views[current][0]}</span>{open ? <LuChevronUp size={16} /> : <LuChevronDown size={16} />}</>}>
    {(close) => Object.entries(views).map(([key, [name]]) => (
      <div key={key} className="row">
        <button type="button" className="item" onClick={() => { onPick(key); close(); }}>{name}</button>
        <button type="button" className="inv-icon" onClick={() => onStar(key)} aria-label={`Open ${name} by default`} title="Open this view by default">
          <LuStar size={13} fill={favourite === key ? "#f59e0b" : "none"} color={favourite === key ? "#f59e0b" : "currentColor"} />
        </button>
      </div>
    ))}
  </Menu>
);

export default ViewTitle;
