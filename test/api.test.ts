import { test, expect, vi, afterEach } from "vitest";
import { goodUntil, watch, maxAge } from "../src/index.js";
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
test("edges and floors", () => {
  const at = 1000;
  expect(goodUntil((n) => n.isAfter(new Date(at)), { at })).toEqual({
    value: false,
    until: new Date(1001),
  });
  expect(goodUntil((n) => n.isBetween(at, 2000), { at })).toEqual({
    value: true,
    until: new Date(2000),
  });
  expect(goodUntil((n) => n.until(2000, "seconds"), { at })).toEqual({
    value: 1,
    until: new Date(1001),
  });
  expect(goodUntil((n) => n.since(1001, "second"), { at })).toEqual({
    value: -1,
    until: new Date(1001),
  });
  expect(() => goodUntil(async () => 1)).toThrow();
  expect(() => goodUntil((n) => n.hour(undefined!))).toThrow();
  expect(() => goodUntil((n) => n.isBefore(NaN))).toThrow();
});
test("skip budget and object equality", () => {
  const fn = vi.fn((n: any) => ({ v: n.since(0, "millisecond") >= 110 }));
  expect(goodUntil(fn, { at: 0, equals: (a, b) => a.v === b.v }).until).toEqual(
    new Date(101),
  );
  expect(fn).toHaveBeenCalledTimes(101);
  expect(goodUntil(fn, { at: 0 }).until).toEqual(new Date(1));
});
test("cache seconds", () => {
  expect(maxAge({ until: new Date(2999) }, { at: 1000 })).toBe(1);
  expect(maxAge({ until: new Date(1) }, { at: 1000 })).toBe(0);
  expect(maxAge({ until: null }, { cap: 600 })).toBe(600);
});
test("30 days and cancellation", () => {
  vi.useFakeTimers({ now: 0 });
  const end = 30 * 86400000,
    cb = vi.fn();
  const stop = watch((n) => n.isBefore(end), cb);
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(end - 1);
  expect(cb.mock.calls).toEqual([[true]]);
  vi.advanceTimersByTime(1);
  expect(cb.mock.calls).toEqual([[true], [false]]);
  stop();
  const cancel = watch((n) => n.since(0, "second"), cb);
  cancel();
  expect(vi.getTimerCount()).toBe(0);
});
test("wake after sleep or clock rollback", () => {
  vi.useFakeTimers({ now: 1000 });
  const cb = vi.fn();
  const stop = watch((n) => n.since(0, "second"), cb);
  vi.setSystemTime(9000);
  vi.advanceTimersByTime(1000);
  vi.setSystemTime(100);
  vi.advanceTimersByTime(1000);
  expect(cb.mock.calls).toEqual([[1], [10], [1]]);
  stop();
});
test("development warning", () => {
  vi.stubEnv("NODE_ENV", "development");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  goodUntil(() => Date.now());
  goodUntil(() => new Date());
  expect(warn).toHaveBeenCalledTimes(2);
});
