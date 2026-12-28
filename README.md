# good-until

Show a shop's status and find out when the cached answer expires.

```sh
npm install good-until
```

Save this as `shop.mjs` and run `node shop.mjs`.

```js
import { goodUntil, maxAge } from "good-until";

const opens = new Date("2026-12-28T09:00:00Z");
const closes = new Date("2026-12-28T17:00:00Z");
const at = new Date("2026-12-28T16:30:00Z");

const label = (now) =>
  now.isBefore(opens)
    ? "Closed"
    : now.isBefore(closes)
      ? "Open until 17:00"
      : "Closed";

const status = goodUntil(label, { at });
console.log(status.value); // Open until 17:00
console.log(status.until?.toISOString()); // 2026-12-28T17:00:00.000Z
console.log(maxAge(status, { at, cap: 3600 })); // 1800
```

Omit `at` for live time. This example uses one fixed day in UTC.

**The promise** is that `until` is never later than the next change. It may be earlier, costing an extra refresh. A null deadline means no further change from time alone. This assumes a synchronous, deterministic function using only the supplied clock and fixed data, with time moving forward. Recompute when inputs or the system clock change. Never read the real clock, use randomness or perform side effects inside the function. In Node with `NODE_ENV=development`, a best-effort source check warns about direct Date.now() and zero-argument new Date() calls. It can miss indirect calls or flag comments.

## React

In a React 18 or 19 app, import the hook from `good-until/react`. React is an optional peer dependency. Core imports work without it.

```jsx
"use client";
import { useGoodUntil } from "good-until/react";

export function PostedAgo({ postedAt, serverTime }) {
  const minutes = useGoodUntil((now) => now.since(postedAt, "minute"), {
    at: serverTime,
  });
  return <span>{minutes === 0 ? "Just now" : minutes + " min ago"}</span>;
}
```

Pass epoch milliseconds for `postedAt`. For server rendering, pass the same `serverTime` timestamp to the server and hydrating client. The hook switches to live time after mount. Omit it for client-only rendering.

`useGoodUntil(fn, options?)` returns the value directly. Inline functions are fine. Changing props recalculates the label during render. The hook schedules one timer per mounted instance with a finite deadline and cleans it up on unmount. The core `maxSkips` and `equals` options control lookahead. A conservative deadline can cause an extra render, and object identity is not preserved across renders.

## Vue

In Vue 3.3+, call `useGoodUntil` during component setup. It returns a read-only computed ref. The template unwraps it automatically.

```vue
<script setup>
import { useGoodUntil } from "good-until/vue";

const props = defineProps({ postedAt: Number, serverTime: Number });
const minutes = useGoodUntil((now) => now.since(props.postedAt, "minute"), {
  at: props.serverTime,
});
</script>

<template>
  <span>{{ minutes }} min ago</span>
</template>
```

Read reactive props or refs inside the callback so Vue can reschedule when they change. Unmounting clears the timer.

## Svelte

In Svelte 5, `goodUntilStore` returns a readable store. Use `$derived` to replace the store when a prop changes. Capture the prop inside the derived expression so that each callback uses a fixed timestamp.

```svelte
<script>
  import { goodUntilStore } from "good-until/svelte";

  let { postedAt } = $props();
  function ageStore(start) {
    return goodUntilStore(now => now.since(start, "minute"));
  }
  const minutes = $derived(ageStore(postedAt));
</script>

<span>{$minutes} min ago</span>
```

Subscribers share one browser timer. The last unsubscribe stops it. Outside a component, call the function returned by `store.subscribe(callback)` to unsubscribe.

Both adapters accept `maxSkips`, `equals` and an optional initial `at`. Use epoch milliseconds for the examples. For SSR, pass the same server timestamp to both renders. The client switches to live time after mount (Vue) or the first subscription microtask (Svelte). No timers run during server rendering. Frameworks are optional peers, so install only the framework you use.

## Live labels

```js
import { watch } from "good-until";

const posted = Date.now();
const stop = watch(
  (now) => now.since(posted, "minute") + " minutes ago",
  (value) => {
    document.querySelector("#age").textContent = value;
  },
);
// Call stop() when the element is removed.
```

`watch(fn, onChange, { maxSkips, equals })` emits the initial value immediately and then only changed values. It keeps at most one timer, splits long waits and reads the real clock on waking. Timers may run late during sleep or browser throttling. Restart the watcher to handle a clock reset immediately.

## Clock and options

`goodUntil(fn, { at, maxSkips, equals })` returns `{ value, until: Date | null }`. All times are Dates or integer epoch milliseconds. Each method records the next possible change to its answer.

| Method                         | Answer                                                       |
| ------------------------------ | ------------------------------------------------------------ |
| isBefore(t), isAfter(t)        | Strict comparisons. After becomes true at t + 1 ms.          |
| isBetween(start, end)          | Includes start, excludes end.                                |
| since(t, unit), until(t, unit) | Floor of elapsed or remaining duration, including negatives. |
| date(zone)                     | Local ISO calendar date, e.g. 2026-12-28                     |
| hour(zone)                     | Local hour, 0 to 23                                          |
| weekday(zone)                  | Sunday 0 through Saturday 6                                  |

