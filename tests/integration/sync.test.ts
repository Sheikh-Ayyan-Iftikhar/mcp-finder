import { describe, expect, it } from "vitest";
import { runRegistrySync } from "@/features/ingestion/sync";
import { RegistryTransientError, type FetchPageOptions, type RegistryPage } from "@/lib/registry/client";
import { createDb, PgliteSyncStore } from "./helpers";
import { entry, fixtureEntries } from "../fixtures/registry-entries";

/** Fake registry serving fixture pages and recording each request. */
function fakeRegistry(pages: unknown[][], opts: { failOnPage?: number; failTimes?: number } = {}) {
  const calls: FetchPageOptions[] = [];
  let failures = 0;
  const fetchPage = async (o: FetchPageOptions): Promise<RegistryPage> => {
    calls.push({ ...o });
    const idx = o.cursor ? Number(o.cursor) : 0;
    if (opts.failOnPage === idx && failures < (opts.failTimes ?? Infinity)) {
      failures++;
      throw new RegistryTransientError("Registry responded 503", 503);
    }
    const entries = pages[idx] ?? [];
    return { entries, nextCursor: idx + 1 < pages.length ? String(idx + 1) : null };
  };
  return { fetchPage, calls };
}

const count = async (db: Awaited<ReturnType<typeof createDb>>, sql = "select count(*) n from mcps") =>
  Number((await db.query<{ n: string }>(sql)).rows[0].n);

