import { registryPageSchema } from "./schema";

export const DEFAULT_REGISTRY_URL = "https://registry.modelcontextprotocol.io";

export class RegistryTransientError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "RegistryTransientError";
  }
}
export class RegistryPermanentError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "RegistryPermanentError";
  }
}

export interface FetchPageOptions {
  baseUrl?: string;
  limit?: number;
  cursor?: string | null;
  updatedSince?: string | null;
}

export interface RegistryPage {
  /** Raw entries; validated one by one by the caller so a bad record cannot fail the page. */
  entries: unknown[];
  nextCursor: string | null;
}

export interface RetryDeps {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
}

/** Parses Retry-After (delta-seconds or HTTP date) into milliseconds. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

export function backoffDelay(attempt: number, base: number, max: number, random: () => number): number {
  const exp = Math.min(max, base * 2 ** (attempt - 1));
  return Math.round(exp / 2 + random() * (exp / 2)); // "equal jitter"
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Fetches one page of GET /v0.1/servers. Retries transient failures (network, timeout,
 * 429, 5xx) with exponential backoff + jitter and honours Retry-After. Permanent failures
 * (other 4xx, malformed body) throw immediately.
 */
export async function fetchRegistryPage(opts: FetchPageOptions = {}, deps: RetryDeps = {}): Promise<RegistryPage> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const random = deps.random ?? Math.random;
  const maxAttempts = deps.maxAttempts ?? 4;
  const baseDelay = deps.baseDelayMs ?? 500;
  const maxDelay = deps.maxDelayMs ?? 15_000;
  const timeoutMs = deps.timeoutMs ?? 15_000;

  const url = new URL("/v0.1/servers", opts.baseUrl ?? DEFAULT_REGISTRY_URL);
  url.searchParams.set("limit", String(Math.min(Math.max(opts.limit ?? 100, 1), 100)));
  if (opts.cursor) url.searchParams.set("cursor", opts.cursor);
  if (opts.updatedSince) url.searchParams.set("updated_since", opts.updatedSince);

  let lastError: Error = new RegistryTransientError("no attempt made");
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let retryAfterMs: number | null = null;
    try {
      const res = await fetchImpl(url, {
        headers: { accept: "application/json", "user-agent": "mcp-discovery/0.1 (+open-source aggregator)" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429 || res.status >= 500) {
        retryAfterMs = parseRetryAfter(res.headers.get("retry-after"));
        throw new RegistryTransientError(`Registry responded ${res.status}`, res.status);
      }
      if (!res.ok) throw new RegistryPermanentError(`Registry responded ${res.status}`, res.status);

      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw new RegistryPermanentError("Registry returned a non-JSON body");
      }
      const parsed = registryPageSchema.safeParse(body);
      if (!parsed.success) throw new RegistryPermanentError("Registry page did not match the expected shape");
      return { entries: parsed.data.servers, nextCursor: parsed.data.metadata?.nextCursor || null };
    } catch (err) {
      if (err instanceof RegistryPermanentError) throw err;
      lastError =
        err instanceof RegistryTransientError
          ? err
          : new RegistryTransientError(err instanceof Error ? err.message : "network error");
      if (attempt === maxAttempts) break;
      const wait = Math.max(retryAfterMs ?? 0, backoffDelay(attempt, baseDelay, maxDelay, random));
      await sleep(Math.min(wait, 60_000));
    }
  }
  throw lastError;
}
