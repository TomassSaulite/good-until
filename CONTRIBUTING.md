# Contributing to good-until

## Reproduce a deadline

Pick a fixed `at` timestamp and a small callback. Include the value and deadline you
got, what you expected and the time zone if you used a calendar method. Remove
private data before sharing a [bug report](https://github.com/TomassSaulite/good-until/issues/new?template=deadline.yml).

For example, try the instant before closing and the instant the shop closes.

```js
import { goodUntil } from "good-until";

const closes = Date.parse("2026-12-28T17:00:00Z");
for (const at of [closes - 1, closes]) {
  console.log(goodUntil((now) => now.isBefore(closes), { at }));
}
```

The first result is `true` until closing. The second is `false` with a `null`
deadline. A deadline can be early, but it must never fall after the next change.

## Run locally

Use Node 24 and npm. CI also runs on Node 22.

```sh
git clone https://github.com/TomassSaulite/good-until.git
cd good-until
npm ci
npm run build
npm test
```

## Where to start

| Change | Implementation | Tests |
| --- | --- | --- |
| Comparisons, durations and timers | `src/index.ts` | `test/api.test.ts`, `test/random.test.ts` |
| Local time and daylight saving | `src/index.ts` | `test/calendar.test.ts` |
| React | `src/react.ts` | `test/react.test.ts` |
| Vue and Svelte | `src/vue.ts`, `src/svelte.ts` | `test/frameworks.test.ts`, `test/ssr.test.ts` |
| Next.js and Redis | `src/next.ts`, `src/redis.ts` | `test/cache.test.ts`, `integration.mjs` |
| ESLint rule | `src/eslint.ts` | `test/eslint.test.ts` |
| Live comparison | `demo/`, `scripts/demo.mjs` | `browser.mjs` |

For a time boundary, test one millisecond before it and the exact boundary.
For a watcher or framework adapter, check that cleanup prevents later updates.
CI also tests the packed helpers against a running Next.js app and Redis.

## Work on the demo

Run `npm run demo` and visit [the local comparison](http://127.0.0.1:8000).
Refresh after editing files under `demo/`. Rebuild after changing core code.
`npm run build:demo` writes the standalone page to `site/index.html`.

After building, run `node browser.mjs`. It uses Edge locally and Chrome in CI.
Set `CHROME_PATH` to use another Chromium executable. To refresh the README
preview, run `node browser.mjs --screenshot` and inspect `docs/comparison.png`.

Before opening a pull request, run the build, relevant tests and
`npm pack --dry-run`. Include a small before-and-after example.
