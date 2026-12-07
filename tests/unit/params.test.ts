import { describe, expect, it } from "vitest";
import { parseSearchParams, toQueryString, activeFilterCount, MAX_PAGE } from "@/lib/search/params";

describe("parseSearchParams", () => {
  it("applies defaults for an empty URL", () => {
    expect(parseSearchParams({})).toEqual({
      q: null, category: null, language: null, transport: null, license: null,
      sort: "newest", includeUnknown: true, page: 1,
    });
  });

  it("defaults sort to relevance when a query is present", () => {
    expect(parseSearchParams({ q: "github" }).sort).toBe("relevance");
  });

  it("falls back to defaults on invalid values instead of throwing", () => {
    const p = parseSearchParams({ sort: "hacked", page: "-4", unknown: "yes", language: "<script>" });
    expect(p.sort).toBe("newest");
    expect(p.page).toBe(1);
    expect(p.includeUnknown).toBe(true);
    expect(p.language).toBeNull();
  });

  it("caps page and trims/limits the query", () => {
    expect(parseSearchParams({ page: "99999" }).page).toBe(MAX_PAGE);
    expect(parseSearchParams({ q: "  hi  " }).q).toBe("hi");
    expect(parseSearchParams({ q: "x".repeat(500) }).q).toHaveLength(200);
    expect(parseSearchParams({ q: "   " }).q).toBeNull();
  });

  it("takes the first value of repeated params", () => {
    expect(parseSearchParams({ q: ["a", "b"] }).q).toBe("a");
  });

  it("round-trips through the query string, omitting defaults", () => {
    const p = parseSearchParams({ q: "postgres", category: "databases", sort: "freshness", unknown: "0", page: "3" });
    const qs = toQueryString(p);
    const back = parseSearchParams(Object.fromEntries(new URLSearchParams(qs)));
    expect(back).toEqual(p);
    expect(toQueryString(parseSearchParams({}))).toBe("");
    expect(toQueryString(parseSearchParams({ q: "x" }))).toBe("?q=x");
  });

  it("counts active filters", () => {
    expect(activeFilterCount(parseSearchParams({ category: "databases", license: "MIT" }))).toBe(2);
  });
});
