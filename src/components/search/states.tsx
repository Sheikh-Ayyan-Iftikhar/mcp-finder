import Link from "next/link";
import { Database, Info, SearchX, TriangleAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { toQueryString, type SearchParams } from "@/lib/search/params";

function Panel({ icon, title, children, tone = "neutral" }: { icon: React.ReactNode; title: string; children: React.ReactNode; tone?: "neutral" | "warning" }) {
  return (
    <div role={tone === "warning" ? "alert" : "status"} className={cn("rounded-lg border bg-card p-8 text-center", tone === "warning" ? "border-warning/40" : "border-border")}>
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-background text-muted-foreground">{icon}</div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

export function UnconfiguredState() {
  return (
    <Panel icon={<Database className="h-5 w-5" aria-hidden="true" />} title="Database not configured" tone="warning">
      <p>
        This deployment has no Supabase connection, so there is nothing to search. Set <code className="font-mono text-foreground">SUPABASE_URL</code> and{" "}
        <code className="font-mono text-foreground">SUPABASE_ANON_KEY</code>, apply the migrations, and run the sync. See the README for setup.
      </p>
    </Panel>
  );
}

export function SyncingState() {
  return (
    <Panel icon={<Info className="h-5 w-5" aria-hidden="true" />} title="Catalog is syncing">
      <p>No MCP servers have been imported yet. They appear here after the first registry sync completes. Nothing is shown until real data exists.</p>
    </Panel>
  );
}

export function ErrorState({ message, retryHref }: { message: string; retryHref: string }) {
  return (
    <Panel icon={<TriangleAlert className="h-5 w-5" aria-hidden="true" />} title="Search is unavailable" tone="warning">
      <p>{message}</p>
      <Link href={retryHref} className={cn(buttonVariants({ variant: "secondary" }), "mt-4")}>
        Try again
      </Link>
    </Panel>
  );
}

export function EmptyResults({ params, hasFilters }: { params: SearchParams; hasFilters: boolean }) {
  return (
    <Panel icon={<SearchX className="h-5 w-5" aria-hidden="true" />} title="No servers match your search">
      <p>
        {params.q ? <>Nothing matched “{params.q}”{hasFilters ? " with the current filters" : ""}.</> : "Nothing matches the current filters."} Try fewer or broader words
        {hasFilters ? ", or clear the filters" : ""}.
      </p>
      {hasFilters && (
        <Link href={`/search${toQueryString({ q: params.q ?? undefined })}`} className={cn(buttonVariants({ variant: "secondary" }), "mt-4")}>
          Clear all filters
        </Link>
      )}
    </Panel>
  );
}
