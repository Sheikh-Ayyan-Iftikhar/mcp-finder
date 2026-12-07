export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p>
          Catalog data comes from the official MCP Registry. Fields labelled <span className="text-foreground">Inferred</span> are derived by
          rules, not verified. Fields marked <span className="text-foreground">Not available</span> have no source yet.
        </p>
        <p className="mt-2">Open source (MIT). Listing information is not a security audit.</p>
      </div>
    </footer>
  );
}
