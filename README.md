[![good-until — A value and its refresh time. A shop is open at 16:30 and closes at 17:00.](https://raw.githubusercontent.com/TomassSaulite/good-until/main/docs/banner.svg)](https://tomasssaulite.github.io/good-until/)

[![CI](https://github.com/TomassSaulite/good-until/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TomassSaulite/good-until/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/good-until?color=cb3837)](https://www.npmjs.com/package/good-until)
[![MIT license](https://img.shields.io/badge/license-MIT-12695c)](https://github.com/TomassSaulite/good-until/blob/main/LICENSE)
![TypeScript declarations included](https://img.shields.io/badge/TypeScript-types_included-3178c6)

**[Try the live demo ↗](https://tomasssaulite.github.io/good-until/)** · [Quick start](#quick-start) · [Live labels](#live-labels) · [Integrations](#integrations) · [API](#api) · [Contribute](#contributing)

**good-until** tells you what a function returns now and when to check again.
Use the same deadline to update a label, set an HTTP cache lifetime or expire a Redis key.

[![Over 20 seconds, polling writes the label 21 times. With a five-second label interval, good-until writes it five times. Both show “20s ago”.](https://raw.githubusercontent.com/TomassSaulite/good-until/main/docs/comparison.png)](https://tomasssaulite.github.io/good-until/)

## Quick start

Install [good-until](https://www.npmjs.com/package/good-until) with npm.
The core ships as ESM with TypeScript declarations and zero runtime dependencies.

```sh
npm install good-until
```

A shop opens at 09:00 and closes at 17:00 UTC. At 16:30, how long can you cache its status?
Save this as `shop.mjs` and run `node shop.mjs`.

```js
import { goodUntil, maxAge } from "good-until";

const opens = new Date("2026-12-28T09:00:00Z");
const closes = new Date("2026-12-28T17:00:00Z");
const at = new Date("2026-12-28T16:30:00Z");

const label = (now) => (now.isBetween(opens, closes) ? "Open" : "Closed");
const status = goodUntil(label, { at });

console.log(status.value);
console.log(status.until?.toISOString());
console.log(maxAge(status, { at, cap: 3600 }));
```

```text
Open
2026-12-28T17:00:00.000Z
1800
```

The cache can keep **“Open” for 1,800 seconds**. Try changing `at` to see how the same
function handles both ends of this one-day schedule. Omit `at` to use the live clock.

| Time (UTC) | `value` | `until` | `maxAge` with a one-hour cap |
| --- | --- | --- | ---: |
| 08:45 | Closed | 09:00 | 900 s |
| 16:30 | Open | 17:00 | 1,800 s |
| 17:00 | Closed | `null` | 3,600 s |

**What the deadline means.** With fixed inputs and time moving forward, `until` falls
at or before the next change. An early deadline costs an extra check. A `null`
deadline means time alone can no longer change the answer.

Use a synchronous, deterministic callback. Read time through the supplied `now` object.
Keep side effects, randomness and real clock reads outside the callback. Recompute
when inputs change or the system clock resets.

## Live labels

In the [live demo](https://tomasssaulite.github.io/good-until/), change the label interval
and watch the two timelines. Each tall bar represents a write to the label. With the
five-second setting, `watch` emits at 0, 5, 10, 15 and 20 seconds.

```js
import { watch } from "good-until";

const posted = Date.now();
const stop = watch(
  (now) => {
    const age = now.since(posted, "second");
    return Math.floor(age / 5) * 5 + "s ago";
  },
  (label) => console.log(label),
);

// Call stop() to unsubscribe.
```

`watch(fn, onChange, options?)` delivers the first value immediately and emits again
only when the value changes. It keeps at most one timer and splits long waits.
Timers can run late after sleep or browser throttling. On waking, the watcher reads
the clock again. Restart it to handle a clock reset immediately.

## API

`goodUntil(fn, options?)` returns `{ value, until: Date | null }`. Each method on
`now` records when its own answer could change. Supply a `Date` or integer epoch
milliseconds for each timestamp.

| Clock method | Result |
| --- | --- |
| `now.isBefore(t)` | True strictly before `t` |
| `now.isAfter(t)` | True starting at `t + 1 ms` |
| `now.isBetween(start, end)` | Includes the start and excludes the end |
| `now.since(t, unit)`, `now.until(t, unit)` | Elapsed or remaining units rounded down, including negatives |
| `now.date(zone)` | Local ISO calendar date, e.g. `2026-12-28` |
| `now.hour(zone)` | Local hour from 0 to 23 |
| `now.weekday(zone)` | Sunday 0 through Saturday 6 |

Duration units are `millisecond`, `second`, `minute`, `hour`, `day` and `week`.
Plural forms work too. A duration of one day is always 24 hours. To track the
local date in Riga across daylight saving changes, use `now.date("Europe/Riga")`.

Calendar methods require an explicit zone and runtime `Intl` time-zone data
with `longOffset` support. The search assumes at most one offset transition
per local day.

| Option | Default | When to change it |
| --- | --- | --- |
| `at` | Current time | Fix a snapshot for tests or hydration. Omit for `watch`. |
| `maxSkips` | `100` | Set to `0` to avoid extra calls for expensive functions. |
| `equals` | `Object.is` | Compare all observable fields when returning fresh objects. |

<details>
<summary>How can five clock ticks produce one label update?</summary>

The demo reads whole seconds but rounds the label down to multiples of five.
At 0 seconds, `goodUntil` tries the callback at 1 second. The text is still
`0s ago`, so it checks 2, 3 and 4 seconds. At 5 seconds the result finally
differs. The watcher can sleep until then.

This trades work up front for fewer updates. The default budget allows 100
extra calls. If the budget runs out, the next possible boundary becomes the
deadline. For objects like `{ label }`, pass `equals: (a, b) => a.label === b.label`
if the label is the only field consumers observe.

</details>

## Integrations

Import only the entry points you need. Frameworks and ESLint are optional peers.

| Use case | Import from | Main export |
| --- | --- | --- |
| [React 18 or 19](#react) | `good-until/react` | `useGoodUntil` returns the value |
| [Vue 3.3+](#vue) | `good-until/vue` | `useGoodUntil` returns a computed ref |
| [Svelte 5](#svelte) | `good-until/svelte` | `goodUntilStore` returns a readable store |
| [HTTP caching](#caching) | `good-until` | `maxAge` returns whole seconds |
| [Next.js](#nextjs) | `good-until/next` | `jsonResponse`, `cacheHeaders` |
| [Redis 6.2+](#redis) | `good-until/redis` | `setUntil`, `redisCommand` |
| [ESLint 9 or 10](#eslint) | `good-until/eslint` | Plugin with `no-real-time` |

### React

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

Inline functions work. Changing a prop recalculates the label during render.
Each mounted hook keeps one timer for a finite deadline and cleans it up on
unmount. An early deadline can cause an extra render. Object identity may change
between renders.

### Vue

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

Call the hook during setup. Read reactive props or refs inside the callback so
Vue can reschedule when they change. The template unwraps the read-only computed
ref, and unmounting clears the timer.

### Svelte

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

`$derived` creates a new store when a prop changes. Each callback captures a
fixed timestamp. Subscribers share one browser timer. The last unsubscribe stops it.
Outside a component, call the function returned by `store.subscribe(callback)`.

<details>
<summary>Server rendering and hydration in all three frameworks</summary>

Pass epoch milliseconds for `postedAt`. For hydration, use the same `serverTime`
as the initial `at` option on the server and the first client render. React and Vue switch to live time
after mount. Svelte switches in a microtask after the first subscription.
No timers run on the server. For client-only rendering, omit `serverTime`.
All three adapters also accept `maxSkips` and `equals`.

</details>

## Caching

`maxAge(result, { at, cap })` rounds the remaining lifetime down to whole seconds,
with a minimum of zero. It defaults to the current time. A `null` deadline without
a cap returns `Infinity`. **Always set a finite cap for HTTP.**

Reuse the shop's `label` function with the live clock in a request handler.

```js
const seconds = maxAge(goodUntil(label), { cap: 3600 });
response.setHeader("Cache-Control", "public, max-age=" + seconds);
```

Share only public responses. Invalidate the cached result if other inputs change.
To spread simultaneous expirations, subtract a small random number of seconds
outside the callback and clamp the result to zero.

Both the Next.js and Redis helpers accept a nonnegative integer `cap` in seconds.
They default to 3,600 seconds, even for a value that never changes.

### Next.js

Return a JSON response from a dynamic App Router handler in `app/api/shop/route.js`.

```js
import { goodUntil } from "good-until";
import { jsonResponse } from "good-until/next";

export const dynamic = "force-dynamic";

export function GET() {
  const closes = new Date("2026-12-28T17:00:00Z");
  const status = goodUntil((now) => (now.isBefore(closes) ? "Open" : "Closed"));
  return jsonResponse(status, { cap: 60, shared: true });
}
```

`jsonResponse` serializes the value. For custom responses or Pages API routes,
`cacheHeaders(result, options)` returns a plain object containing `Cache-Control`.

| Policy | Effect |
| --- | --- |
| Default | Private browser caching |
| `shared: true` | Sets `s-maxage` for shared caches and `max-age=0` for browsers. Use only for public data common to all visitors. |
| Less than one second left | `no-store` in either mode |

These helpers control HTTP freshness only. Keep the route dynamic, account for
ISR, the Data Cache and navigation caches separately, and check the headers on
your hosting platform.

### Redis

Use a connected node-redis client. Give each distinct set of inputs its own key.

```js
import { goodUntil } from "good-until";
import { setUntil } from "good-until/redis";

export async function cacheShop(client, shopId, closes) {
  const status = goodUntil((now) => (now.isBefore(closes) ? "Open" : "Closed"));
  return setUntil(client, "shop:" + shopId, status, { cap: 300 });
}
```

- **Fresh** — `SET` uses `PXAT` with an absolute millisecond deadline, so network delay
  cannot extend it. `setUntil` returns `true`.
- **Expired or zero cap** — `DEL` removes any previous entry. `setUntil` returns `false`.
- **Other clients** — `redisCommand(key, result, options)` returns the command array.

Parse hits with `JSON.parse` or provide a `serialize(value)` function that returns
a string. Keep Redis and application clocks synchronized. Client errors propagate.
Coordinate concurrent writers separately.

## ESLint

Add the bundled plugin to a flat config in `eslint.config.mjs`.
Install ESLint as a dev dependency if needed.

```js
import goodUntil from "good-until/eslint";

export default [
  {
    plugins: { "good-until": goodUntil },
    rules: { "good-until/no-real-time": "error" },
  },
];
```

The rule flags direct clock reads that bypass `now` and can invalidate a deadline.

```js
import { goodUntil } from "good-until";

const closes = new Date("2026-12-28T17:00:00Z");
goodUntil(() => Date.now() < +closes); // error
goodUntil(() => new Date() < closes); // error
goodUntil((now) => now.isBefore(closes)); // OK
```

<details>
<summary>Rule coverage and development warnings</summary>

The rule checks the first argument of `goodUntil`, `watch`, `useGoodUntil` and
`goodUntilStore`. It recognizes named, aliased and namespace ESM imports from
the core and framework entry points, plus an unbound global `goodUntil`.
Use your existing TypeScript parser for TypeScript files.

It checks inline callbacks, directly referenced local function declarations and
function initializers, including nested bodies. It skips shadowed `Date` bindings
and cannot follow helper calls, imported callbacks or aliases of `Date.now`.
There is no automatic fix because the right clock method depends on the label.

In Node with `NODE_ENV=development`, a separate source check warns about direct
`Date.now()` and zero-argument `new Date()` calls. It can miss indirect calls or
flag comments.

</details>

## Development

Use Node 24 and run `npm ci`, `npm run build` and `npm test`. CI tests Node 22 and 24.
The suite checks 2,000 generated programs against a millisecond-by-millisecond
reference and exercises time-zone transitions, adapters and cache boundaries.

Run `npm run demo` and visit the [local comparison](http://127.0.0.1:8000).
For offline use, run `npm run build:demo` and open `site/index.html`.

## Contributing

Found an unexpected deadline? [Report a small example](https://github.com/TomassSaulite/good-until/issues/new?template=deadline.yml)
with a fixed timestamp. The [contribution guide](https://github.com/TomassSaulite/good-until/blob/main/CONTRIBUTING.md)
maps each feature to its source and tests.

## License

[MIT](https://github.com/TomassSaulite/good-until/blob/main/LICENSE) © 2026 TomassSaulite
