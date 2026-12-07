import Link from "next/link";
import { ExternalLink, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InferredMark, NotAvailable } from "@/components/mcp/provenance";
import type { McpListItem } from "@/features/discovery/types";
import { formatCount, relativeTime } from "@/lib/utils/format";
import { FavoriteButton } from "./favorite-button";

export function McpCard({ item, index = 0 }: { item: McpListItem; index?: number }) {
  const updated = relativeTime(item.source_updated_at);
  const stars = formatCount(item.stars);
  return (
    <article
      className="animate-rise flex flex-col gap-3 rounded-lg border border-border bg-card p-5 transition-[border-color,box-shadow] duration-200 hover:border-border-strong hover:shadow-lg hover:shadow-black/20"
      style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/mcp/${item.slug}`} className="block truncate text-base font-semibold hover:text-accent">
            {item.name}
          </Link>
          <p className="truncate font-mono text-xs text-muted-foreground">{item.slug}</p>
        </div>
        <div className="flex items-center gap-2">
          {item.status === "deprecated" && <Badge tone="warning">Deprecated</Badge>}
          <FavoriteButton slug={item.slug} name={item.name} />
        </div>
      </div>

      <p className="line-clamp-2 min-h-[2.75rem] text-sm text-muted-foreground">{item.description ?? <NotAvailable />}</p>

      <div className="flex flex-wrap items-center gap-2">
        {item.category_name && (
          <span className="inline-flex items-center gap-1.5">
            <Badge tone="accent">{item.category_name}</Badge>
            <InferredMark reason="Category assigned by keyword rules from the name and description, not provided by the source." />
          </span>
        )}
        {item.transports.map((t) => (
          <Badge key={t} className="font-mono">{t}</Badge>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div className="flex items-center gap-1.5">
          <dt className="sr-only">GitHub stars</dt>
          <Star className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <dd>{stars ?? <NotAvailable />}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Language</dt>
          <dd>{item.language ?? <NotAvailable />}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Registry update</dt>
          <dd>{updated ?? <NotAvailable />}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Clients</dt>
          <dd><NotAvailable /></dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
        <span>Source: Official MCP Registry</span>
        <div className="flex items-center gap-3">
          <Link href={`/mcp/${item.slug}`} className="inline-flex min-h-11 items-center gap-1 text-foreground underline-offset-4 hover:text-accent hover:underline">
            View details
          </Link>
          {item.repository_url ? (
            <a
              href={item.repository_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 text-foreground underline-offset-4 hover:text-accent hover:underline"
            >
              Repo<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function McpCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
      <div className="skeleton h-5 w-2/3" />
      <div className="skeleton h-3 w-1/3" />
      <div className="skeleton h-11 w-full" />
      <div className="flex gap-2">
        <div className="skeleton h-5 w-24" />
        <div className="skeleton h-5 w-16" />
      </div>
      <div className="skeleton h-12 w-full" />
    </div>
  );
}