Units are millisecond, second, minute, hour, day and week, singular or plural. A day here is always 24 hours. Calendar methods require an explicit zone such as `Europe/Riga` and use the runtime's Intl time-zone data. The boundary search assumes at most one offset transition in a local day. Use modern browsers or Node with full Intl and longOffset support. ESM only, with TypeScript declarations and zero runtime dependencies.

At the earliest boundary the library tries the function again. If the result still equals the initial value it continues, up to 100 extra calls by default. Set `maxSkips: 0` for expensive functions. The default comparison is Object.is. For fresh objects pass an equivalence function such as `equals: (a, b) => a.label === b.label` covering all observable fields. Skipping reduces updates but can do the same computation up front.

## Caching

`maxAge(result, { at, cap })` returns remaining whole seconds rounded down, clamped to zero and limited by an optional cap in seconds. It defaults to the current time. A null deadline without a cap returns Infinity. Always set a finite cap for HTTP.

```js
const seconds = maxAge(goodUntil(label), { cap: 3600 });
response.setHeader("Cache-Control", "public, max-age=" + seconds);
```

Only share public responses. To spread simultaneous expirations, subtract a small random number of seconds and clamp at zero. For hydration, pass the server's epoch milliseconds as `at` on the first client render, then start a live watcher.

## Next.js

Return a JSON response from a dynamic App Router Route Handler. For example, in `app/api/shop/route.js`:

```js
import { goodUntil } from "good-until";
import { jsonResponse } from "good-until/next";

export function GET() {
  const closes = new Date("2026-12-28T17:00:00Z");
  const status = goodUntil((now) => (now.isBefore(closes) ? "Open" : "Closed"));
  return jsonResponse(status, { cap: 60, shared: true });
}
```

`jsonResponse` returns a Web Response with the value as JSON. For custom responses or Pages API routes, use `cacheHeaders(result, options)` to get a plain object containing Cache-Control. The default is private browser caching. Only set `shared: true` for public data common to all visitors. This sets s-maxage for shared caches and max-age=0 for browsers. Less than one whole second remaining produces no-store.

These helpers control HTTP freshness only. Keep the route dynamic, avoid additional stale caching layers and verify headers on your hosting platform. They do not configure Next.js ISR, the Data Cache or client navigation caches.

## Redis

Use a connected node-redis client and Redis 6.2 or newer. Use a dedicated key for each distinct set of inputs.

```js
import { goodUntil } from "good-until";
import { setUntil } from "good-until/redis";

export async function cacheShop(client, shopId, closes) {
  const status = goodUntil((now) => (now.isBefore(closes) ? "Open" : "Closed"));
  return setUntil(client, "shop:" + shopId, status, { cap: 300 });
}
```

The default encoding is JSON. Parse hits with JSON.parse or supply a `serialize(value)` function returning a string. For other clients, `redisCommand(key, result, options)` returns a command array. SET uses PXAT with an absolute millisecond deadline so network delay does not extend it. Keep application and Redis clocks synchronized. An already expired result or zero cap issues DEL to remove the previous entry. `setUntil` returns true for SET and false for DEL after the command completes. Client errors propagate. Coordinate concurrent writers separately.

Both integrations use a nonnegative integer `cap` in seconds, defaulting to 3600 even when the value never changes. Compute results with the live clock, and invalidate cached data when non-time inputs change.

## ESLint

With ESLint 9 or 10, add the plugin to your flat config in `eslint.config.mjs`. Install ESLint as a dev dependency if needed. The plugin ships with good-until.

```js
import goodUntil from "good-until/eslint";

export default [
  {
    plugins: { "good-until": goodUntil },
    rules: { "good-until/no-real-time": "error" },
  },
];
```

The rule reports each direct `Date.now()` or zero-argument `new Date()` inside a tracked callback. Both bypass the supplied clock, which can make a cached answer outlive its actual deadline.

```js
import { goodUntil } from "good-until";

const closes = new Date("2026-12-28T17:00:00Z");
goodUntil(() => Date.now() < +closes); // error
goodUntil(() => new Date() < closes); // error
goodUntil((now) => now.isBefore(closes)); // OK
```

It recognizes named and namespace ESM imports from good-until and its React, Vue and Svelte entry points, including aliased imports. It checks the first argument of goodUntil, watch, useGoodUntil and goodUntilStore. It also recognizes an unbound global goodUntil. Inline functions and directly referenced local function declarations or function initializers are supported. For TypeScript, enable the rule alongside your existing TypeScript parser.

The check is lexical. It includes nested function bodies, skips shadowed Date bindings, and does not follow helper calls, imported callbacks or aliases of Date.now. There is no automatic fix because the correct tracked operation depends on the label.

## Development

Run `npm ci`, `npm run build` and `npm test`. Serve the repository root with a static HTTP server and open `/demo/` to compare update counts. The browser test runs with `node browser.mjs` using Edge locally or Chrome in CI.

MIT
