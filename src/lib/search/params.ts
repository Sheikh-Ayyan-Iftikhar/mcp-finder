import { z } from "zod";

export const PAGE_SIZE = 20;
export const MAX_PAGE = 500;
export const SORTS = ["relevance", "popularity", "freshness", "newest"] as const;
export type SortKey = (typeof SORTS)[number];

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const text = (max: number) =>
  z.preprocess((v) => {
    const s = one(v);
    if (typeof s !== "string") return undefined;
    const t = s.trim();
    return t === "" ? undefined : t.slice(0, max);
  }, z.string().optional());

const filterValue = z.preprocess((v) => {
  const s = one(v);
  if (typeof s !== "string") return undefined;
  const t = s.trim();
  return /^[\w .+#/-]{1,60}$/.test(t) ? t : undefined;
}, z.string().optional());

const schema = z.object({
  q: text(200),
  category: filterValue,
  language: filterValue,
  transport: filterValue,
  license: filterValue,
  sort: z.preprocess((v) => {
    const s = one(v);
    return typeof s === "string" && (SORTS as readonly string[]).includes(s) ? s : undefined;
  }, z.enum(SORTS).optional()),
  unknown: z.preprocess((v) => (one(v) === "0" ? false : undefined), z.boolean().optional()),
  page: z.preprocess((v) => {
    const n = Number(one(v));
    return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGE) : undefined;
  }, z.number().optional()),
});

export interface SearchParams {
  q: string | null;
  category: string | null;
  language: string | null;
  transport: string | null;
  license: string | null;
  sort: SortKey;
  includeUnknown: boolean;
  page: number;
}

/** Parses untrusted URL params. Invalid values fall back to defaults; this never throws. */
export function parseSearchParams(input: Record<string, unknown>): SearchParams {
  const r = schema.safeParse(input);
  const d = r.success ? r.data : ({} as z.infer<typeof schema>);
  const q = d.q ?? null;
  return {
    q,
    category: d.category ?? null,
    language: d.language ?? null,
    transport: d.transport ?? null,
    license: d.license ?? null,
    sort: d.sort ?? (q ? "relevance" : "newest"),
    includeUnknown: d.unknown ?? true,
    page: d.page ?? 1,
  };
}

/** Serialises state back to a URL query, omitting defaults so links stay short and stable. */
export function toQueryString(p: Partial<SearchParams>, overrides: Partial<SearchParams> = {}): string {
  const s = { ...p, ...overrides };
  const u = new URLSearchParams();
  if (s.q) u.set("q", s.q);
  if (s.category) u.set("category", s.category);
  if (s.language) u.set("language", s.language);
  if (s.transport) u.set("transport", s.transport);
  if (s.license) u.set("license", s.license);
  const defaultSort = s.q ? "relevance" : "newest";
  if (s.sort && s.sort !== defaultSort) u.set("sort", s.sort);
  if (s.includeUnknown === false) u.set("unknown", "0");
  if (s.page && s.page > 1) u.set("page", String(s.page));
  const out = u.toString();
  return out ? `?${out}` : "";
}

export function activeFilterCount(p: SearchParams): number {
  return [p.category, p.language, p.transport, p.license].filter(Boolean).length;
}
