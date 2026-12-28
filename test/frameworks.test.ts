// @vitest-environment jsdom
import { beforeEach, afterEach, test, expect, vi } from "vitest";
import { createApp, ref, nextTick, h } from "vue";
import { useGoodUntil } from "../src/vue.js";
import { goodUntilStore } from "../src/svelte.js";
beforeEach(() => {
  vi.useFakeTimers({ now: 1000 });
});
afterEach(() => {
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

test("Vue changes reactive branches, reschedules and disposes on unmount", async () => {
  const end = ref(3000);
  const div = document.createElement("div");
  const app = createApp({
    setup() {
      const status = useGoodUntil((n) =>
        n.isBefore(2000) ? "early" : n.isBefore(end.value) ? "open" : "closed",
      );
      return () => h("span", status.value);
    },
  });
  app.mount(div);
  expect(div.textContent).toBe("early");
  vi.advanceTimersByTime(1000);
  await nextTick();
  expect(div.textContent).toBe("open");
  end.value = 2000;
  await nextTick();
  expect(div.textContent).toBe("closed");
  expect(vi.getTimerCount()).toBe(0);
  end.value = 5000;
  await nextTick();
  expect(vi.getTimerCount()).toBe(1);
  app.unmount();
});
test("Vue switches from server snapshot to live time", async () => {
  const div = document.createElement("div");
  const app = createApp({
    setup() {
      const value = useGoodUntil((n) => n.since(0, "second"), { at: 0 });
      return () => String(value.value);
    },
  });
  app.mount(div);
  expect(div.textContent).toBe("0");
  await nextTick();
  expect(div.textContent).toBe("1");
  app.unmount();
});
test("Svelte shares a timer, stops after last subscriber and restarts fresh", () => {
  const store = goodUntilStore((n) => n.since(0, "second"));
  const first = vi.fn(),
    second = vi.fn();
  expect(vi.getTimerCount()).toBe(0);
  const a = store.subscribe(first),
    b = store.subscribe(second);
  expect(vi.getTimerCount()).toBe(1);
  a();
  vi.advanceTimersByTime(1000);
  expect(first.mock.calls).toEqual([[1]]);
  expect(second.mock.calls).toEqual([[1], [2]]);
  b();
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(1000);
  store.subscribe(first)();
  expect(first).toHaveBeenLastCalledWith(3);
});
test("Svelte hydration and immediate unsubscribe", async () => {
  const store = goodUntilStore((n) => n.since(0, "second"), { at: 0 });
  const values = vi.fn();
  store.subscribe(values)();
  await Promise.resolve();
  expect(vi.getTimerCount()).toBe(0);
  const stop = store.subscribe(values);
  await Promise.resolve();
  expect(values.mock.calls).toEqual([[0], [0], [1]]);
  stop();
});
