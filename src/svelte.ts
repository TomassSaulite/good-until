import { readable, type Readable } from "svelte/store";
import { goodUntil, watch, type Options, type Now } from "./index.js";

/** A lazy store with one live clock shared by all subscribers. */
export function goodUntilStore<T>(
  fn: (now: Now) => T,
  options: Options<T> = {},
): Readable<T> {
  let hydrated = false;
  return readable<T>(undefined, (set) => {
    if (typeof window === "undefined") {
      set(goodUntil(fn, options).value);
      return;
    }
    if (hydrated || options.at === undefined) return watch(fn, set, options);

    // Hydrate with the server snapshot before switching to live time.
    const initial = goodUntil(fn, options).value;
    set(initial);
    let active = true,
      stop: (() => void) | undefined;
    queueMicrotask(() => {
      if (!active) return;
      hydrated = true;
      let first = true;
      stop = watch(
        fn,
        (value) => {
          if (!first || !(options.equals ?? Object.is)(initial, value))
            set(value);
          first = false;
        },
        options,
      );
      if (!active) stop();
    });
    return () => {
      active = false;
      stop?.();
    };
  });
}
