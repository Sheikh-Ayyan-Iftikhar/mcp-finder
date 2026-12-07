import { describe, expect, it } from "vitest";
import { hashEntry, inferCategory, normalizeEntry, normalizeRepoUrl, slugify } from "@/lib/registry/normalize";
import { readOfficialMeta, registryEntrySchema } from "@/lib/registry/schema";
import { entry, npmStdio } from "../fixtures/registry-entries";

describe("normalizeRepoUrl (dedup identity)", () => {
  it("treats common URL spellings as the same repository", () => {
    const variants = [
      "https://github.com/Owner/Repo",
      "https://github.com/owner/repo.git",
      "http://www.github.com/OWNER/REPO/",
      "git@github.com:owner/repo.git",
      "github.com/owner/repo",
    ];
    const keys = variants.map((v) => normalizeRepoUrl(v)?.url_normalized);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe("github.com/owner/repo");
  });
  it("keeps the subfolder so monorepo servers stay distinct", () => {
    const a = normalizeRepoUrl("https://github.com/o/mono", "src/a");
    const b = normalizeRepoUrl("https://github.com/o/mono", "/src/b/");
    expect(a?.url_normalized).toBe(b?.url_normalized);
    expect(a?.subfolder).toBe("src/a");
    expect(b?.subfolder).toBe("src/b");
  });
  it("returns null for unusable input", () => {
    expect(normalizeRepoUrl("not a url at all")).toBeNull();
    expect(normalizeRepoUrl("https://github.com/only-owner")).toBeNull();
    expect(normalizeRepoUrl("ftp://github.com/a/b")).toBeNull();
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("io.github.User/My_Server")).toBe("io-github-user-my-server");
    expect(slugify("///")).toBe("mcp");
  });
});

describe("inferCategory", () => {
  it("infers by keyword with word boundaries", () => {
    expect(inferCategory("Run SQL queries in PostgreSQL")).toBe("databases");
    expect(inferCategory("Automate browser testing")).toBe("browser-automation");
    expect(inferCategory("Send Slack messages")).toBe("communication");
  });
  it("returns null rather than guessing", () => {
    expect(inferCategory("A thing that does stuff")).toBeNull();
    expect(inferCategory("digital")).not.toBe("developer-tools"); // 'git' must not match inside 'digital'
  });
});

describe("readOfficialMeta", () => {
  it("reads the namespaced layout and the flat layout", () => {
    const ns = readOfficialMeta({ "io.modelcontextprotocol.registry/official": { status: "deprecated", updatedAt: "2026-01-01T00:00:00Z", isLatest: true } });
    expect(ns).toMatchObject({ status: "deprecated", updatedAt: "2026-01-01T00:00:00Z", isLatest: true });
    expect(readOfficialMeta({ status: "deleted" }).status).toBe("deleted");
  });
  it("defaults safely when meta is missing or malformed", () => {
    expect(readOfficialMeta(undefined)).toEqual({ status: "active", publishedAt: null, updatedAt: null, isLatest: null });
    expect(readOfficialMeta({ status: "weird", updatedAt: "nope" })).toMatchObject({ status: "active", updatedAt: null });
  });
});

describe("normalizeEntry", () => {
  it("normalizes a valid entry and marks provenance", () => {
    const r = normalizeEntry(entry({ name: "test.example/pg", description: "Query PostgreSQL", repoUrl: "https://github.com/Ex/pg.git", packages: [npmStdio("pg-mcp", [{ name: "DATABASE_URL", isSecret: true }])] }));
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    const p = r.payload;
    expect(p.name).toBe("pg");
    expect(p.repository?.url_normalized).toBe("github.com/ex/pg");
    expect(p.packages[0]).toMatchObject({ registry_type: "npm", identifier: "pg-mcp", transport_type: "stdio" });
    expect(p.field_provenance.description.provenance).toBe("verified");
    expect(p.field_provenance.category).toEqual({ provenance: "inferred", source: "keyword-rules" });
    expect(p.category_slug).toBe("databases");
  });
  it("does not claim a category provenance when none was inferred", () => {
    const r = normalizeEntry(entry({ name: "test.example/zzz", description: "Does stuff" }));
    expect(r.kind === "ok" && r.payload.field_provenance.category).toBeFalsy();
  });
  it("reports invalid entries with a reason instead of throwing", () => {
    expect(normalizeEntry({ server: { name: "x" } }).kind).toBe("invalid");
    expect(normalizeEntry(null).kind).toBe("invalid");
    expect(normalizeEntry({ server: { name: "", description: "d", version: "1" } }).kind).toBe("invalid");
  });
  it("skips non-latest versions", () => {
    expect(normalizeEntry(entry({ name: "test.example/old", isLatest: false })).kind).toBe("skipped_non_latest");
  });
  it("hash is stable across key order and changes when content changes", () => {
    const a = registryEntrySchema.parse(entry({ name: "n", description: "d" }));
    const b = registryEntrySchema.parse(JSON.parse(JSON.stringify(entry({ name: "n", description: "d" }))));
    expect(hashEntry(a)).toBe(hashEntry(b));
    expect(hashEntry(a)).not.toBe(hashEntry(registryEntrySchema.parse(entry({ name: "n", description: "changed" }))));
  });
});
