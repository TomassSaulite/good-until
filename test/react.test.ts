// @vitest-environment jsdom
import { createElement as h, StrictMode, act } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { useGoodUntil } from "../src/react.js";
let root: Root, div: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ now: 1000 });
  div = document.createElement("div");
});
afterEach(() => {
  act(() => root.unmount());
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function Label({ end, at }: { end: number; at?: number }) {
  return useGoodUntil((now) => (now.isBefore(end) ? "open" : "closed"), { at });
}
test("inline callbacks, Strict Mode, prop changes and permanent results", () => {
  root = createRoot(div);
  const render = (end: number) =>
    act(() => {
      root.render(h(StrictMode, null, h(Label, { end })));
    });
  render(1500);
  expect(vi.getTimerCount()).toBe(1);
  render(2000);
  act(() => {
    vi.advanceTimersByTime(999);
  });
  expect(div.textContent).toBe("open");
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(div.textContent).toBe("closed");
  expect(vi.getTimerCount()).toBe(0);
  render(3000);
  expect(div.textContent).toBe("open");
  expect(vi.getTimerCount()).toBe(1);
});
test("hydrates with server time then uses the live clock", async () => {
  const node = h(Label, { at: 0, end: 500 });
  div.innerHTML = renderToString(node);
  expect(div.textContent).toBe("open");
  expect(vi.getTimerCount()).toBe(0);
  const onRecoverableError = vi.fn();
  await act(async () => {
    root = hydrateRoot(div, node, { onRecoverableError });
  });
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(div.textContent).toBe("closed");
});
test("object comparison skips equal answers and catches up after sleep", () => {
  const renders: number[] = [];
  function Counter() {
    const item = useGoodUntil(
      (n) => ({ v: Math.floor(n.since(0, "second") / 5) }),
      { equals: (a, b) => a.v === b.v },
    );
    renders.push(item.v);
    return String(item.v);
  }
  root = createRoot(div);
  act(() => {
    root.render(h(Counter));
  });
  act(() => {
    vi.advanceTimersByTime(3999);
  });
  expect(renders).toEqual([0]);
  act(() => {
    vi.setSystemTime(15000);
    vi.advanceTimersByTime(1);
  });
  expect(div.textContent).toBe("3");
});
test("splits a 30 day wait", () => {
  root = createRoot(div);
  const wait = 30 * 86400000;
  act(() => {
    root.render(h(Label, { end: 1000 + wait }));
  });
  act(() => {
    vi.advanceTimersByTime(2147483647);
  });
  expect(div.textContent).toBe("open");
  act(() => {
    vi.advanceTimersByTime(wait - 2147483647);
  });
  expect(div.textContent).toBe("closed");
});
