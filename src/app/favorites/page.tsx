"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { McpCard } from "@/components/mcp/mcp-card";
import { getFavorites } from "@/lib/storage";
import type { McpListItem } from "@/features/discovery/types";

export default function FavoritesPage() {
  const [items, setItems] = useState<McpListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const favs = getFavorites();
    fetch("/catalog.json")
      .then((r) => r.json())
      .then((data) => {
        const all = (data.servers || []) as McpListItem[];
        const picked = favs
          .map((slug) => all.find((s) => s.slug === slug))
          .filter(Boolean) as McpListItem[];
        setItems(picked);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Saved MCP servers</h1>
      <p className="mt-2 text-muted-foreground">Favorites are saved in your browser (local storage). No account required.</p>

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading...</p>
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-muted-foreground">No saved servers yet.</p>
          <Link href="/search" className="mt-4 inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 text-sm hover:bg-card">Browse servers</Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((m, i) => <McpCard key={m.id} item={m} index={i} />)}
        </div>
      )}
    </div>
  );
}
