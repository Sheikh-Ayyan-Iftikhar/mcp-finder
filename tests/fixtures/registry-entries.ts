// TEST FIXTURES ONLY. Synthetic records shaped like the official registry's API entries.
// They exist to test parsing, dedup and sync behaviour and are never loaded outside tests.

const OFFICIAL = "io.modelcontextprotocol.registry/official";

export function entry(over: {
  name: string;
  description?: string;
  version?: string;
  title?: string;
  repoUrl?: string;
  subfolder?: string;
  updatedAt?: string;
  publishedAt?: string;
  status?: string;
  isLatest?: boolean;
  packages?: unknown[];
  remotes?: unknown[];
}) {
  return {
    server: {
      name: over.name,
      ...(over.title ? { title: over.title } : {}),
      description: over.description ?? "Test fixture server",
      version: over.version ?? "1.0.0",
      ...(over.repoUrl ? { repository: { url: over.repoUrl, source: "github", ...(over.subfolder ? { subfolder: over.subfolder } : {}) } } : {}),
      ...(over.packages ? { packages: over.packages } : {}),
      ...(over.remotes ? { remotes: over.remotes } : {}),
    },
    _meta: {
      [OFFICIAL]: {
        status: over.status ?? "active",
        publishedAt: over.publishedAt ?? "2026-01-01T00:00:00Z",
        updatedAt: over.updatedAt ?? "2026-01-02T00:00:00Z",
        isLatest: over.isLatest ?? true,
      },
    },
  };
}

export const npmStdio = (identifier: string, env: unknown[] = []) => ({
  registryType: "npm",
  identifier,
  version: "1.0.0",
  transport: { type: "stdio" },
  environmentVariables: env,
});

export const fixtureEntries = [
  entry({
    name: "test.example/postgres-tools",
    title: "Postgres Tools",
    description: "Run SQL queries and inspect schemas in PostgreSQL databases",
    repoUrl: "https://github.com/Example/mcp-servers.git",
    subfolder: "src/postgres",
    packages: [npmStdio("@example/postgres-mcp", [{ name: "DATABASE_URL", isRequired: true, isSecret: true }])],
    updatedAt: "2026-03-01T00:00:00Z",
  }),
  entry({
    name: "test.example/github-helper",
    description: "Manage GitHub repositories, issues and pull requests",
    repoUrl: "https://github.com/example/github-helper",
    packages: [npmStdio("github-helper-mcp")],
    updatedAt: "2026-02-01T00:00:00Z",
  }),
  entry({
    name: "test.example/browser-tester",
    description: "Automate browser testing and scraping with Playwright",
    repoUrl: "https://github.com/example/mcp-servers",
    subfolder: "src/browser",
    remotes: [{ type: "streamable-http", url: "https://mcp.example.test/browser" }],
    updatedAt: "2026-04-01T00:00:00Z",
  }),
  entry({
    name: "test.example/slack-notifier",
    description: "Send and read Slack messages",
    packages: [npmStdio("slack-notifier-mcp")],
    updatedAt: "2026-01-15T00:00:00Z",
  }),
];
