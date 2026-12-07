import type { FilterOptions, McpListItem, McpDetail, SearchOutcome, SearchMode } from "@/features/discovery/types";
import type { SearchParams } from "@/lib/search/params";
import fs from "node:fs";
import path from "node:path";

/** Shape of the generated catalog.json file. */
interface CatalogFile {
  generatedAt: string;
  total: number;
  servers: Array<{
    id: string;
    slug: string;
    registry_name: string;
    name: string;
    title: string | null;
    description: string;
    version: string;
    status: "active" | "deprecated" | "deleted";
    category_slug: string | null;
    category_name: string | null;
    language: string | null;
    license: string | null;
    stars: number | null;
    last_commit_at: string | null;
    repository_url: string | null;
    transports: string[];
    registry_types: string[];
    source_updated_at: string | null;
    published_at: string | null;
    website_url: string | null;
    repository?: McpDetail["repository"];
    packages?: McpDetail["packages"];
    remotes?: McpDetail["remotes"];
    field_provenance: Record<string, { provenance: string; source: string }>;
    source: { name: string; external_id: string; source_url: string; source_updated_at: string | null };
  }>;
}

let catalogCache: McpListItem[] | null = null;
let detailCache: McpDetail[] | null = null;

function readCatalogFile(): CatalogFile | null {
  try {
    const filePath = path.join(process.cwd(), "public", "catalog.json");
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw) as CatalogFile;
  } catch (err) {
    console.warn("Catalog load error:", err);
    return null;
  }
}

/** Load the catalog from public/catalog.json. Cached in memory after first load. */
export async function loadCatalog(): Promise<McpListItem[]> {
  if (catalogCache) return catalogCache;
  const file = readCatalogFile();
  if (!file) {
    catalogCache = [];
    detailCache = [];
    return [];
  }
  detailCache = file.servers.map((s) => ({
    id: s.id,
    slug: s.slug,
    registry_name: s.registry_name,
    name: s.name,
    title: s.title,
    description: s.description || null,
    version: s.version,
    status: s.status,
    category_slug: s.category_slug,
    category_name: s.category_name,
    language: s.language,
    license: s.license,
    stars: s.stars,
    last_commit_at: s.last_commit_at,
    repository_url: s.repository_url,
    transports: s.transports,
    registry_types: s.registry_types,
    source_updated_at: s.source_updated_at,
    published_at: s.published_at,
    rank: 0,
    total_count: file.total,
    website_url: s.website_url ?? null,
    repository: s.repository ?? null,
    packages: s.packages ?? [],
    remotes: s.remotes ?? [],
    field_provenance: s.field_provenance ?? {},
    source: s.source,
  }));
  catalogCache = detailCache.map(({ repository: _repository, packages: _packages, remotes: _remotes, field_provenance: _field_provenance, source: _source, website_url: _website_url, version: _version, registry_name: _registry_name, ...rest }) => rest);
  // keep detailCache as full detail
  return catalogCache;
}

export async function loadCatalogDetail(): Promise<McpDetail[]> {
  if (detailCache) return detailCache;
  await loadCatalog();
  return detailCache ?? [];
}

/** Get all catalog items (server-side or client-side). */
export async function getAllMcps(): Promise<McpListItem[]> {
  return loadCatalog();
}

/** Get filter options derived from the catalog data. */
export async function getLocalFilterOptions(): Promise<FilterOptions> {
  const items = await loadCatalog();
  const active = items.filter((i) => i.status !== "deleted");

  const categoryMap = new Map<string, { slug: string; name: string; count: number }>();
  const languageMap = new Map<string, number>();
  const licenseMap = new Map<string, number>();
  const transportMap = new Map<string, number>();

  for (const item of active) {
    if (item.category_slug && item.category_name) {
      const existing = categoryMap.get(item.category_slug) ?? { slug: item.category_slug, name: item.category_name, count: 0 };
      existing.count++;
      categoryMap.set(item.category_slug, existing);
    }
    if (item.language) languageMap.set(item.language, (languageMap.get(item.language) ?? 0) + 1);
    if (item.license) licenseMap.set(item.license, (licenseMap.get(item.license) ?? 0) + 1);
    for (const t of item.transports) transportMap.set(t, (transportMap.get(t) ?? 0) + 1);
  }

  const sortByCount = (entries: Array<{ slug: string; name: string; count: number }>) =>
    [...entries].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const sortByValue = (map: Map<string, number>) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([value, count]) => ({ value, count }));

  return {
    categories: sortByCount([...categoryMap.values()]),
    languages: sortByValue(languageMap),
    transports: sortByValue(transportMap),
    licenses: sortByValue(licenseMap),
    total: active.length,
  };
}

