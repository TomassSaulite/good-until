import assert from "node:assert/strict";
import { createClient } from "redis";
import { setUntil } from "good-until/redis";
const client = createClient();
await client.connect();
try {
  const until = new Date(Date.now() + 30000);
  assert.equal(await setUntil(client, "shop", { value: "Open", until }), true);
  assert.equal(await client.get("shop"), '"Open"');
  assert.equal(await client.sendCommand(["PEXPIRETIME", "shop"]), +until);
  assert.equal(
    await setUntil(client, "shop", { value: "Closed", until: new Date(0) }),
    false,
  );
  assert.equal(await client.get("shop"), null);
} finally {
  client.destroy();
}
const response = await fetch("http://127.0.0.1:3000/api/shop");
assert.equal(response.status, 200);
assert.equal(await response.json(), "Open");
assert.equal(
  response.headers.get("cache-control"),
  "private, max-age=60, must-revalidate",
);
