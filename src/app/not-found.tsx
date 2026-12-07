import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">That page does not exist.</p>
      <Link href="/search" className="mt-6 inline-flex min-h-11 items-center text-accent underline underline-offset-4">Search MCP servers</Link>
    </div>
  );
}
