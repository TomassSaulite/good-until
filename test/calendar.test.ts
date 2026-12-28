import { test, expect } from "vitest";
import { goodUntil } from "../src/index.js";
test("Riga short and long days", () => {
  for (const [stamp, hours] of [
    ["2026-03-28T22:00Z", 23],
    ["2026-10-24T21:00Z", 25],
  ] as const) {
    const at = Date.parse(stamp);
    expect(+goodUntil((n) => n.date("Europe/Riga"), { at }).until!).toBe(
      at + hours * 3600000,
    );
  }
  expect(
    goodUntil((n) => n.hour("Asia/Kathmandu"), { at: Date.UTC(2026, 0, 1) })
      .until,
  ).toEqual(new Date(Date.UTC(2026, 0, 1, 0, 15)));
});
test("all runtime zones at transitions in 2026", () => {
  let count = 0;
  const zones = Intl.supportedValuesOf("timeZone");
  for (const zone of zones) {
    const fmt = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    });
    const off = new Intl.DateTimeFormat("en", {
      timeZone: zone,
      timeZoneName: "shortOffset",
      hour: "numeric",
    });
    const offset = (t: number) => off.format(t).split("GMT").pop();
    function check(at: number) {
      const parts = Object.fromEntries(
        fmt.formatToParts(at).map((p) => [p.type, p.value]),
      );
      const date = [parts.year, parts.month, parts.day].join("-");
      const actual = goodUntil(
        (n) => [n.date(zone), n.hour(zone), n.weekday(zone)].join("/"),
        { at },
      );
      expect(actual.value).toBe(
        [date, +parts.hour, new Date(date).getUTCDay()].join("/"),
      );
      const end = +actual.until!;
      expect(end).toBeGreaterThan(at);
      expect(fmt.format(end - 1)).toBe(fmt.format(at));
      expect(fmt.format(end)).not.toBe(fmt.format(at));
    }
    const step = 43200000,
      start = Date.UTC(2026, 0, 1);
    check(start);
    let prev = offset(start);
    for (let t = start + step; t <= Date.UTC(2027, 0, 1); t += step) {
      const current = offset(t);
      if (prev === current) continue;
      let a = t - step,
        b = t;
      while (b - a > 1) {
        const mid = Math.floor((a + b) / 2);
        if (offset(mid) === prev) a = mid;
        else b = mid;
      }
      check(a);
      check(b);
      count++;
      prev = current;
    }
  }
  console.log(zones.length, "zones,", count, "transitions");
  expect(count).toBeGreaterThan(0);
}, 120000);