describe("registry sync pipeline", () => {
  it("full sync stores everything, then an incremental sync only asks for what changed", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    const reg = fakeRegistry([fixtureEntries.slice(0, 2), fixtureEntries.slice(2)]);

    const first = await runRegistrySync({ store, fetchPage: reg.fetchPage });
    expect(first.status).toBe("success");
    expect(first.mode).toBe("full");
    expect(first.counters).toMatchObject({ fetched: 4, inserted: 4, failed: 0 });
    expect(await count(db)).toBe(4);
    expect(reg.calls[0].updatedSince).toBeNull();

    // High-water mark = newest registry timestamp (2026-04-01), not our clock.
    expect(first.highWaterMark).toBe("2026-04-01T00:00:00.000Z");

    const reg2 = fakeRegistry([[entry({ name: "test.example/github-helper", description: "Now with more tools", repoUrl: "https://github.com/example/github-helper", updatedAt: "2026-06-01T00:00:00Z", packages: [] })]]);
    const second = await runRegistrySync({ store, fetchPage: reg2.fetchPage });
    expect(second.mode).toBe("incremental");
    // overlap window: 5 minutes before the stored high-water mark
    expect(reg2.calls[0].updatedSince).toBe("2026-03-31T23:55:00.000Z");
    expect(second.counters).toMatchObject({ updated: 1, inserted: 0 });
    expect(second.highWaterMark).toBe("2026-06-01T00:00:00.000Z");
    expect(await count(db)).toBe(4);

    const runs = await db.query<{ status: string; mode: string }>("select status, mode from sync_runs order by started_at");
    expect(runs.rows.map((r) => `${r.mode}:${r.status}`)).toEqual(["full:success", "incremental:success"]);
    await db.close();
  });

  it("re-running the same sync is idempotent (zero changes)", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    await runRegistrySync({ store, fetchPage: fakeRegistry([fixtureEntries]).fetchPage });
    const again = await runRegistrySync({ store, forceFull: true, fetchPage: fakeRegistry([fixtureEntries]).fetchPage });
    expect(again.counters).toMatchObject({ unchanged: 4, inserted: 0, updated: 0 });
    expect(await count(db)).toBe(4);
    await db.close();
  });

  it("a registry outage preserves previously valid records and does not advance the high-water mark", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    await runRegistrySync({ store, fetchPage: fakeRegistry([fixtureEntries]).fetchPage });
    const before = await db.query("select id, description, updated_at from mcps order by slug");
    const hwmBefore = (await store.getState("official_registry")).highWaterMark;

    const down = await runRegistrySync({ store, fetchPage: fakeRegistry([[]], { failOnPage: 0 }).fetchPage });
    expect(down.status).toBe("failed");
    expect(down.errors[0].scope).toBe("page:transient");

    expect(await db.query("select id, description, updated_at from mcps order by slug")).toEqual(before);
    expect(await count(db)).toBe(4);
    expect((await store.getState("official_registry")).highWaterMark).toBe(hwmBefore);
    const state = await db.query<{ status: string; last_error: string }>("select status, last_error from sync_state");
    expect(state.rows[0].status).toBe("failed");
    expect(state.rows[0].last_error).toContain("503");
    const run = await db.query<{ status: string }>("select status from sync_runs order by started_at desc limit 1");
    expect(run.rows[0].status).toBe("failed"); // failure is recorded, not swallowed
    await db.close();
  });

  it("an empty registry response never deletes or delists existing records", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    await runRegistrySync({ store, fetchPage: fakeRegistry([fixtureEntries]).fetchPage });
    const r = await runRegistrySync({ store, forceFull: true, fetchPage: fakeRegistry([[]]).fetchPage });
    expect(r.status).toBe("success");
    expect(await count(db)).toBe(4);
    expect(await count(db, "select count(*) n from mcps where status='active'")).toBe(4);
    await db.close();
  });

  it("failure mid-run keeps a resume cursor; the next run resumes from it and completes", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    const pages = [fixtureEntries.slice(0, 2), fixtureEntries.slice(2)];

    const broken = await runRegistrySync({ store, fetchPage: fakeRegistry(pages, { failOnPage: 1 }).fetchPage });
    expect(broken.status).toBe("partial");
    expect(broken.counters.inserted).toBe(2);
    expect(await count(db)).toBe(2); // page 1 stored, not rolled back
    expect((await store.getState("official_registry")).resumeCursor).toBe("1");
    expect((await store.getState("official_registry")).highWaterMark).toBeNull();

    const reg = fakeRegistry(pages);
    const resumed = await runRegistrySync({ store, fetchPage: reg.fetchPage });
    expect(reg.calls[0].cursor).toBe("1"); // did not start over
    expect(resumed.status).toBe("success");
    expect(await count(db)).toBe(4);
    expect((await store.getState("official_registry")).resumeCursor).toBeNull();
    await db.close();
  });

  it("invalid entries are skipped and logged without blocking valid ones or overwriting stored data", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    await runRegistrySync({ store, fetchPage: fakeRegistry([[fixtureEntries[0]]]).fetchPage });
    const stored = await db.query("select description from mcps where registry_name='test.example/postgres-tools'");

    const corruptedUpdate = { server: { name: "test.example/postgres-tools", version: "9.9.9" }, _meta: {} }; // missing description
    const r = await runRegistrySync({ store, forceFull: true, fetchPage: fakeRegistry([[corruptedUpdate, null, fixtureEntries[1]]]).fetchPage });
    expect(r.counters).toMatchObject({ skippedInvalid: 2, inserted: 1 });
    expect(r.errors.filter((e) => e.scope === "entry:invalid")).toHaveLength(2);
    expect(await db.query("select description from mcps where registry_name='test.example/postgres-tools'")).toEqual(stored);
    expect(r.status).toBe("success"); // permanent bad records must not wedge the pipeline
    await db.close();
  });

  it("a database failure on one entry does not abort the run, and the high-water mark is held back so it is retried", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db, (p) => p.registry_name === "test.example/slack-notifier");
    const r = await runRegistrySync({ store, fetchPage: fakeRegistry([fixtureEntries]).fetchPage });
    expect(r.counters).toMatchObject({ inserted: 3, failed: 1 });
    expect(r.status).toBe("partial");
    expect(r.errors.some((e) => e.scope === "entry:test.example/slack-notifier")).toBe(true);
    expect(r.highWaterMark).toBeNull(); // not advanced; next run re-reads
    expect(await count(db)).toBe(3);
    await db.close();
  });

  it("skips non-latest versions and soft-deletes entries the registry marks deleted", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    const r = await runRegistrySync({
      store,
      fetchPage: fakeRegistry([[entry({ name: "test.example/v", version: "1.0.0", isLatest: false }), entry({ name: "test.example/v", version: "2.0.0", description: "latest" })]]).fetchPage,
    });
    expect(r.counters).toMatchObject({ skippedNonLatest: 1, inserted: 1 });
    expect((await db.query<{ version: string }>("select version from mcps where registry_name='test.example/v'")).rows[0].version).toBe("2.0.0");

    await runRegistrySync({ store, forceFull: true, fetchPage: fakeRegistry([[entry({ name: "test.example/v", version: "2.0.0", description: "latest", status: "deleted", updatedAt: "2026-09-01T00:00:00Z" })]]).fetchPage });
    expect((await db.query<{ status: string }>("select status from mcps where registry_name='test.example/v'")).rows[0].status).toBe("deleted");
    expect(await count(db, "select count(*) n from mcps where registry_name='test.example/v'")).toBe(1);
    await db.close();
  });

  it("stops cleanly at the time budget (partial) and saves a cursor", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    let t = 0;
    const r = await runRegistrySync({
      store,
      timeBudgetMs: 1000,
      now: () => (t += 600), // each check advances the fake clock
      fetchPage: fakeRegistry([fixtureEntries.slice(0, 1), fixtureEntries.slice(1, 2), fixtureEntries.slice(2)]).fetchPage,
    });
    expect(r.status).toBe("partial");
    expect((await store.getState("official_registry")).resumeCursor).not.toBeNull();
    expect(await count(db)).toBeLessThan(4);
    await db.close();
  });

  it("deduplicates across sources: same repo+subfolder from a second source maps to the same record by registry name, never by fuzzy name", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    await runRegistrySync({ store, fetchPage: fakeRegistry([fixtureEntries]).fetchPage });
    // Same repository path, different spelling, delivered again: still one record, one repository row.
    await runRegistrySync({
      store,
      forceFull: true,
      fetchPage: fakeRegistry([[entry({ name: "test.example/github-helper", description: "Manage GitHub repositories, issues and pull requests", repoUrl: "git@github.com:Example/GitHub-Helper.git", packages: [{ registryType: "npm", identifier: "github-helper-mcp", version: "1.0.0", transport: { type: "stdio" } }], updatedAt: "2026-02-01T00:00:00Z" })]]).fetchPage,
    });
    expect(await count(db, "select count(*) n from mcp_repositories where url_normalized='github.com/example/github-helper'")).toBe(1);
    expect(await count(db)).toBe(4);
    await db.close();
  });
});

describe("search ranking over real SQL", () => {
  it("ranks a record matching all query terms above partial matches", async () => {
    const db = await createDb();
    const store = new PgliteSyncStore(db);
    await runRegistrySync({
      store,
      fetchPage: fakeRegistry([[
        entry({ name: "t/partial", description: "Query PostgreSQL databases" }),
        entry({ name: "t/full", description: "Manage GitHub repositories and issues" }),
        entry({ name: "t/other", description: "Manage GitHub repositories" }),
      ]]).fetchPage,
    });
    const r = await db.query<{ name: string }>("select name from search_mcps('github issues') order by rank desc");
    expect(r.rows[0].name).toBe("full");
    await db.close();
  });
});
