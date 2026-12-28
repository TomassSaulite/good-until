import { test, expect } from "vitest";
import { goodUntil, type Now } from "../src/index.js";

test("2,000 generated programs match every millisecond of an independent clock", () => {
  let seed = 42;
  const rand = (n: number) =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
  for (let i = 0; i < 2000; i++) {
    const rules = Array.from({ length: 8 }, () => ({
      a: rand(81),
      b: rand(81),
      op: rand(5),
      value: rand(3),
    }));
    const program = (clock: Now | number) =>
      (typeof clock === "number" ? clock >= 81 : !clock.isBefore(81))
        ? 0
        : (rules.find(({ a, b, op }) =>
            typeof clock === "number"
              ? [
                  clock < a,
                  clock > a,
                  clock >= a && clock < b,
                  clock >= a,
                  clock <= a,
                ][op]
              : [
                  () => clock.isBefore(a),
                  () => clock.isAfter(a),
                  () => clock.isBetween(a, b),
                  () => clock.since(a, "second") >= 0,
                  () => clock.until(a, "second") >= 0,
                ][op](),
          )?.value ?? 0);
    let change: number | null = null;
    for (let at = 81; at >= 0; at--) {
      const expected = program(at);
      if (expected !== program(at + 1)) change = at + 1;
      const result = goodUntil(program, { at });
      const early = goodUntil(program, { at, maxSkips: 0 }).until;
      if (
        result.value !== expected ||
        (result.until?.getTime() ?? null) !== change ||
        (change !== null && (!early || +early > change))
      ) {
        expect.fail(JSON.stringify({ i, at, rules, result, change, early }));
      }
    }
  }
});
