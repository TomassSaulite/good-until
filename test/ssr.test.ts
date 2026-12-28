import { test, expect, vi } from "vitest";
import { get } from "svelte/store";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { useGoodUntil } from "../src/vue.js";
import { goodUntilStore } from "../src/svelte.js";
test("server output uses at without timers", async () => {
  const timer = vi.spyOn(globalThis, "setTimeout");
  try {
    const app = createSSRApp({
      setup() {
        const label = useGoodUntil((n) => n.since(0, "second"), { at: 3000 });
        return () => h("b", label.value);
      },
    });
    expect(await renderToString(app)).toBe("<b>3</b>");
    expect(get(goodUntilStore((n) => n.since(0, "second"), { at: 3000 }))).toBe(
      3,
    );
    expect(timer).not.toHaveBeenCalled();
  } finally {
    timer.mockRestore();
  }
});
