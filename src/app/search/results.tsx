import { McpCard, McpCardSkeleton } from "@/components/mcp/mcp-card";
import { Pagination } from "@/components/search/pagination";
import { EmptyResults, ErrorState, SyncingState } from "@/components/search/states";
import { searchMcps } from "@/features/discovery/search";
import { activeFilterCount, toQueryString, type SearchParams } from "@/lib/search/params";

/**
 * Streams in behind <Suspense key={query}> so every filter/sort change shows a skeleton.
 * Only the result list lives here; filters and toolbar stay mounted so their state (open sheet, focus) survives.
 */
export async function ResultList({ params, catalogTotal }: { params: SearchParams; catalogTotal: number }) {
  const outcome = await searchMcps(params);
  if (outcome.status === "error") return <ErrorState message={outcome.message} retryHref={`/search${toQueryString(params)}`} />;
  if (outcome.status === "unconfigured") return null; // handled by the page shell

  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground" role="status" aria-live="polite">
        <span className="font-medium text-foreground">{outcome.total.toLocaleString("en")}</span> {outcome.total === 1 ? "server" : "servers"}
        {params.q ? <> for “{params.q}”</> : null}
      </p>
      {outcome.items.length > 0 ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {outcome.items.map((m, i) => <McpCard key={m.id} item={m} index={i} />)}
          </div>
          <Pagination params={params} total={outcome.total} pageSize={outcome.pageSize} />
        </>
      ) : catalogTotal === 0 ? (
        <SyncingState />
      ) : (
        <EmptyResults params={params} hasFilters={activeFilterCount(params) > 0} />
      )}
    </>
  );
}

export function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Loading results">
      <div className="skeleton mb-4 h-5 w-32" />
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => <McpCardSkeleton key={i} />)}
      </div>
      <span className="sr-only">Loading results…</span>
    </div>
  );
}
