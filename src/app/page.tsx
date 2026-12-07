import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SearchBox } from "@/components/search/search-box";
import { ExamplePrompts } from "@/components/search/example-prompts";
import { McpCard } from "@/components/mcp/mcp-card";
import { SyncingState } from "@/components/search/states";
import { getFilterOptions, getRecent } from "@/features/discovery/search";

export const revalidate = 300; // catalog data is refreshed when catalog.json is regenerated

const STEPS = [
  ["Describe", "Say what you want to build in plain language, or use keywords."],
  ["Discover", "Browse real servers from the official MCP Registry, filtered by what the data supports."],
  ["Compare", "Check transports, packages and registry freshness. Missing data is labelled, never guessed."],
  ["Install", "Installation help is generated only from verified registry metadata."],
];

export default async function HomePage() {
  const [options, updated, added] = await Promise.all([
    getFilterOptions(),
    getRecent("updated"),
    getRecent("added"),
  ]);
  const hasData = (options?.total ?? 0) > 0;

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(139_124_255/0.16),transparent)]" />
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pt-24">
          <h1 className="text-4xl font-semibold tracking-[-0.02em] sm:text-6xl">Find the Right MCP for Anything You Want to Build.</h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            Discover, compare, and integrate MCP servers using intelligent search built for modern AI workflows.
          </p>
          <div className="mt-10"><SearchBox autoFocus={false} /></div>
          <div className="mt-5"><ExamplePrompts /></div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-16 px-4 sm:px-6">
        {!hasData && <SyncingState />}

        {hasData && options && options.categories.length > 0 && (
          <section aria-labelledby="cats">
            <h2 id="cats" className="text-2xl font-semibold tracking-tight">Browse by category</h2>
            <p className="mt-1 text-sm text-muted-foreground">Categories are inferred from names and descriptions, not supplied by the registry.</p>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {options.categories.map((c) => (
                <li key={c.slug}>
                  <Link href={`/search?category=${c.slug}`} className="flex min-h-14 items-center justify-between rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-border-strong">
                    <span className="text-sm font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {updated && updated.length > 0 && (
          <section aria-labelledby="updated">
            <div className="flex items-end justify-between">
              <h2 id="updated" className="text-2xl font-semibold tracking-tight">Recently updated</h2>
              <Link href="/search?sort=freshness" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">View all<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{updated.map((m, i) => <McpCard key={m.id} item={m} index={i} />)}</div>
          </section>
        )}

        {added && added.length > 0 && (
          <section aria-labelledby="added">
            <div className="flex items-end justify-between">
              <h2 id="added" className="text-2xl font-semibold tracking-tight">Recently added</h2>
              <Link href="/search" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">View all<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{added.map((m, i) => <McpCard key={m.id} item={m} index={i} />)}</div>
          </section>
        )}

        <section aria-labelledby="how">
          <h2 id="how" className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="rounded-lg border border-border bg-card p-5">
                <span className="font-mono text-xs text-accent">0{i + 1}</span>
                <h3 className="mt-2 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="why" className="rounded-xl border border-border bg-sidebar p-6 sm:p-8">
          <h2 id="why" className="text-2xl font-semibold tracking-tight">Honest about what it knows</h2>
          <ul className="mt-4 grid gap-4 text-sm text-muted-foreground sm:grid-cols-3">
            <li><strong className="block text-foreground">Verified</strong>Taken directly from the registry record.</li>
            <li><strong className="block text-foreground">Inferred</strong>Derived by rules (for example categories) and always labelled.</li>
            <li><strong className="block text-foreground">Not available</strong>No source provides it yet. We never guess stars, activity or compatibility.</li>
          </ul>
        </section>
      </div>
    </>
  );
}
