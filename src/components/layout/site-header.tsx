import Link from "next/link";
import { Search, GitCompareArrows, Heart } from "lucide-react";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" prefetch={false} className="flex items-center gap-2 rounded-md font-semibold tracking-tight">
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-md bg-accent font-mono text-sm font-medium text-accent-foreground">
            M
          </span>
          MCP Discovery
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-1">
          <Link href="/search" prefetch={false} className="flex h-11 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </Link>
          <Link href="/compare" prefetch={false} className="flex h-11 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground">
            <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Compare</span>
          </Link>
          <Link href="/favorites" prefetch={false} className="flex h-11 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground">
            <Heart className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Saved</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
