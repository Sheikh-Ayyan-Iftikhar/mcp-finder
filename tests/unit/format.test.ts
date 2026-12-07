import { describe, expect, it } from "vitest";
import { formatCount, relativeTime } from "@/lib/utils/format";
import { createRateLimiter } from "@/lib/utils/rate-limit";

const NOW = Date.parse("2026-12-01T12:00:00Z");

describe("relativeTime", () => {
  it("formats past times and returns null for missing/invalid input (rendered as 'Not available')", () => {
    expect(relativeTime("2026-11-28T12:00:00Z", NOW)).toBe("3 days ago");
    expect(relativeTime("2026-12-01T11:59:50Z", NOW)).toBe("just now");
    expect(relativeTime("2025-12-01T12:00:00Z", NOW)).toBe("last year");
    expect(relativeTime(null, NOW)).toBeNull();
    expect(relativeTime("not a date", NOW)).toBeNull();
  });
});

describe("formatCount", () => {
  it("returns null for unknown so callers show 'Not available' rather than 0", () => {
    expect(formatCount(null)).toBeNull();
    expect(formatCount(undefined)).toBeNull();
    expect(formatCount(Number.NaN)).toBeNull();
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1234)).toBe("1,234");
    expect(formatCount(25000)).toBe("25K");
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit per window then blocks, per key, and resets", () => {
    let t = 0;
    const check = createRateLimiter(2, 1000, () => t);
    expect([check("a"), check("a"), check("a")]).toEqual([true, true, false]);
    expect(check("b")).toBe(true);
    t = 1001;
    expect(check("a")).toBe(true);
  });
});
