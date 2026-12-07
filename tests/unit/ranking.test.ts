import { describe, expect, it } from "vitest";
import { DEFAULT_RANKING_WEIGHTS } from "@/config/ranking";
import { compareRanked, InvalidWeightsError, loadWeights, maintenanceFactor, scoreMcp, validateWeights } from "@/lib/search/ranking";

const all = (v: number | null) => ({ requirement: v, capabilities: v, maintenance: v, compatibility: v, setup: v });

describe("ranking weights", () => {
  it("default weights are 35/25/15/15/10 and sum to 1", () => {
    expect(DEFAULT_RANKING_WEIGHTS).toEqual({ requirement: 0.35, capabilities: 0.25, maintenance: 0.15, compatibility: 0.15, setup: 0.1 });
    expect(Object.values(DEFAULT_RANKING_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });
  it("rejects weights that do not sum to 1 or are negative", () => {
    expect(() => validateWeights({ ...DEFAULT_RANKING_WEIGHTS, requirement: 0.5 })).toThrow(InvalidWeightsError);
    expect(() => validateWeights({ ...DEFAULT_RANKING_WEIGHTS, requirement: -0.1, setup: 0.55 })).toThrow(InvalidWeightsError);
  });
  it("loads valid overrides from config and ignores invalid config without throwing", () => {
    const w = loadWeights(JSON.stringify({ requirement: 0.5, capabilities: 0.2, maintenance: 0.1, compatibility: 0.1, setup: 0.1 }));
    expect(w.requirement).toBe(0.5);
    expect(loadWeights("not json")).toEqual(DEFAULT_RANKING_WEIGHTS);
    expect(loadWeights(JSON.stringify({ requirement: 0.9 }))).toEqual(DEFAULT_RANKING_WEIGHTS);
    expect(loadWeights(undefined)).toEqual(DEFAULT_RANKING_WEIGHTS);
  });
});

describe("scoreMcp", () => {
  it("scores 100 when every factor is perfect and 0 when all are zero", () => {
    expect(scoreMcp(all(1)).score).toBe(100);
    expect(scoreMcp(all(0)).score).toBe(0);
  });
  it("applies weights per factor", () => {
    const r = scoreMcp({ requirement: 1, capabilities: 0, maintenance: 0, compatibility: 0, setup: 0 });
    expect(r.score).toBe(35);
    expect(r.factors.requirement.points).toBeCloseTo(35, 10);
  });
  it("clamps out-of-range inputs to [0,1]", () => {
    expect(scoreMcp(all(5)).score).toBe(100);
    expect(scoreMcp(all(-3)).score).toBe(0);
  });
  it("never treats unknown data as known: contributes 0 points, is reported, and lowers coverage", () => {
    const r = scoreMcp({ requirement: 1, capabilities: null, maintenance: null, compatibility: null, setup: null });
    expect(r.score).toBe(35);
    expect(r.unknownFactors).toEqual(["capabilities", "maintenance", "compatibility", "setup"]);
    expect(r.coverage).toBeCloseTo(0.35, 10);
    expect(Number.isNaN(r.score)).toBe(false);
  });
  it("treats NaN as unknown rather than propagating it", () => {
    const r = scoreMcp({ ...all(1), maintenance: Number.NaN });
    expect(r.unknownFactors).toContain("maintenance");
    expect(Number.isNaN(r.score)).toBe(false);
  });
  it("respects custom weights", () => {
    const w = validateWeights({ requirement: 1, capabilities: 0, maintenance: 0, compatibility: 0, setup: 0 });
    expect(scoreMcp({ ...all(0), requirement: 0.5 }, w).score).toBe(50);
  });
});

describe("maintenanceFactor", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  it("is null when activity is unknown and 0 when archived", () => {
    expect(maintenanceFactor(null, null, now)).toBeNull();
    expect(maintenanceFactor("garbage", null, now)).toBeNull();
    expect(maintenanceFactor("2026-11-30T00:00:00Z", true, now)).toBe(0);
  });
  it("decays with age and is bounded", () => {
    expect(maintenanceFactor("2026-12-01T00:00:00Z", false, now)).toBe(1);
    const half = maintenanceFactor("2025-12-01T00:00:00Z", false, now)!;
    expect(half).toBeGreaterThan(0.45);
    expect(half).toBeLessThan(0.55);
    expect(maintenanceFactor("2020-01-01T00:00:00Z", false, now)).toBe(0);
    expect(maintenanceFactor("2027-01-01T00:00:00Z", false, now)).toBe(1); // future date clamps
  });
});

describe("compareRanked", () => {
  it("sorts by score desc, then name, then id, deterministically", () => {
    const items = [
      { id: "3", name: "b", score: 50 },
      { id: "2", name: "a", score: 50 },
      { id: "1", name: "z", score: 90 },
      { id: "0", name: "a", score: 50 },
    ];
    expect([...items].sort(compareRanked).map((i) => i.id)).toEqual(["1", "0", "2", "3"]);
    expect([...items].reverse().sort(compareRanked).map((i) => i.id)).toEqual(["1", "0", "2", "3"]);
  });
});
