import { createContext, useContext } from "react";

// Bulk-select mode: { active, ids:Set } — chips, cards and rows read it to show a tick state.
export const SelectionContext = createContext({ active: false, ids: new Set() });

export const canDeleteShoot = (shoot) => Boolean(shoot?._can?.delete);

// Plain helper (safe inside loops): class names for one shoot in the current mode.
export function selClass(sel, shoot) {
  if (!sel?.active) return "";
  const selected = sel.ids.has(String(shoot._id));
  const locked = !canDeleteShoot(shoot);
  return `is-selectable ${selected ? "is-selected" : ""} ${locked ? "is-locked" : ""}`;
}

export const useSelClass = (shoot) => selClass(useContext(SelectionContext), shoot);
export const useSelection = () => useContext(SelectionContext);
