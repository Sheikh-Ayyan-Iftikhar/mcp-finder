import { z } from "zod";

// Based on the official MCP Registry server.json / API response shape
// (https://modelcontextprotocol.io/registry/registry-aggregators). Schemas are
// deliberately tolerant of extra fields (the registry is in preview) but strict
// about the fields we depend on. Each entry is validated individually so one bad
// record never fails a whole page.

const envVar = z
  .object({
    name: z.string(),
    description: z.string().optional(),
    isRequired: z.boolean().optional(),
    isSecret: z.boolean().optional(),
    default: z.string().optional(),
    format: z.string().optional(),
  })
  .passthrough();

const header = z
  .object({
    name: z.string(),
    description: z.string().optional(),
    isRequired: z.boolean().optional(),
    isSecret: z.boolean().optional(),
  })
  .passthrough();

const registryPackage = z
  .object({
    registryType: z.string().min(1),
    identifier: z.string().min(1),
    version: z.string().optional(),
    runtimeHint: z.string().optional(),
    transport: z.object({ type: z.string() }).passthrough().optional(),
    environmentVariables: z.array(envVar).optional(),
    packageArguments: z.array(z.unknown()).optional(),
    runtimeArguments: z.array(z.unknown()).optional(),
  })
  .passthrough();

const remote = z
  .object({
    type: z.string().min(1),
    url: z.string().min(1),
    headers: z.array(header).optional(),
  })
  .passthrough();

const repository = z
  .object({
    url: z.string().min(1),
    source: z.string().optional(),
    id: z.string().optional(),
    subfolder: z.string().optional(),
  })
  .passthrough();

export const registryServerSchema = z
  .object({
    name: z.string().min(1),
    title: z.string().optional(),
    description: z.string().min(1),
    version: z.string().min(1),
    websiteUrl: z.string().optional(),
    repository: repository.optional(),
    packages: z.array(registryPackage).optional(),
    remotes: z.array(remote).optional(),
  })
  .passthrough();

export const registryEntrySchema = z.object({
  server: registryServerSchema,
  _meta: z.record(z.string(), z.unknown()).optional(),
});

export const registryPageSchema = z.object({
  servers: z.array(z.unknown()),
  metadata: z
    .object({
      count: z.number().optional(),
      nextCursor: z.string().nullish(),
    })
    .passthrough()
    .optional(),
});

export type RegistryEntry = z.infer<typeof registryEntrySchema>;
export type RegistryServer = z.infer<typeof registryServerSchema>;

export const OFFICIAL_META_KEY = "io.modelcontextprotocol.registry/official";

export interface OfficialMeta {
  status: "active" | "deprecated" | "deleted";
  publishedAt: string | null;
  updatedAt: string | null;
  isLatest: boolean | null;
}

const statusSchema = z.enum(["active", "deprecated", "deleted"]);

/** Reads registry-managed metadata. Tolerates both the namespaced and the older flat layout. */
export function readOfficialMeta(meta: Record<string, unknown> | undefined): OfficialMeta {
  const raw = (meta?.[OFFICIAL_META_KEY] ?? meta ?? {}) as Record<string, unknown>;
  const status = statusSchema.safeParse(raw.status);
  const ts = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
  return {
    status: status.success ? status.data : "active",
    publishedAt: ts(raw.publishedAt),
    updatedAt: ts(raw.updatedAt),
    isLatest: typeof raw.isLatest === "boolean" ? raw.isLatest : null,
  };
}
