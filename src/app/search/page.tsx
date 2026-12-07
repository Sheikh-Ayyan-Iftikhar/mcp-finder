import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchBox } from "@/components/search/search-box";
import { ModeBanner } from "@/components/search/mode-banner";
import { ActiveChips, FiltersSheet, FiltersSidebar, SortSelect } from "@/components/search/filters";
import { getFilterOptions } from "@/features/discovery/search";
import type { FilterOptions } from "@/features/discovery/types";
import { parseSearchParams, toQueryString } from "@/lib/search/params";
import { ResultList, ResultsSkeleton } from "./results";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const EMPTY_OPTIONS: FilterOptions = { categories: [], languages: [], transports: [], licenses: [], total: 0 };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = parseSearchParams(await searchParams);
  return { title: p.q ? `Search: ${p.q}` : "Explore MCP servers", robots: p.q || p.page > 1 ? { index: false, follow: true } : undefined };
}

export default async function SearchPage({ searchParams }: Props) {
  const params = parseSearchParams(await searchParams);
  const options = (await getFilterOptions()) ?? EMPTY_OPTIONS;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="sr-only">Search MCP servers</h1>
      <SearchBox initialQuery={params.q ?? ""} size="md" />

      <div className="mt-8 flex gap-8">
        <FiltersSidebar options={options} params={params} />
        <section className="min-w-0 flex-1" aria-label="Results">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ActiveChips params={params} options={options} />
            <div className="ml-auto flex items-center gap-3">
              <FiltersSheet options={options} params={params} />
              <SortSelect params={params} />
            </div>
          </div>
          {params.q && <div className="mt-4"><ModeBanner mode="keyword" /></div>}
          <div className="mt-6">
            <Suspense key={toQueryString(params)} fallback={<ResultsSkeleton />}>
              <ResultList params={params} catalogTotal={options.total} />
            </Suspense>
          </div>
        </section>
      </div>
    </div>
  );
}
