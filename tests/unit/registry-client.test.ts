import { describe, expect, it, vi } from "vitest";
import { backoffDelay, fetchRegistryPage, parseRetryAfter, RegistryPermanentError, RegistryTransientError } from "@/lib/registry/client";

const okBody = (extra: object = {}) => ({ servers: [{ server: { name: "a" } }], metadata: { count: 1, nextCursor: null, ...extra } });
const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
const noSleep = () => Promise.resolve();

function seq(...responses: Array<Response | Error>) {
  const fn = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("no more mocked responses");
    if (next instanceof Error) throw next;
    return next;
  });
  return fn as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("fetchRegistryPage", () => {
  it("builds the documented query (limit, cursor, updated_since) and returns raw entries + cursor", async () => {
    const f = seq(json(okBody({ nextCursor: "abc" })));
    const page = await fetchRegistryPage({ limit: 50, cursor: "c1", updatedSince: "2026-01-01T00:00:00.000Z", baseUrl: "https://reg.test" }, { fetchImpl: f, sleep: noSleep });
    const url = new URL((f.mock.calls[0] as unknown as [URL])[0]);
    expect(url.origin + url.pathname).toBe("https://reg.test/v0.1/servers");
    expect(url.searchParams.get("limit")).toBe("50");
    expect(url.searchParams.get("cursor")).toBe("c1");
    expect(url.searchParams.get("updated_since")).toBe("2026-01-01T00:00:00.000Z");
    expect(page.entries).toHaveLength(1);
    expect(page.nextCursor).toBe("abc");
  });

  it("clamps limit to 1..100", async () => {
    const f = seq(json(okBody()), json(okBody()));
    await fetchRegistryPage({ limit: 5000 }, { fetchImpl: f, sleep: noSleep });
    await fetchRegistryPage({ limit: 0 }, { fetchImpl: f, sleep: noSleep });
    const limits = f.mock.calls.map((c) => new URL((c as unknown as [URL])[0]).searchParams.get("limit"));
    expect(limits).toEqual(["100", "1"]);
  });

  it("retries 5xx then succeeds", async () => {
    const f = seq(new Response("x", { status: 503 }), new Response("x", { status: 500 }), json(okBody()));
    const sleep = vi.fn(noSleep);
    const page = await fetchRegistryPage({}, { fetchImpl: f, sleep, random: () => 0 });
    expect(page.entries).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("honours Retry-After on 429", async () => {
    const f = seq(new Response("slow down", { status: 429, headers: { "retry-after": "7" } }), json(okBody()));
    const sleep = vi.fn(noSleep);
    await fetchRegistryPage({}, { fetchImpl: f, sleep, random: () => 0 });
    expect(sleep).toHaveBeenCalledWith(7000);
  });

  it("retries network errors and timeouts", async () => {
    const f = seq(new TypeError("fetch failed"), new DOMException("timed out", "TimeoutError"), json(okBody()));
    const page = await fetchRegistryPage({}, { fetchImpl: f, sleep: noSleep });
    expect(page.entries).toHaveLength(1);
  });

  it("gives up after maxAttempts with a transient error", async () => {
    const f = seq(new Response("", { status: 502 }), new Response("", { status: 502 }), new Response("", { status: 502 }));
    await expect(fetchRegistryPage({}, { fetchImpl: f, sleep: noSleep, maxAttempts: 3 })).rejects.toBeInstanceOf(RegistryTransientError);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("does NOT retry permanent 4xx", async () => {
    const f = seq(new Response("nope", { status: 404 }), json(okBody()));
    await expect(fetchRegistryPage({}, { fetchImpl: f, sleep: noSleep })).rejects.toBeInstanceOf(RegistryPermanentError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("treats malformed JSON and schema drift as permanent", async () => {
    await expect(fetchRegistryPage({}, { fetchImpl: seq(new Response("<html>", { status: 200 })), sleep: noSleep })).rejects.toBeInstanceOf(RegistryPermanentError);
    await expect(fetchRegistryPage({}, { fetchImpl: seq(json({ unexpected: true })), sleep: noSleep })).rejects.toBeInstanceOf(RegistryPermanentError);
  });

  it("returns an empty page cleanly", async () => {
    const page = await fetchRegistryPage({}, { fetchImpl: seq(json({ servers: [], metadata: { count: 0 } })), sleep: noSleep });
    expect(page).toEqual({ entries: [], nextCursor: null });
  });

  it("passes entries through unvalidated so one bad record cannot fail the page", async () => {
    const page = await fetchRegistryPage({}, { fetchImpl: seq(json({ servers: [{ junk: 1 }, { server: { name: "ok" } }] })), sleep: noSleep });
    expect(page.entries).toHaveLength(2);
  });
});

describe("retry helpers", () => {
  it("parses Retry-After seconds and dates, rejects junk", () => {
    expect(parseRetryAfter("3")).toBe(3000);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
    expect(parseRetryAfter("Wed, 01 Jan 2031 00:00:10 GMT", Date.parse("2031-01-01T00:00:00Z"))).toBe(10_000);
  });
  it("backoff grows exponentially, is jittered and capped", () => {
    expect(backoffDelay(1, 500, 15000, () => 0)).toBe(250);
    expect(backoffDelay(1, 500, 15000, () => 1)).toBe(500);
    expect(backoffDelay(3, 500, 15000, () => 1)).toBe(2000);
    expect(backoffDelay(20, 500, 15000, () => 1)).toBe(15000);
  });
});
