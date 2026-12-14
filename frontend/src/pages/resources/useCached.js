import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { apiError } from "./resourceApi";

// Last answer per screen and filter, so coming back to a tab shows data at once while it refreshes
const cache = new Map();

// `loading` is true while what is shown may be out of date
export const useCached = (name, fetcher, params, { version = 0, delay = 0 } = {}) => {
  // The token keeps one login's data from being shown to another
  const key = `${localStorage.getItem("token")}|${name}|${JSON.stringify(params)}`;
  const [state, setState] = useState({ key: "", version: -1, data: null });
  const call = useRef(fetcher);
  useEffect(() => { call.current = fetcher; });

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      call.current()
        .then((data) => {
          if (!live) return;
          if (cache.size > 40) cache.delete(cache.keys().next().value);
          cache.set(key, data);
          setState({ key, version, data });
        })
        .catch((e) => {
          if (!live) return;
          toast.error(apiError(e));
          setState((s) => ({ ...s, key, version }));
        });
    }, delay);
    return () => { live = false; clearTimeout(t); };
  }, [key, version, delay]);

  const fresh = state.key === key && state.version === version;
  const data = (state.key === key ? state.data : cache.get(key)) || state.data;
  return { data, loading: !fresh };
};
