import { afterEach, beforeEach, test, expect, vi } from "vitest";
import { cacheHeaders, jsonResponse } from "../src/next.js";
import { redisCommand, setUntil } from "../src/redis.js";
import { goodUntil } from "../src/index.js";
beforeEach(() => vi.useFakeTimers({ now: 10000 }));
afterEach(() => vi.useRealTimers());
const result = { value: { open: true }, until: new Date(12999) };
test("private by default, explicit shared opt-in and JSON body", async () => {
  expect(cacheHeaders(result)["Cache-Control"]).toBe(
    "private, max-age=2, must-revalidate",
  );
  const response = jsonResponse(result, { shared: true, cap: 1 });
  expect(response.headers.get("cache-control")).toBe(
    "public, max-age=0, s-maxage=1, must-revalidate",
  );
  expect(await response.json()).toEqual(result.value);
});
test("subsecond and expired HTTP responses are uncacheable", () => {
  for (const delta of [-1, 0, 999])
    expect(
      cacheHeaders({ until: new Date(10000 + delta) })["Cache-Control"],
    ).toBe("no-store");
  expect(cacheHeaders({ until: null })["Cache-Control"]).toContain(
    "max-age=3600",
  );
});
test("serialization time counts against the deadline", () => {
  const slow = {
    toJSON() {
      vi.setSystemTime(13000);
      return true;
    },
  };
  expect(
    jsonResponse({ ...result, value: slow }).headers.get("cache-control"),
  ).toBe("no-store");
  vi.setSystemTime(10000);
  expect(redisCommand("k", { ...result, value: slow })).toEqual(["DEL", "k"]);
});
test("Redis expiration is absolute with millisecond precision", async () => {
  const client = { sendCommand: vi.fn(async (_args: string[]) => "OK") };
  expect(await setUntil(client, "k", result)).toBe(true);
  expect(client.sendCommand).toHaveBeenCalledWith([
    "SET",
    "k",
    '{"open":true}',
    "PXAT",
    "12999",
  ]);
  vi.setSystemTime(12999);
  expect(await setUntil(client, "k", result)).toBe(false);
  expect(client.sendCommand).toHaveBeenLastCalledWith(["DEL", "k"]);
});
test("caps, serialization and invalid inputs", () => {
  const fixed = goodUntil(() => 42);
  expect(redisCommand("k", fixed, { cap: 2, serialize: String })).toEqual([
    "SET",
    "k",
    "42",
    "PXAT",
    "12000",
  ]);
  expect(redisCommand("k", fixed, { cap: 0 })).toEqual(["DEL", "k"]);
  expect(() =>
    redisCommand(
      "k",
      goodUntil(() => undefined),
    ),
  ).toThrow();
  for (const cap of [Infinity, -1, NaN, 0.5]) {
    expect(() => redisCommand("k", fixed, { cap })).toThrow();
    expect(() => cacheHeaders(result, { cap })).toThrow();
  }
});
