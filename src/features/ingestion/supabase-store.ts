import type { SupabaseClient } from "@supabase/supabase-js";
import type { RegistryUpsertPayload } from "@/lib/registry/normalize";
import type { RunCounters, SyncState, SyncStore } from "./sync";

export class SupabaseSyncStore implements SyncStore {
  constructor(private readonly db: SupabaseClient) {}

  async getState(source: string): Promise<SyncState> {
    const { data, error } = await this.db.from("sync_state").select("*").eq("source", source).maybeSingle();
    if (error) throw new Error(`sync_state read failed: ${error.message}`);
    return {
      highWaterMark: data?.high_water_mark ?? null,
      resumeCursor: data?.resume_cursor ?? null,
      resumeUpdatedSince: data?.resume_updated_since ?? null,
    };
  }

  async saveProgress(
    source: string,
    p: { resumeCursor: string | null; resumeUpdatedSince: string | null; highWaterMark?: string; status: string; error?: string | null; success?: boolean },
  ): Promise<void> {
    const row: Record<string, unknown> = {
      source,
      resume_cursor: p.resumeCursor,
      resume_updated_since: p.resumeUpdatedSince,
      status: p.status,
      last_attempt_at: new Date().toISOString(),
      last_error: p.error ?? null,
    };
    if (p.highWaterMark) row.high_water_mark = p.highWaterMark;
    if (p.success) row.last_success_at = new Date().toISOString();
    const { error } = await this.db.from("sync_state").upsert(row, { onConflict: "source" });
    if (error) throw new Error(`sync_state write failed: ${error.message}`);
  }

  async startRun(source: string, mode: "full" | "incremental"): Promise<string> {
    const { data, error } = await this.db.from("sync_runs").insert({ source, mode }).select("id").single();
    if (error || !data) throw new Error(`sync_runs insert failed: ${error?.message}`);
    return data.id as string;
  }

  async finishRun(runId: string, status: "success" | "partial" | "failed", c: RunCounters, errors: unknown[]): Promise<void> {
    const { error } = await this.db
      .from("sync_runs")
      .update({
        status,
        finished_at: new Date().toISOString(),
        fetched: c.fetched,
        inserted: c.inserted,
        updated: c.updated,
        unchanged: c.unchanged,
        skipped_invalid: c.skippedInvalid,
        skipped_non_latest: c.skippedNonLatest,
        failed: c.failed,
        error_summary: errors,
      })
      .eq("id", runId);
    if (error) throw new Error(`sync_runs update failed: ${error.message}`);
  }

  async upsert(payload: RegistryUpsertPayload): Promise<"inserted" | "updated" | "unchanged"> {
    const { data, error } = await this.db.rpc("upsert_registry_entry", { payload });
    if (error) throw new Error(error.message);
    const action = (data as { action?: string } | null)?.action;
    if (action !== "inserted" && action !== "updated" && action !== "unchanged") throw new Error("unexpected upsert response");
    return action;
  }
}
