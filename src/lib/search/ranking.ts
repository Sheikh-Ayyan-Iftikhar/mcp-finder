import { DEFAULT_RANKING_WEIGHTS, type RankingWeights } from "@/config/ranking";

/**
 * Pure ranking logic for recommendations. Every factor is a number in [0, 1] or `null`
 * when the underlying data is "Not available". Unknown data is never scored as if it
 * were known: it contributes no points AND is reported, so callers can show "uncertain".
 */
export interface FactorInputs {
  /** Share of requested terms/capabilities matched in name/description/tools (0..1). null = nothing to match. */
  requirement: number | null;
  /** Share of requested capabilities with evidence (e.g. a tool name) (0..1). null = tool list unavailable. */
  capabilities: number | null;
  maintenance: number | null;
  compatibility: number | null;
  setup: number | null;
}

export interface ScoreResult {
  score: number; // 0..100
  factors: Record<keyof FactorInputs, { value: number | null; weight: number; points: number }>;
  unknownFactors: Array<keyof FactorInputs>;
  /** Fraction of total weight backed by known data (0..1). Low coverage means a low-confidence score. */
  coverage: number;
}

export class InvalidWeightsError extends Error {}

export function validateWeights(w: RankingWeights): RankingWeights {
  const keys = Object.keys(DEFAULT_RANKING_WEIGHTS) as Array<keyof RankingWeights>;
  let sum = 0;
  for (const k of keys) {
    const v = w[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new InvalidWeightsError(`Invalid weight for ${k}`);
    sum += v;
  }
  if (Math.abs(sum - 1) > 1e-6) throw new InvalidWeightsError(`Weights must sum to 1 (got ${sum})`);
  return w;
}

export function loadWeights(raw: string | undefined = process.env.RANKING_WEIGHTS): RankingWeights {
  if (!raw) return { ...DEFAULT_RANKING_WEIGHTS };
  try {
    return validateWeights({ ...DEFAULT_RANKING_WEIGHTS, ...JSON.parse(raw) });
  } catch {
    return { ...DEFAULT_RANKING_WEIGHTS }; // invalid config never breaks search
  }
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function scoreMcp(inputs: FactorInputs, weights: RankingWeights = DEFAULT_RANKING_WEIGHTS): ScoreResult {
  const keys = Object.keys(weights) as Array<keyof FactorInputs>;
  const factors = {} as ScoreResult["factors"];
  const unknownFactors: Array<keyof FactorInputs> = [];
  let total = 0;
  let known = 0;
  for (const k of keys) {
    const raw = inputs[k];
    const value = raw === null || Number.isNaN(raw) ? null : clamp01(raw);
    const points = value === null ? 0 : value * weights[k] * 100;
    if (value === null) unknownFactors.push(k);
    else known += weights[k];
    total += points;
    factors[k] = { value, weight: weights[k], points };
  }
  return { score: Math.round(total * 100) / 100, factors, unknownFactors, coverage: Math.round(known * 1e6) / 1e6 };
}

/** Maintenance factor from the last activity timestamp. null when unknown. Half-life style decay over ~2 years. */
export function maintenanceFactor(lastActivity: string | null, archived: boolean | null, now = Date.now()): number | null {
  if (archived === true) return 0;
  if (!lastActivity) return null;
  const t = Date.parse(lastActivity);
  if (Number.isNaN(t)) return null;
  const days = Math.max(0, (now - t) / 86_400_000);
  return clamp01(1 - days / 730);
}

/** Deterministic comparator: score desc, then name asc, then id asc. */
export function compareRanked<T extends { score: number; name: string; id: string }>(a: T, b: T): number {
  return b.score - a.score || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}
