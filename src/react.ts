"use client";

import { useEffect, useReducer, useState } from "react";
import { goodUntil, type Now, type Options } from "./index.js";

/** Return the current value. Pass the server's timestamp as at for hydration. */
export function useGoodUntil<T>(
  fn: (now: Now) => T,
  options: Options<T> = {},
): T {
  const [initial, setInitial] = useState(() => options.at);
  const [tick, refresh] = useReducer((n: number) => n + 1, 0);
  const at = initial ?? Date.now();
  const result = goodUntil(fn, { ...options, at });
  const deadline = result.until?.getTime();

  useEffect(() => {
    // Even a permanent server result can differ on a client whose clock is behind.
    if (initial !== undefined) {
      setInitial(undefined);
      return;
    }
    if (deadline === undefined) return;
    const remaining = deadline - Date.now();
    // A concurrent render can commit after the boundary. Yield to avoid
    // synchronous update loops for millisecond-resolution labels.
    const timer = setTimeout(
      refresh,
      Math.min(2147483647, Math.max(0, remaining)),
    );
    return () => clearTimeout(timer);
  }, [initial, deadline, tick]);
  return result.value;
}
