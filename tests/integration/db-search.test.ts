import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { normalizeEntry } from "@/lib/registry/normalize";
import { createDb } from "./helpers";
import { entry, fixtureEntries, npmStdio } from "../fixtures/registry-entries";

let db: PGlite;

async function upsert(raw: unknown) {
  const r = normalizeEntry(raw);
  if (r.kind !== "ok") throw new Error(`fixture invalid: ${JSON.stringify(r)}`);
  const res = await db.query<{ r: { action: string; id: string } }>("select upsert_registry_entry($1::jsonb) as r", [JSON.stringify(r.payload)]);
  return res.rows[0].r;
}

async function search(args: Partial<{ q: string; category: string; language: string; transport: string; license: string; unknown: boolean; sort: string; limit: number; offset: number }> = {}) {
  const r = await db.query<{ name: string; slug: string; total_count: string; rank: number; transports: string[]; language: string | null; stars: number | null }>(
    "select * from search_mcps($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [args.q ?? null, args.category ?? null, args.language ?? null, args.transport ?? null, args.license ?? null, args.unknown ?? true, args.sort ?? "relevance", args.limit ?? 20, args.offset ?? 0],
  );
  return r.rows;
}

beforeAll(async () => {
  db = await createDb();
  for (const e of fixtureEntries) await upsert(e);
});
afterAll(async () => db.close());

describe("migration", () => {
  it("creates the schema and ships NO catalog records", async () => {
    const fresh = await createDb();
    const n = await fresh.query<{ n: string }>("select count(*) n from mcps");
    expect(Number(n.rows[0].n)).toBe(0);
    const cats = await fresh.query<{ n: string }>("select count(*) n from mcp_categories");
    expect(Number(cats.rows[0].n)).toBeGreaterThan(0); // taxonomy labels only
    await fresh.close();
  });
});

describe("search_mcps: keyword search (no AI involved)", () => {
  it("finds by description keywords", async () => {
    const rows = await search({ q: "github repositories" });
    expect(rows[0].name).toBe("github-helper");
  });
  it("finds PostgreSQL by a natural-language-ish query", async () => {
    const rows = await search({ q: "I need an MCP for PostgreSQL database operations" });
    expect(rows.map((r) => r.name)).toContain("Postgres Tools");
  });
  it("tolerates typos via trigram similarity", async () => {
    const rows = await search({ q: "githb-helper" });
    expect(rows.map((r) => r.name)).toContain("github-helper");
  });
  it("returns an empty list (not an error) when nothing matches", async () => {
    expect(await search({ q: "zzzzqqqq nonexistent" })).toEqual([]);
  });
  it("browses everything with no query", async () => {
    const rows = await search({});
    expect(rows).toHaveLength(4);
    expect(Number(rows[0].total_count)).toBe(4);
  });
  it("is safe against SQL/tsquery special characters", async () => {
    for (const q of ["'; drop table mcps; --", "a & | ! ( ) :*", "\\", "%_"]) {
      await expect(search({ q })).resolves.toBeDefined();
    }
    expect(Number((await db.query<{ n: string }>("select count(*) n from mcps")).rows[0].n)).toBe(4);
  });
});

describe("filters, sorting, pagination", () => {
  it("filters by category (inferred) and by transport (registry data)", async () => {
    expect((await search({ category: "databases", unknown: false })).map((r) => r.name)).toEqual(["Postgres Tools"]);
    const http = await search({ transport: "streamable-http", unknown: false });
    expect(http.map((r) => r.name)).toEqual(["browser-tester"]);
    expect((await search({ transport: "stdio", unknown: false })).map((r) => r.name).sort()).toEqual(["Postgres Tools", "github-helper", "slack-notifier"].sort());
  });
  it("language filter: unknown rows are included by default, excluded on request", async () => {
    // No GitHub enrichment has run, so language is genuinely unknown for every record.
    expect(await search({ language: "TypeScript", unknown: true })).toHaveLength(4);
    expect(await search({ language: "TypeScript", unknown: false })).toHaveLength(0);
  });
  it("uses enriched language when present (case-insensitive)", async () => {
    await db.exec("update mcp_repositories set language='TypeScript', stars=42, enriched_at=now() where url_normalized='github.com/example/github-helper'");
    const strict = await search({ language: "typescript", unknown: false });
    expect(strict.map((r) => r.name)).toEqual(["github-helper"]);
    expect(strict[0].stars).toBe(42);
  });
  it("freshness sort uses the registry's updatedAt", async () => {
    const rows = await search({ sort: "freshness" });
    expect(rows[0].name).toBe("browser-tester"); // updated 2026-04
    expect(rows[rows.length - 1].name).toBe("slack-notifier"); // 2026-01
  });
  it("popularity sort puts unknown stars last", async () => {
    const rows = await search({ sort: "popularity" });
    expect(rows[0].name).toBe("github-helper");
    expect(rows[0].stars).toBe(42);
  });
  it("paginates server-side with a stable total", async () => {
    const p1 = await search({ sort: "freshness", limit: 2, offset: 0 });
    const p2 = await search({ sort: "freshness", limit: 2, offset: 2 });
    expect(p1).toHaveLength(2);
    expect(p2).toHaveLength(2);
    expect(new Set([...p1, ...p2].map((r) => r.slug)).size).toBe(4);
    expect(Number(p1[0].total_count)).toBe(4);
    expect(await search({ limit: 2, offset: 100 })).toEqual([]);
  });
  it("clamps limit and ignores negative offset", async () => {
    expect((await search({ limit: 1000 })).length).toBeLessThanOrEqual(100);
    expect((await search({ limit: -5 })).length).toBe(1);
    expect((await search({ offset: -10 })).length).toBeGreaterThan(0);
  });
  it("excludes deleted records from results", async () => {
    const { id } = await upsert(entry({ name: "test.example/gone", description: "Temporary", updatedAt: "2026-05-01T00:00:00Z" }));
    expect((await search({ q: "gone" })).some((r) => r.name === "gone")).toBe(true);
    await upsert(entry({ name: "test.example/gone", description: "Temporary", status: "deleted", updatedAt: "2026-05-02T00:00:00Z" }));
    expect((await search({ q: "gone" })).some((r) => r.name === "gone")).toBe(false);
    const row = await db.query<{ status: string }>("select status from mcps where id=$1", [id]);
    expect(row.rows[0].status).toBe("deleted"); // soft delete, row preserved
  });
});

