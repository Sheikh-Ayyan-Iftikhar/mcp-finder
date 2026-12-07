import { searchLocalMcps, getLocalFilterOptions, getMcpBySlug, getMcpDetailBySlug, getAllMcps } from "@/lib/catalog";
import type { FilterOptions, McpListItem, McpDetail, SearchOutcome } from "./types";
import type { SearchParams } from "@/lib/search/params";

/** Search MCPs using the local catalog (no database, no AI). */
export async function searchMcps(params: SearchParams): Promise<SearchOutcome> {
  return searchLocalMcps(params);
}

/** Get filter options derived from catalog data. */
export async function getFilterOptions(): Promise<FilterOptions | null> {
  try {
    return await getLocalFilterOptions();
  } catch {
    return null;
  }
}

/** Get recently added/updated MCPs (by published_at or source_updated_at). */
export async function getRecent(kind: "added" | "updated", limit = 6): Promise<McpListItem[] | null> {
  try {
    const items = await getAllMcps();
    const active = items.filter((i) => i.status !== "deleted");
    const sorted = [...active].sort((a, b) => {
      const ta = kind === "added"
        ? (Date.parse(a.published_at ?? a.source_updated_at ?? "") || 0)
        : (Date.parse(a.source_updated_at ?? a.published_at ?? "") || 0);
      const tb = kind === "added"
        ? (Date.parse(b.published_at ?? b.source_updated_at ?? "") || 0)
        : (Date.parse(b.source_updated_at ?? b.published_at ?? "") || 0);
      return tb - ta;
    });
    return sorted.slice(0, limit);
  } catch {
    return null;
  }
}

/** Get a single MCP by slug. */
export async function getMcp(slug: string): Promise<McpListItem | null> {
  return getMcpBySlug(slug);
}

/** Get full MCP detail by slug. */
export async function getMcpDetail(slug: string): Promise<McpDetail | null> {
  return getMcpDetailBySlug(slug);
}
