import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getMcpDetail } from "@/features/discovery/search";
import { loadCatalog } from "@/lib/catalog";
import { InferredMark, NotAvailable } from "@/components/mcp/provenance";
import { relativeTime } from "@/lib/utils/format";
import { FavoriteButton } from "@/components/mcp/favorite-button";
import { DetailTabs } from "@/components/mcp/detail-tabs";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const items = await loadCatalog();
  // Pre-render a reasonable subset; rest can be generated on demand in dev,
  // but for static export we pre-render all.
  return items.map((i) => ({ slug: i.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await getMcpDetail(slug);
  if (!item) return { title: "Not found" };
  return {
    title: item.name,
    description: item.description ?? `MCP server ${item.name} from the official MCP Registry.`,
  };
}

export default async function McpDetailPage({ params }: Props) {
  const { slug } = await params;
  const item = await getMcpDetail(slug);
  if (!item) notFound();

  const updated = relativeTime(item.source_updated_at);
  const published = relativeTime(item.published_at);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/search" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to search
      </Link>

      <header className="mt-6 rounded-xl border border-border bg-card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{item.name}</h1>
              {item.status === "deprecated" && <Badge tone="warning">Deprecated</Badge>}
              {item.status === "active" && <Badge tone="success">Active</Badge>}
            </div>
            <p className="mt-1 font-mono text-sm text-muted-foreground">{item.registry_name}</p>
            {item.description && <p className="mt-4 max-w-3xl text-muted-foreground">{item.description}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <FavoriteButton slug={item.slug} name={item.name} />
            {item.repository_url && (
              <a
                href={item.repository_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-sm font-medium hover:bg-border"
              >
                Repository <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {item.category_name && (
            <span className="inline-flex items-center gap-1.5">
              <Badge tone="accent">{item.category_name}</Badge>
              <InferredMark reason="Category assigned by keyword rules from the name and description, not provided by the source." />
            </span>
          )}
          {item.transports.map((t) => <Badge key={t} className="font-mono">{t}</Badge>)}
          {item.registry_types.map((t) => <Badge key={t} tone="neutral">{t}</Badge>)}
        </div>

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Version</dt>
            <dd className="mt-1 font-medium">{item.version || <NotAvailable />}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Registry updated</dt>
            <dd className="mt-1 font-medium">{updated ?? <NotAvailable />}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Published</dt>
            <dd className="mt-1 font-medium">{published ?? <NotAvailable />}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Source</dt>
            <dd className="mt-1 font-medium">Official MCP Registry</dd>
          </div>
        </dl>
      </header>

      <div className="mt-8">
        <DetailTabs item={item} />
      </div>

      <section className="mt-8 rounded-lg border border-border bg-sidebar p-5 text-sm text-muted-foreground">
        <h2 className="font-semibold text-foreground">Provenance</h2>
        <ul className="mt-3 space-y-2">
          <li><span className="text-foreground">Verified:</span> name, description, version, packages/remotes, status (from registry record).</li>
          {item.category_slug && <li><span className="text-foreground">Inferred:</span> category (keyword rules). <InferredMark reason="Derived from name/description keywords; not provided by the registry." /></li>}
          <li><span className="text-foreground">Not available:</span> GitHub stars, language, license, last commit, client compatibility, security audit. We never guess these.</li>
          <li>Source: <a className="text-accent underline underline-offset-4" href={item.source.source_url} target="_blank" rel="noopener noreferrer">Official MCP Registry <span className="sr-only">(opens in a new tab)</span></a>{item.source_updated_at ? `, fetched/updated ${relativeTime(item.source_updated_at) ?? item.source_updated_at}` : ""}.</li>
        </ul>
      </section>
    </div>
  );
}
