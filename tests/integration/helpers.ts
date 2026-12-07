import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import type { RunCounters, SyncState, SyncStore } from "@/features/ingestion/sync";
import type { RegistryUpsertPayload } from "@/lib/registry/normalize";

const migrations = path.resolve(__dirname, "../../supabase/migrations");

export async function createDb(opts: { withRls?: boolean } = {}) {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(readFileSync(path.join(migrations, "0001_core_catalog.sql"), "utf8"));
  if (opts.withRls) {
    // Local stand-ins for Supabase's roles so the real RLS migration can be applied and tested.
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
      grant usage on schema public to anon, authenticated, service_role;
      grant select on all tables in schema public to anon, authenticated;
      grant all on all tables in schema public to service_role;
    `);
    await db.exec(readFileSync(path.join(migrations, "0002_rls_and_grants.sql"), "utf8"));
  }
  return db;
}

/** SyncStore backed by PGlite, executing the SAME SQL function production calls via RPC. */
export class PgliteSyncStore implements SyncStore {
  constructor(readonly db: PGlite, private failOn: (p: RegistryUpsertPayload) => boolean = () => false) {}

  async getState(source: string): Promise<SyncState> {
    const r = await this.db.query<{ high_water_mark: string | null; resume_cursor: string | null; resume_updated_since: string | null }>(
      "select high_water_mark, resume_cursor, resume_updated_since from sync_state where source = $1",
      [source],
    );
    const row = r.rows[0];
    return {
      highWaterMark: row?.high_water_mark ? new Date(row.high_water_mark).toISOString() : null,
      resumeCursor: row?.resume_cursor ?? null,
      resumeUpdatedSince: row?.resume_updated_since ? new Date(row.resume_updated_since).toISOString() : null,
    };
  }

  async saveProgress(source: string, p: Parameters<SyncStore["saveProgress"]>[1]) {
    await this.db.query(
      `insert into sync_state (source, resume_cursor, resume_updated_since, status, last_attempt_at, last_error, high_water_mark, last_success_at)
       values ($1, $2, $3, $4, now(), $5, $6, case when $7::boolean then now() end)
       on conflict (source) do update set
         resume_cursor = excluded.resume_cursor,
         resume_updated_since = excluded.resume_updated_since,
         status = excluded.status,
         last_attempt_at = now(),
         last_error = excluded.last_error,
         high_water_mark = coalesce($6, sync_state.high_water_mark),
         last_success_at = case when $7::boolean then now() else sync_state.last_success_at end`,
      [source, p.resumeCursor, p.resumeUpdatedSince, p.status, p.error ?? null, p.highWaterMark ?? null, p.success ?? false],
    );
  }

  async startRun(source: string, mode: "full" | "incremental") {
    const r = await this.db.query<{ id: string }>("insert into sync_runs (source, mode) values ($1, $2) returning id", [source, mode]);
    return r.rows[0].id;
  }

  async finishRun(runId: string, status: string, c: RunCounters, errors: unknown[]) {
    await this.db.query(
      `update sync_runs set status=$2, finished_at=now(), fetched=$3, inserted=$4, updated=$5, unchanged=$6,
         skipped_invalid=$7, skipped_non_latest=$8, failed=$9, error_summary=$10::jsonb where id=$1`,
      [runId, status, c.fetched, c.inserted, c.updated, c.unchanged, c.skippedInvalid, c.skippedNonLatest, c.failed, JSON.stringify(errors)],
    );
  }

  async upsert(payload: RegistryUpsertPayload) {
    if (this.failOn(payload)) throw new Error("simulated database failure");
    const r = await this.db.query<{ r: { action: "inserted" | "updated" | "unchanged" } }>("select upsert_registry_entry($1::jsonb) as r", [JSON.stringify(payload)]);
    return r.rows[0].r.action;
  }
}
