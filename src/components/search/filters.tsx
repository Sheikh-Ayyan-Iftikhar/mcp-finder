"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import type { FilterOptions } from "@/features/discovery/types";
import { activeFilterCount, SORTS, toQueryString, type SearchParams, type SortKey } from "@/lib/search/params";

const SORT_LABELS: Record<SortKey, string> = {
  relevance: "Relevance",
  popularity: "Popularity (stars)",
  freshness: "Recently updated",
  newest: "Recently added",
};

const selectClass =
  "h-11 w-full cursor-pointer rounded-md border border-border-strong bg-card px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Filter state lives in the URL (shareable, back/forward-safe). Each deliberate change is a history entry
 * (router.push) so Back undoes it. Controls read from local state that updates immediately, so a select or
 * checkbox never snaps back while the server round-trip is in flight; it re-syncs when new params arrive.
 */
function useFilterState(params: SearchParams) {
  const router = useRouter();
  const [local, setLocal] = useState(params);
  const key = toQueryString(params);
  useEffect(() => setLocal(params), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (overrides: Partial<SearchParams>) => {
    setLocal({ ...local, ...overrides, page: 1 });
    router.push(`/search${toQueryString(local, { ...overrides, page: 1 })}`);
  };
  return { local, go };
}

function FilterFields({ options, params }: { options: FilterOptions; params: SearchParams }) {
  const { local, go } = useFilterState(params);
  const uid = useId();
  const sel = (name: string, label: string, value: string | null, items: Array<{ value: string; label: string }>, key: keyof SearchParams, emptyNote?: string) => (
    <div>
      <label htmlFor={`${uid}-${name}`} className="mb-1.5 block text-sm font-medium">{label}</label>
      <select
        id={`${uid}-${name}`}
        className={selectClass}
        value={value ?? ""}
        disabled={items.length === 0 && !value}
        onChange={(e) => go({ [key]: e.target.value || null } as Partial<SearchParams>)}
      >
        <option value="">Any</option>
        {items.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
      </select>
      {items.length === 0 && !value && emptyNote && <p className="mt-1 text-xs text-muted-foreground">{emptyNote}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {sel("category", "Category (inferred)", local.category, options.categories.map((c) => ({ value: c.slug, label: `${c.name} (${c.count})` })), "category")}
      {sel("transport", "Transport", local.transport, options.transports.map((t) => ({ value: t.value, label: `${t.value} (${t.count})` })), "transport")}
      {sel("language", "Language", local.language, options.languages.map((l) => ({ value: l.value, label: `${l.value} (${l.count})` })), "language", "Not available yet: needs GitHub enrichment.")}
      {sel("license", "License", local.license, options.licenses.map((l) => ({ value: l.value, label: `${l.value} (${l.count})` })), "license", "Not available yet: needs GitHub enrichment.")}
      <p className="text-xs text-muted-foreground">Client compatibility filter: Not available (the registry does not publish it).</p>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 cursor-pointer accent-[rgb(var(--accent))]"
          checked={local.includeUnknown}
          onChange={(e) => go({ includeUnknown: e.target.checked })}
        />
        <span>
          Include servers with unknown values
          <span className="block text-xs text-muted-foreground">Keeps servers whose data is “Not available” from being hidden by a filter.</span>
        </span>
      </label>
    </div>
  );
}

export function SortSelect({ params }: { params: SearchParams }) {
  const { local, go } = useFilterState(params);
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-muted-foreground">Sort</label>
      <select id={id} className={`${selectClass} w-auto`} value={local.sort} onChange={(e) => go({ sort: e.target.value as SortKey })}>
        {SORTS.filter((s) => s !== "relevance" || params.q).map((s) => <option key={s} value={s}>{SORT_LABELS[s]}</option>)}
      </select>
    </div>
  );
}

export function FiltersSidebar({ options, params }: { options: FilterOptions; params: SearchParams }) {
  return (
    <aside aria-label="Filters" className="hidden w-64 shrink-0 lg:block">
      <div className="sticky top-20 rounded-lg border border-border bg-sidebar p-5">
        <h2 className="mb-4 text-sm font-semibold">Filters</h2>
        <FilterFields options={options} params={params} />
      </div>
    </aside>
  );
}

export function FiltersSheet({ options, params }: { options: FilterOptions; params: SearchParams }) {
  const n = activeFilterCount(params);
  return (
    <div className="lg:hidden">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters{n > 0 && <span className="rounded-full bg-accent px-1.5 text-xs text-accent-foreground">{n}</span>}
          </Button>
        </SheetTrigger>
        <SheetContent title="Filters">
          <FilterFields options={options} params={params} />
          <SheetClose asChild>
            <Button variant="primary" className="mt-6 w-full">Show results</Button>
          </SheetClose>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function ActiveChips({ params, options }: { params: SearchParams; options: FilterOptions }) {
  const chips: Array<{ key: keyof SearchParams; label: string }> = [];
  if (params.category) chips.push({ key: "category", label: options.categories.find((c) => c.slug === params.category)?.name ?? params.category });
  if (params.transport) chips.push({ key: "transport", label: params.transport });
  if (params.language) chips.push({ key: "language", label: params.language });
  if (params.license) chips.push({ key: "license", label: params.license });
  if (chips.length === 0) return null;
  return <ChipList params={params} chips={chips} />;
}

function ChipList({ params, chips }: { params: SearchParams; chips: Array<{ key: keyof SearchParams; label: string }> }) {
  const { go } = useFilterState(params);
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Active filters">
      {chips.map((c) => (
        <li key={c.key}>
          <button
            type="button"
            onClick={() => go({ [c.key]: null } as Partial<SearchParams>)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 text-sm text-accent hover:bg-accent/20"
          >
            {c.label}
            <span aria-hidden="true">×</span>
            <span className="sr-only">Remove filter {c.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
