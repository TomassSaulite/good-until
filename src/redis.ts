import { type Result } from "./index.js";

export interface RedisOptions<T> {
  /** Maximum lifetime in seconds. Defaults to one hour. */
  cap?: number;
  /** Defaults to JSON.stringify. */
  serialize?: (value: T) => string;
}
export type RedisCommand =
  ["SET", string, string, "PXAT", string] | ["DEL", string];

/** Pass the returned command to node-redis sendCommand.
 * A zero lifetime removes any previous value for this key.
 */
export function redisCommand<T>(
  key: string,
  result: Result<T>,
  { cap = 3600, serialize = JSON.stringify }: RedisOptions<T> = {},
): RedisCommand {
  if (!Number.isSafeInteger(cap) || cap < 0)
    throw new RangeError("Expected a nonnegative integer cap in seconds");
  const now = Date.now();
  const deadline = Math.min(
    now + cap * 1000,
    result.until === null
      ? Infinity
      : Date.prototype.getTime.call(result.until),
  );
  if (!Number.isSafeInteger(deadline))
    throw new RangeError("Invalid expiration");
  if (deadline <= now) return ["DEL", key];
  const data = serialize(result.value);
  if (typeof data !== "string")
    throw new TypeError("Expected a serialized string");
  if (deadline <= Date.now()) return ["DEL", key];
  return ["SET", key, data, "PXAT", String(deadline)];
}

/** Write through a node-redis client. Returns false for a deletion. */
export async function setUntil<T>(
  client: { sendCommand(args: string[]): Promise<unknown> },
  key: string,
  result: Result<T>,
  options?: RedisOptions<T>,
): Promise<boolean> {
  const command = redisCommand(key, result, options);
  await client.sendCommand(command);
  return command[0] === "SET";
}
