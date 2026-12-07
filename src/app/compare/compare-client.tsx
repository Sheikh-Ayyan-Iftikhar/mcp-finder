"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { X, ExternalLink } from "lucide-react";
import { NotAvailable } from "@/components/mcp/provenance";

type Item = {
  slug: string;
  name: string;
  description: string | null;
  category_name: string | null;
  transports: string[];
  registry_types: string[];
  repository_url: string | null;
  website_url: string | null;
  version: string;
  status: string;
  source_updated_at: string | null;
  published_at: string | null;
  packages: Array<{ registry_type: string; identifier: string; transport_type: string | null }>;
  remotes: Array<{ transport_type: string; url: string }>;
};

export default function CompareClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [catalog, setCatalog] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const ids = useMemo(() => {
    const raw = searchParams.get("ids") ?? "";
    return raw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 4);
  }, [searchParams]);

  useEffect(() => {
    fetch("/catalog.json")
      .then((r) => r.json())
      .then((data) => {
        setCatalog((data.servers || []) as Item[]);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const selected = ids.map((slug) => catalog.find((s) => s.slug === slug)).filter(Boolean) as Item[];

  function setIds(next: string[]) {
    const q = next.length ? `?ids=${encodeURIComponent(next.join(","))}` : "";
    router.replace(`/compare${q}`);
  }

  function remove(slug: string) {
    setIds(ids.filter((s) => s !== slug));
  }

  function add(slug: string) {
    if (ids.includes(slug) || ids.length >= 4) return;
    setIds([...ids, slug]);
    setQuery("");
  }

  const suggestions = query.trim().length >= 2
    ? catalog
        .filter((s) => !ids.includes(s.slug))
        .filter((s) => `${s.name} ${s.description ?? ""}`.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 8)
    : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">Compare MCP servers</h1>
        <p className="mt-2 text-muted-foreground">Compare up to 4 servers side by side. Only real registry data is shown; missing fields are marked as not available.</p>
      </div>

      <div className="mt-6 max-w-xl">
        <label htmlFor="compare-add" className="mb-2 block text-sm font-medium">Add a server to compare</label>
        <div className="relative">
          <input
            id="compare-add"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name..."
            className="h-11 w-full rounded-md border border-border-strong bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground"
            disabled={ids.length >= 4}
          />
          {suggestions.length > 0 && (
            <ul className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-border-strong bg-sidebar p-1 shadow-xl">
              {suggestions.map((s) => (
                <li key={s.slug}>
                  <button
                    type="button"
                    onClick={() => add(s.slug)}
                    className="flex w-full min-h-11 flex-col items-start justify-center rounded-md px-3 py-2 text-left hover:bg-card"
                  >
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="line-clamp-1 text-xs text-muted-foreground">{s.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{ids.length}/4 selected. {ids.length >= 4 ? "Remove one to add another." : ""}</p>
      </div>

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading catalog...</p>
      ) : ids.length === 0 ? (
        <div className="mt-8 rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-muted-foreground">No servers selected. Search above or open a server page and use &quot;Compare&quot;.</p>
          <Link href="/search" className="mt-4 inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 text-sm hover:bg-card">Browse servers</Link>
        </div>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-lg border border-border">
          <table className="min-w-[720px] w-full border-collapse text-left text-sm">
            <thead className="bg-sidebar">
              <tr>
                <th className="sticky left-0 z-10 bg-sidebar p-4 font-medium text-muted-foreground w-48">Field</th>
                {selected.map((s) => (
                  <th key={s.slug} className="min-w-[220px] p-4 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link href={`/mcp/${s.slug}`} className="font-semibold text-foreground hover:text-accent">{s.name}</Link>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">{s.slug}</p>
                      </div>
                      <button type="button" onClick={() => remove(s.slug)} aria-label={`Remove ${s.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground">
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Description", render: (s: Item) => s.description || <NotAvailable /> },
                { label: "Category", render: (s: Item) => s.category_name || <NotAvailable /> },
                { label: "Transports", render: (s: Item) => s.transports.length ? s.transports.join(", ") : <NotAvailable /> },
                { label: "Registry types", render: (s: Item) => s.registry_types.length ? s.registry_types.join(", ") : <NotAvailable /> },
                { label: "Version", render: (s: Item) => s.version || <NotAvailable /> },
                { label: "Status", render: (s: Item) => s.status },
                { label: "Repository", render: (s: Item) => s.repository_url ? <a className="text-accent underline underline-offset-4 break-all" href={s.repository_url} target="_blank" rel="noopener noreferrer">Repository <ExternalLink className="inline h-3 w-3" aria-hidden="true" /></a> : <NotAvailable /> },
                { label: "Website", render: (s: Item) => s.website_url ? <a className="text-accent underline underline-offset-4 break-all" href={s.website_url} target="_blank" rel="noopener noreferrer">Website <ExternalLink className="inline h-3 w-3" aria-hidden="true" /></a> : <NotAvailable /> },
                { label: "Package identifiers", render: (s: Item) => s.packages?.length ? s.packages.map((p) => `${p.registry_type}: ${p.identifier}`).join(", ") : <NotAvailable /> },
                { label: "Remote URL", render: (s: Item) => s.remotes?.length ? <span className="break-all font-mono text-xs">{s.remotes[0].url}</span> : <NotAvailable /> },
                { label: "Stars", render: () => <NotAvailable /> },
                { label: "License", render: () => <NotAvailable /> },
                { label: "Last commit", render: () => <NotAvailable /> },
                { label: "Client compatibility", render: () => <NotAvailable /> },
                { label: "Registry updated", render: (s: Item) => s.source_updated_at ? new Date(s.source_updated_at).toLocaleDateString() : <NotAvailable /> },
              ].map((row) => (
                <tr key={row.label} className="border-t border-border align-top">
                  <th className="sticky left-0 z-10 bg-background p-4 font-medium text-muted-foreground">{row.label}</th>
                  {selected.map((s) => <td key={s.slug} className="p-4 text-foreground">{row.render(s)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
