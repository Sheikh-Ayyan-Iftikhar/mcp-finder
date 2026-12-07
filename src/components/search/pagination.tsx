import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { toQueryString, type SearchParams } from "@/lib/search/params";

export function Pagination({ params, total, pageSize }: { params: SearchParams; total: number; pageSize: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => `/search${toQueryString(params, { page: p })}`;
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-between gap-4">
      {params.page > 1 ? (
        <Link href={href(params.page - 1)} rel="prev" className={cn(buttonVariants({ variant: "secondary" }))}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />Previous
        </Link>
      ) : <span />}
      <span className="text-sm text-muted-foreground" aria-live="polite">Page {params.page} of {pages}</span>
      {params.page < pages ? (
        <Link href={href(params.page + 1)} rel="next" className={cn(buttonVariants({ variant: "secondary" }))}>
          Next<ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : <span />}
    </nav>
  );
}