/** Simple case-insensitive contains search with ranking. */
function searchItems(
  items: McpListItem[],
  params: SearchParams
): { items: McpListItem[]; total: number } {
  const q = (params.q ?? "").trim().toLowerCase();
  const includeUnknown = params.includeUnknown !== false;

  const filtered = items.filter((item) => {
    if (item.status === "deleted") return false;

    // Category filter
    if (params.category) {
      const match = item.category_slug === params.category;
      if (!match && !(includeUnknown && item.category_slug == null)) return false;
    }

    // Language filter
    if (params.language) {
      const match = item.language?.toLowerCase() === params.language.toLowerCase();
      if (!match && !(includeUnknown && item.language == null)) return false;
    }

    // License filter
    if (params.license) {
      const match = item.license?.toLowerCase() === params.license.toLowerCase();
      if (!match && !(includeUnknown && item.license == null)) return false;
    }

    // Transport filter
    if (params.transport) {
      const match = item.transports.includes(params.transport);
      if (!match && !(includeUnknown && item.transports.length === 0)) return false;
    }

    // Query filter
    if (q) {
      const haystack = `${item.name} ${item.title ?? ""} ${item.description ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  // Rank: exact name match first, then title, then description, then name contains
  const rank = (item: McpListItem): number => {
    if (!q) return 0;
    const name = item.name.toLowerCase();
    const title = (item.title ?? "").toLowerCase();
    const desc = (item.description ?? "").toLowerCase();
    if (name === q) return 100;
    if (title === q) return 90;
    if (name.startsWith(q)) return 80;
    if (title.startsWith(q)) return 70;
    if (desc.includes(q)) return 60;
    if (name.includes(q)) return 50;
    return 40;
  };

  const sortKey = params.sort ?? (q ? "relevance" : "newest");

  filtered.sort((a, b) => {
    if (sortKey === "relevance") {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return rb - ra;
    } else if (sortKey === "popularity") {
      const sa = a.stars ?? -1;
      const sb = b.stars ?? -1;
      if (sa !== sb) return sb - sa;
    } else if (sortKey === "freshness") {
      const ta = Date.parse(a.source_updated_at ?? a.published_at ?? "") || 0;
      const tb = Date.parse(b.source_updated_at ?? b.published_at ?? "") || 0;
      if (ta !== tb) return tb - ta;
    } else if (sortKey === "newest") {
      const ta = Date.parse(a.published_at ?? a.source_updated_at ?? "") || 0;
      const tb = Date.parse(b.published_at ?? b.source_updated_at ?? "") || 0;
      if (ta !== tb) return tb - ta;
    }
    return a.name.localeCompare(b.name);
  });

  const page = Math.max(1, params.page ?? 1);
  const pageSize = 20;
  const offset = (page - 1) * pageSize;
  const paged = filtered.slice(offset, offset + pageSize);

  return { items: paged, total: filtered.length };
}

/** Server-side search outcome matching the old SearchOutcome shape. */
export async function searchLocalMcps(params: SearchParams): Promise<SearchOutcome> {
  const items = await loadCatalog();
  const { items: paged, total } = searchItems(items, params);

  return {
    status: "ok",
    mode: params.q ? ("keyword" as SearchMode) : ("browse" as SearchMode),
    items: paged,
    total,
    page: params.page ?? 1,
    pageSize: 20,
  };
}

/** Get a single MCP by slug. */
export async function getMcpBySlug(slug: string): Promise<McpListItem | null> {
  const items = await loadCatalog();
  return items.find((i) => i.slug === slug) ?? null;
}

/** Get full detail for a single MCP by slug. */
export async function getMcpDetailBySlug(slug: string): Promise<McpDetail | null> {
  const items = await loadCatalogDetail();
  return items.find((i) => i.slug === slug) ?? null;
}


