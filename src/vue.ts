import {
  computed,
  onMounted,
  shallowRef,
  watchEffect,
  type ComputedRef,
} from "vue";
import { goodUntil, type Now, type Options } from "./index.js";

/** Call in setup(). The initial snapshot is also used during SSR. */
export function useGoodUntil<T>(
  fn: (now: Now) => T,
  options: Options<T> = {},
): ComputedRef<T> {
  let last = goodUntil(fn, options).value;
  const output = shallowRef({ value: last });
  onMounted(() => {
    const tick = shallowRef(0);
    watchEffect((cleanup) => {
      // Recollect dependencies on every wake, including newly selected branches.
      const revision = tick.value;
      const { value, until } = goodUntil(fn, { ...options, at: Date.now() });
      if (!(options.equals ?? Object.is)(last, value)) {
        last = value;
        output.value = { value };
      }
      if (!until) return;
      const timer = setTimeout(
        () => {
          tick.value = revision + 1;
        },
        Math.min(2147483647, Math.max(1, +until - Date.now())),
      );
      cleanup(() => clearTimeout(timer));
    });
  });
  return computed(() => output.value.value);
}
