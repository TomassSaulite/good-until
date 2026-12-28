import { maxAge, type Result } from "./index.js";

export interface CacheOptions {
  /** Maximum lifetime in seconds. Defaults to one hour. */
  cap?: number;
  /** Opt in only for data that is identical for every visitor. */
  shared?: boolean;
}

/** Headers for a Next.js Route Handler or Pages API response. */
export function cacheHeaders(
  result: Pick<Result<unknown>, "until">,
  { cap = 3600, shared = false }: CacheOptions = {},
) {
  if (!Number.isSafeInteger(cap) || cap < 0)
    throw new RangeError("Expected a nonnegative integer cap in seconds");
  const seconds = maxAge(result, { cap });
  const policy =
    seconds === 0
      ? "no-store"
      : shared
        ? "public, max-age=0, s-maxage=" + seconds + ", must-revalidate"
        : "private, max-age=" + seconds + ", must-revalidate";
  return { "Cache-Control": policy };
}

/** Serialize before calculating the remaining freshness lifetime. */
export function jsonResponse<T>(
  result: Result<T>,
  options?: CacheOptions,
): Response {
  const response = Response.json(result.value);
  response.headers.set(
    "Cache-Control",
    cacheHeaders(result, options)["Cache-Control"],
  );
  return response;
}
