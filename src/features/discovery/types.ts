export interface McpListItem {
  id: string;
  slug: string;
  name: string;
  title: string | null;
  description: string | null;
  status: "active" | "deprecated" | "deleted";
  category_slug: string | null;
  category_name: string | null;
  language: string | null;
  license: string | null;
  stars: number | null;
  last_commit_at: string | null;
  repository_url: string | null;
  transports: string[];
  registry_types: string[];
  source_updated_at: string | null;
  published_at: string | null;
  rank: number;
  total_count: number;
}

export interface McpPackage {
  registry_type: string;
  identifier: string;
  version: string | null;
  transport_type: string | null;
  runtime_hint: string | null;
  environment_variables: Array<Record<string, unknown>>;
  package_arguments: Array<unknown>;
  runtime_arguments: Array<unknown>;
}

export interface McpRemote {
  transport_type: string;
  url: string;
  headers: Array<Record<string, unknown>>;
}

export interface McpDetail extends McpListItem {
  registry_name: string;
  version: string;
  website_url: string | null;
  repository: {
    url: string;
    url_normalized: string;
    subfolder: string | null;
    host: string | null;
    owner: string | null;
    repo: string | null;
  } | null;
  packages: McpPackage[];
  remotes: McpRemote[];
  field_provenance: Record<string, { provenance: string; source: string }>;
  source: { name: string; external_id: string; source_url: string; source_updated_at: string | null };
}

export interface FilterOptions {
  categories: Array<{ slug: string; name: string; count: number }>;
  languages: Array<{ value: string; count: number }>;
  transports: Array<{ value: string; count: number }>;
  licenses: Array<{ value: string; count: number }>;
  total: number;
}

/**
 * Which engine produced the results. Only "keyword" exists today: semantic search needs
 * embeddings AND a configured AI provider, neither of which is implemented yet, so the UI
 * must never claim otherwise.
 */
export type SearchMode = "keyword" | "browse";

export type SearchOutcome =
  | { status: "ok"; mode: SearchMode; items: McpListItem[]; total: number; page: number; pageSize: number }
  | { status: "unconfigured" }
  | { status: "error"; message: string };
