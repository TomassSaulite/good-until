export type Time = number | Date;
const sizes = {
  millisecond: 1,
  second: 1000,
  minute: 60000,
  hour: 3600000,
  day: 86400000,
  week: 604800000,
};
export type Unit = keyof typeof sizes | `${keyof typeof sizes}s`;
export interface Now {
  isBefore(time: Time): boolean;
  isAfter(time: Time): boolean;
  isBetween(start: Time, end: Time): boolean;
  since(time: Time, unit: Unit): number;
  until(time: Time, unit: Unit): number;
  date(timeZone: string): string;
  hour(timeZone: string): number;
  weekday(timeZone: string): number;
}
export interface Options<T> {
  at?: Time;
  maxSkips?: number;
  equals?: (a: T, b: T) => boolean;
}
export interface Result<T> {
  value: T;
  until: Date | null;
}
const limit = 8640000000000000;
function ms(t: Time) {
  const n = typeof t === "number" ? t : Date.prototype.getTime.call(t);
  if (!Number.isInteger(n) || Math.abs(n) > limit)
    throw new RangeError("Expected a valid Date or integer epoch milliseconds");
  return n;
}
const zones = new Map<string, Intl.DateTimeFormat>();
function offsetReader(zone: string) {
  if (typeof zone !== "string" || !zone)
    throw new TypeError("timeZone is required");
  let fmt = zones.get(zone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "longOffset",
      hour: "numeric",
    });
    if (zones.size >= 512) zones.clear();
    zones.set(zone, fmt);
  }
  return (t: number) => {
    const name = fmt
      .formatToParts(t)
      .find((p) => p.type === "timeZoneName")!.value;
    if (name === "GMT") return 0;
    const m = /^GMT([+-])(\d+):(\d+)(?::(\d+))?$/.exec(name);
    if (!m) throw new RangeError("Unsupported Intl offset " + name);
    return (
      (m[1] === "-" ? -1 : 1) *
      (+m[2] * 3600 + +m[3] * 60 + Number(m[4] ?? 0)) *
      1000
    );
  };
}
function clock(t: number, record: (n: number) => void): Now {
  function calendar(zone: string, size: number) {
    const offset = offsetReader(zone),
      base = offset(t),
      local = t + base;
    const next = (Math.floor(local / size) + 1) * size - base;
    // A transition can precede the next local boundary, even at midnight.
    let lo = t,
      hi = Math.min(next, limit);
    if (offset(hi) !== base) {
      while (hi - lo > 1) {
        const mid = lo + Math.floor((hi - lo) / 2);
        if (offset(mid) === base) lo = mid;
        else hi = mid;
      }
      record(hi);
    } else record(next);
    const date = new Date(local);
    if (!Number.isFinite(+date))
      throw new RangeError("Local date out of range");
    return date;
  }
  function elapsed(time: Time, unit: Unit, direction: number) {
    const size = sizes[unit.replace(/s$/, "") as keyof typeof sizes];
    if (typeof size !== "number") throw new RangeError("Unknown unit");
    const diff = (t - ms(time)) * direction;
    if (!Number.isSafeInteger(diff)) throw new RangeError("Interval too large");
    const remainder = ((diff % size) + size) % size;
    record(t + (direction === 1 ? size - remainder : remainder + 1));
    return Math.floor(diff / size);
  }
  const before = (time: Time) => {
    const a = ms(time);
    if (t < a) record(a);
    return t < a;
  };
  return {
    isBefore: before,
    isAfter(time) {
      const a = ms(time);
      if (t <= a) record(a + 1);
      return t > a;
    },
    isBetween: (start, end) => !before(start) && before(end),
    since: (time, u) => elapsed(time, u, 1),
    until: (time, u) => elapsed(time, u, -1),
    date: (z) => calendar(z, sizes.day).toISOString().split("T")[0],
    hour: (z) => calendar(z, sizes.hour).getUTCHours(),
    weekday: (z) => calendar(z, sizes.day).getUTCDay(),
  };
}
const warned = new WeakSet<Function>();
export function goodUntil<T>(
  fn: (now: Now) => T,
  { at = Date.now(), maxSkips = 100, equals = Object.is }: Options<T> = {},
): Result<T> {
  if (!Number.isSafeInteger(maxSkips) || maxSkips < 0)
    throw new RangeError("Invalid maxSkips");
  const env = (globalThis as { process?: { env?: { NODE_ENV?: string } } })
    .process?.env?.NODE_ENV;
  if (env === "development" && !warned.has(fn)) {
    warned.add(fn);
    if (
      /\bDate\s*\.\s*now\s*\(|\bnew\s+Date\s*\(\s*\)/.test(
        Function.prototype.toString.call(fn),
      )
    )
      console.warn(
        "good-until: real clock access inside callback can invalidate the deadline",
      );
  }
  let t = ms(at),
    value!: T;
  for (let i = 0; ; i++) {
    let next = Infinity;
    const current = fn(
      clock(t, (n) => {
        if (n <= limit) next = Math.min(next, n);
      }),
    );
    if (typeof (current as any)?.then === "function")
      throw new TypeError("Expected a synchronous callback");
    if (i === 0) value = current;
    else if (!equals(value, current)) return { value, until: new Date(t) };
    if (next === Infinity) return { value, until: null };
    if (i === maxSkips) return { value, until: new Date(next) };
    t = next;
  }
}
export function watch<T>(
  fn: (now: Now) => T,
  onChange: (value: T) => void,
  options: Omit<Options<T>, "at"> = {},
) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    stopped = false,
    first = true,
    last!: T;
  function tick() {
    if (stopped) return;
    const { value, until } = goodUntil(fn, { ...options, at: Date.now() });
    if (first || !(options.equals ?? Object.is)(last, value)) {
      first = false;
      last = value;
      onChange(value);
    }
    if (!stopped && until)
      timer = setTimeout(
        tick,
        Math.min(2147483647, Math.max(1, +until - Date.now())),
      );
  }
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
export function maxAge(
  result: Pick<Result<unknown>, "until">,
  { at = Date.now(), cap = Infinity }: { at?: Time; cap?: number } = {},
) {
  if (!(cap >= 0)) throw new RangeError("Invalid cap");
  return Math.floor(
    Math.min(
      cap,
      result.until === null
        ? Infinity
        : Math.max(0, (ms(result.until) - ms(at)) / 1000),
    ),
  );
}
