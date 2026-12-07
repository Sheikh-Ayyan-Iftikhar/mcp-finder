import { describe, expect, it } from "vitest";
import { normalizeEntry } from "@/lib/registry/normalize";
import { createDb } from "./helpers";
import { entry, fixtureEntries } from "../fixtures/registry-entries";

async function seeded() {
  const db = await createDb({ withRls: true });
  for (const e of [...fixtureEntries, entry({ name: "test.example/removed", status: "deleted" })]) {
    const r = normalizeEntry(e);
    if (r.kind === "ok") await db.query("select upsert_registry_entry($1::jsonb)", [JSON.stringify(r.payload)]);
  }
  await db.exec("insert into sync_state (source, status, last_error) values ('official_registry', 'failed', 'internal detail')");
  return db;
}

describe("Row Level Security and privileges (migration 0002)", () => {
  it("anon can search and read public catalog data, but never deleted records", async () => {
    const db = await seeded();
    await db.exec("set role anon");
    const rows = (await db.query<{ name: string }>("select name from search_mcps()")).rows;
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.name)).not.toContain("removed");
    const direct = await db.query("select * from mcps where registry_name='test.example/removed'");
    expect(direct.rows).toHaveLength(0);
    await db.exec("reset role");
    await db.close();
  });

  it("anon cannot write catalog tables or call the ingestion function", async () => {
    const db = await seeded();
    await db.exec("set role anon");
    await expect(db.query("insert into mcps (slug, name) values ('evil','evil')")).rejects.toThrow();
    await expect(db.query("update mcps set description='pwned'")).rejects.toThrow();
    await expect(db.query("delete from mcps")).rejects.toThrow();
    await expect(db.query("select upsert_registry_entry('{}'::jsonb)")).rejects.toThrow(/permission denied/i);
    await db.exec("reset role");
    expect(Number((await db.query<{ n: string }>("select count(*) n from mcps")).rows[0].n)).toBe(5);
    await db.close();
  });

  it("sync state and run logs are invisible to anon and authenticated", async () => {
    const db = await seeded();
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role}`);
      const r = await db.query("select * from sync_state").catch(() => ({ rows: [] }));
      expect(r.rows).toHaveLength(0);
      await db.exec("reset role");
    }
    await db.close();
  });

  it("service_role can call the ingestion function", async () => {
    const db = await seeded();
    await db.exec("set role service_role");
    const r = await db.query<{ r: { action: string } }>("select upsert_registry_entry($1::jsonb) as r", [JSON.stringify((normalizeEntry(entry({ name: "test.example/new", description: "d" })) as { payload: unknown }).payload)]);
    expect(r.rows[0].r.action).toBe("inserted");
    await db.exec("reset role");
    await db.close();
  });
});
