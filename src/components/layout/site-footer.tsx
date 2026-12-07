export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p>
          Catalog data comes from the official MCP Registry. Fields labelled <span className="text-foreground">Inferred</span> are derived by
          rules, not verified. Fields marked <span className="text-foreground">Not available</span> have no source yet.
        </p>
        <p className="mt-2">Open source (MIT). Listing information is not a security audit.</p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          <a className="text-foreground underline-offset-4 hover:underline" href="https://github.com/Sheikh-Ayyan-Iftikhar/mcp-finder" target="_blank" rel="noopener noreferrer">GitHub repo</a>
          <a className="text-foreground underline-offset-4 hover:underline" href="https://github.com/Sheikh-Ayyan-Iftikhar/mcp-finder/issues" target="_blank" rel="noopener noreferrer">Issues / contribute</a>
          <a className="text-foreground underline-offset-4 hover:underline" href="https://github.com/modelcontextprotocol/registry" target="_blank" rel="noopener noreferrer">Official MCP Registry</a>
        </p>
      </div>
    </footer>
  );
}
