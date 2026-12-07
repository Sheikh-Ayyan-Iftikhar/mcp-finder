/** Initial ranking weights (must sum to 1). Override via RANKING_WEIGHTS='{"requirement":0.4,...}'. */
export const DEFAULT_RANKING_WEIGHTS = {
  requirement: 0.35,
  capabilities: 0.25,
  maintenance: 0.15,
  compatibility: 0.15,
  setup: 0.1,
} as const;

export type RankingWeights = { [K in keyof typeof DEFAULT_RANKING_WEIGHTS]: number };