describe("filter_options and suggest_mcps", () => {
  it("reports only values that exist in the data", async () => {
    const r = await db.query<{ o: { categories: Array<{ slug: string }>; transports: Array<{ value: string }>; languages: unknown[]; total: number } }>("select filter_options() as o");
    const o = r.rows[0].o;
    expect(o.total).toBe(4);
    expect(o.transports.map((t) => t.value).sort()).toEqual(["stdio", "streamable-http"]);
    expect(o.categories.length).toBeGreaterThan(0);
    expect(o.languages.map((l) => (l as { value: string }).value)).toEqual(["TypeScript"]);
  });
  it("suggests by name and needs 2+ chars", async () => {
    expect((await db.query("select * from suggest_mcps('postg')")).rows.map((r) => (r as { name: string }).name)).toContain("Postgres Tools");
    expect((await db.query("select * from suggest_mcps('p')")).rows).toHaveLength(0);
  });
});

describe("upsert_registry_entry", () => {
  it("is idempotent: same payload twice yields 'unchanged'", async () => {
    const e = entry({ name: "test.example/idem", description: "Idempotent", packages: [npmStdio("idem-mcp")] });
    expect((await upsert(e)).action).toBe("inserted");
    expect((await upsert(e)).action).toBe("unchanged");
    const n = await db.query<{ n: string }>("select count(*) n from mcps where registry_name='test.example/idem'");
    expect(Number(n.rows[0].n)).toBe(1);
  });
  it("updates in place when content changes and replaces packages as a set", async () => {
    await upsert(entry({ name: "test.example/chg", description: "v1", packages: [npmStdio("a"), npmStdio("b")] }));
    expect((await upsert(entry({ name: "test.example/chg", description: "v2", version: "2.0.0", packages: [npmStdio("a")] }))).action).toBe("updated");
    const m = await db.query<{ description: string; version: string }>("select description, version from mcps where registry_name='test.example/chg'");
    expect(m.rows[0]).toEqual({ description: "v2", version: "2.0.0" });
    const p = await db.query<{ n: string }>("select count(*) n from mcp_packages pk join mcps m on m.id=pk.mcp_id where m.registry_name='test.example/chg'");
    expect(Number(p.rows[0].n)).toBe(1);
  });
  it("monorepo servers sharing a repo URL stay separate records", async () => {
    const r = await db.query<{ n: string }>("select count(distinct mcp_id) n from mcp_repositories where url_normalized='github.com/example/mcp-servers'");
    expect(Number(r.rows[0].n)).toBe(2); // postgres-tools (src/postgres) + browser-tester (src/browser)
  });
  it("never overwrites GitHub enrichment when the registry entry updates", async () => {
    await upsert(entry({ name: "test.example/enr", description: "x", repoUrl: "https://github.com/e/enr" }));
    await db.exec("update mcp_repositories set stars=99, language='Go', enriched_at=now() where url_normalized='github.com/e/enr'");
    await upsert(entry({ name: "test.example/enr", description: "changed", repoUrl: "https://github.com/e/enr" }));
    const r = await db.query<{ stars: number; language: string }>("select stars, language from mcp_repositories where url_normalized='github.com/e/enr'");
    expect(r.rows[0]).toEqual({ stars: 99, language: "Go" });
  });
  it("generates unique slugs on collision", async () => {
    const a = await upsert(entry({ name: "a.b/c", description: "one" }));
    const b = await upsert(entry({ name: "a-b/c", description: "two" })); // slugifies identically
    expect(a.id).not.toBe(b.id);
    const s = await db.query<{ slug: string }>("select slug from mcps where id in ($1,$2) order by slug", [a.id, b.id]);
    expect(new Set(s.rows.map((r) => r.slug)).size).toBe(2);
  });
  it("rejects payloads missing required fields without writing anything", async () => {
    const before = Number((await db.query<{ n: string }>("select count(*) n from mcps")).rows[0].n);
    await expect(db.query("select upsert_registry_entry($1::jsonb)", [JSON.stringify({ description: "no name" })])).rejects.toThrow();
    expect(Number((await db.query<{ n: string }>("select count(*) n from mcps")).rows[0].n)).toBe(before);
  });
  it("is atomic: a failure mid-function leaves no partial row", async () => {
    const before = Number((await db.query<{ n: string }>("select count(*) n from mcps")).rows[0].n);
    const r = normalizeEntry(entry({ name: "test.example/atomic", description: "x", packages: [npmStdio("p")] }));
    if (r.kind !== "ok") throw new Error("bad fixture");
    const bad = { ...r.payload, published_at: "not-a-timestamp" };
    await expect(db.query("select upsert_registry_entry($1::jsonb)", [JSON.stringify(bad)])).rejects.toThrow();
    expect(Number((await db.query<{ n: string }>("select count(*) n from mcps")).rows[0].n)).toBe(before);
  });
});
