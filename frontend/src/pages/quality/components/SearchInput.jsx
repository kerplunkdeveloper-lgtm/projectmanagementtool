import { memo, useEffect, useState } from "react";

/**
 * Keeps keystrokes local so the page (and its table) only re-renders once the
 * user pauses typing. Remount with a new `key` to clear it from the outside.
 */
const SearchInput = memo(function SearchInput({ onSearch, placeholder, className, delay = 350 }) {
  const [value, setValue] = useState("");

  useEffect(() => {
    const t = setTimeout(() => onSearch(value.trim()), delay);
    return () => clearTimeout(t);
  }, [value, delay, onSearch]);

  return <input className={className} placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} />;
});

export default SearchInput;
