import { createHash } from "node:crypto";
import { CATEGORY_RULES } from "@/config/categories";
import { OFFICIAL_META_KEY, readOfficialMeta, registryEntrySchema, type RegistryEntry } from "./schema";

export const SOURCE_NAME = "official_registry";

export interface NormalizedRepository {
  url: string;
  url_normalized: string;
  subfolder: string | null;
  host: string | null;
  owner: string | null;
  repo: string | null;
}

export interface RegistryUpsertPayload {
  slug: string;
  registry_name: string;
  name: string;
  title: string | null;
  description: string;
  version: string;
  website_url: string | null;
  status: "active" | "deprecated" | "deleted";
  category_slug: string | null;
  published_at: string | null;
  source_updated_at: string | null;
  repository: NormalizedRepository | null;
  packages: Array<{
    registry_type: string;
    identifier: string;
    version: string | null;
    transport_type: string | null;
    runtime_hint: string | null;
    environment_variables: unknown[];
    package_arguments: unknown[];
    runtime_arguments: unknown[];
  }>;
  remotes: Array<{ transport_type: string; url: string; headers: unknown[] }>;
  field_provenance: Record<string, { provenance: "verified" | "inferred"; source: string }>;
  source: { name: string; external_id: string; source_url: string; source_hash: string; source_updated_at: string | null };
}

export type NormalizeResult =
  | { kind: "ok"; payload: RegistryUpsertPayload; updatedAt: string | null }
  | { kind: "skipped_non_latest" }
  | { kind: "invalid"; reason: string };

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "mcp"
  );
}

/**
 * Canonical repository identity used for cross-source deduplication:
 * lowercase host/owner/repo, no scheme, `www.`, `.git` suffix or trailing slash.
 * The subfolder is part of the identity because monorepos host many distinct servers.
 */
export function normalizeRepoUrl(raw: string, subfolder?: string | null): NormalizedRepository | null {
  let candidate = raw.trim();
  const sshMatch = candidate.match(/^git@([^:]+):(.+)$/);
  if (sshMatch) candidate = `https://${sshMatch[1]}/${sshMatch[2]}`;
  if (!/^[a-z]+:\/\//i.test(candidate)) candidate = `https://${candidate}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0].toLowerCase();
  const repo = parts[1].replace(/\.git$/i, "").toLowerCase();
  const sub = subfolder ? subfolder.replace(/^\/+|\/+$/g, "") : null;
  return {
    url: raw.trim(),
    url_normalized: `${host}/${owner}/${repo}`,
    subfolder: sub || null,
    host,
    owner,
    repo,
  };
}

function displayName(registryName: string, title?: string): string {
  if (title?.trim()) return title.trim();
  const last = registryName.split("/").pop() ?? registryName;
  return last;
}

export function inferCategory(text: string): string | null {
  const hay = ` ${text.toLowerCase()} `;
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      const re = new RegExp(`(^|[^a-z0-9])${kw.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^a-z0-9]|$)`);
      if (re.test(hay)) return rule.slug;
    }
  }
  return null;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function hashEntry(entry: RegistryEntry): string {
  const official = entry._meta?.[OFFICIAL_META_KEY] ?? entry._meta ?? null;
  return createHash("sha256").update(stableStringify({ server: entry.server, official })).digest("hex");
}

/** Validates one raw registry entry and converts it to the payload for upsert_registry_entry(). */
export function normalizeEntry(raw: unknown, baseUrl = "https://registry.modelcontextprotocol.io"): NormalizeResult {
  const parsed = registryEntrySchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { kind: "invalid", reason: `${issue?.path.join(".") || "entry"}: ${issue?.message ?? "invalid"}` };
  }
  const entry = parsed.data;
  const s = entry.server;
  const meta = readOfficialMeta(entry._meta);
  if (meta.isLatest === false) return { kind: "skipped_non_latest" };

  const repository = s.repository ? normalizeRepoUrl(s.repository.url, s.repository.subfolder) : null;
  const categorySlug = inferCategory(`${s.title ?? ""} ${s.name} ${s.description}`);

  const provenance: RegistryUpsertPayload["field_provenance"] = {
    name: { provenance: "verified", source: SOURCE_NAME },
    description: { provenance: "verified", source: SOURCE_NAME },
    version: { provenance: "verified", source: SOURCE_NAME },
    packages: { provenance: "verified", source: SOURCE_NAME },
    remotes: { provenance: "verified", source: SOURCE_NAME },
    status: { provenance: "verified", source: SOURCE_NAME },
  };
  if (repository) provenance.repository = { provenance: "verified", source: SOURCE_NAME };
  if (categorySlug) provenance.category = { provenance: "inferred", source: "keyword-rules" };

  const payload: RegistryUpsertPayload = {
    slug: slugify(s.name),
    registry_name: s.name,
    name: displayName(s.name, s.title),
    title: s.title?.trim() || null,
    description: s.description,
    version: s.version,
    website_url: s.websiteUrl || null,
    status: meta.status,
    category_slug: categorySlug,
    published_at: meta.publishedAt,
    source_updated_at: meta.updatedAt,
    repository,
    packages: (s.packages ?? []).map((p) => ({
      registry_type: p.registryType,
      identifier: p.identifier,
      version: p.version ?? null,
      transport_type: p.transport?.type ?? null,
      runtime_hint: p.runtimeHint ?? null,
      environment_variables: p.environmentVariables ?? [],
      package_arguments: p.packageArguments ?? [],
      runtime_arguments: p.runtimeArguments ?? [],
    })),
    remotes: (s.remotes ?? []).map((r) => ({ transport_type: r.type, url: r.url, headers: r.headers ?? [] })),
    field_provenance: provenance,
    source: {
      name: SOURCE_NAME,
      external_id: s.name,
      source_url: `${baseUrl}/v0.1/servers/${encodeURIComponent(s.name)}/versions/latest`,
      source_hash: hashEntry(entry),
      source_updated_at: meta.updatedAt,
    },
  };
  return { kind: "ok", payload, updatedAt: meta.updatedAt };
}
