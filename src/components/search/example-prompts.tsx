import Link from "next/link";

const EXAMPLES = [
  "Manage GitHub repositories",
  "PostgreSQL database operations",
  "Browser testing and scraping",
  "Slack and GitHub together",
];

export function ExamplePrompts() {
  return (
    <ul className="flex flex-wrap justify-center gap-2" aria-label="Example searches">
      {EXAMPLES.map((q) => (
        <li key={q}>
          <Link
            href={`/search?q=${encodeURIComponent(q)}`}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
          >
            {q}
          </Link>
        </li>
      ))}
    </ul>
  );
}
