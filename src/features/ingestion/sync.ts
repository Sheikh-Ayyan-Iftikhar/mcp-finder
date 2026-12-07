import { fetchRegistryPage, RegistryPermanentError, type FetchPageOptions, type RegistryPage } from "@/lib/registry/client";
import { normalizeEntry, SOURCE_NAME, type RegistryUpsertPayload } from "@/lib/registry/normalize";

export interface SyncState {
  highWaterMark: string | null;
  resumeCursor: string | null;
  resumeUpdatedSince: string | null;
}

export interface RunCounters {
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
  skippedInvalid: number;
  skippedNonLatest: number;
  failed: number;
}

export interface SyncStore {
  getState(source: string): Promise<SyncState>;
  /** Persist progress. Passing highWaterMark advances it; omitting leaves it untouched. */
  saveProgress(source: string, p: { resumeCursor: string | null; resumeUpdatedSince: string | null; highWaterMark?: string; status: string; error?: string | null; success?: boolean }): Promise<void>;
  startRun(source: string, mode: "full" | "incremental"): Promise<string>;
  finishRun(runId: string, status: "success" | "partial" | "failed", counters: RunCounters, errors: unknown[]): Promise<void>;
  /** Must be atomic and idempotent (upsert_registry_entry). */
  upsert(payload: RegistryUpsertPayload): Promise<"inserted" | "updated" | "unchanged">;
}

export interface SyncOptions {
  store: SyncStore;
  fetchPage?: (o: FetchPageOptions) => Promise<RegistryPage>;
  baseUrl?: string;
  pageSize?: number;
  /** Re-read this much before the stored high-water mark. Upserts are idempotent, so overlap is harmless. */
  overlapMs?: number;
  /** Stop cleanly (status partial, cursor saved) once this much time has elapsed. */
  timeBudgetMs?: number;
  forceFull?: boolean;
  now?: () => number;
}

export interface SyncResult {
  status: "success" | "partial" | "failed";
  mode: "full" | "incremental";
  counters: RunCounters;
  errors: Array<{ scope: string; message: string }>;
  highWaterMark: string | null;
}

const MAX_ERRORS_LOGGED = 50;

export async function runRegistrySync(opts: SyncOptions): Promise<SyncResult> {
  const { store } = opts;
  const now = opts.now ?? Date.now;
  const started = now();
  const fetchPage = opts.fetchPage ?? ((o: FetchPageOptions) => fetchRegistryPage({ ...o, baseUrl: opts.baseUrl, limit: opts.pageSize ?? 100 }));
  const overlapMs = opts.overlapMs ?? 5 * 60_000;

  const state = await store.getState(SOURCE_NAME);
  const resuming = !opts.forceFull && state.resumeCursor !== null;
  let updatedSince: string | null = null;
  if (resuming) {
    updatedSince = state.resumeUpdatedSince;
  } else if (!opts.forceFull && state.highWaterMark) {
    updatedSince = new Date(Date.parse(state.highWaterMark) - overlapMs).toISOString();
  }
  const mode: "full" | "incremental" = updatedSince ? "incremental" : "full";
  let cursor: string | null = resuming ? state.resumeCursor : null;

  const counters: RunCounters = { fetched: 0, inserted: 0, updated: 0, unchanged: 0, skippedInvalid: 0, skippedNonLatest: 0, failed: 0 };
  const errors: SyncResult["errors"] = [];
  const logError = (scope: string, message: string) => {
    if (errors.length < MAX_ERRORS_LOGGED) errors.push({ scope, message });
  };

  const runId = await store.startRun(SOURCE_NAME, mode);
  await store.saveProgress(SOURCE_NAME, { resumeCursor: cursor, resumeUpdatedSince: updatedSince, status: "running" });

  let maxUpdatedAt: string | null = null;
  let finished = false; // reached the last page
  let stoppedEarly = false;
  let fatal: string | null = null;

  try {
    while (!finished) {
      if (opts.timeBudgetMs !== undefined && now() - started >= opts.timeBudgetMs) {
        stoppedEarly = true;
        break;
      }
      let page: RegistryPage;
      try {
        page = await fetchPage({ cursor, updatedSince });
      } catch (err) {
        fatal = err instanceof Error ? err.message : "fetch failed";
        logError(err instanceof RegistryPermanentError ? "page:permanent" : "page:transient", fatal);
        break;
      }

      for (const raw of page.entries) {
        counters.fetched++;
        const result = normalizeEntry(raw, opts.baseUrl);
        if (result.kind === "invalid") {
          counters.skippedInvalid++;
          logError("entry:invalid", result.reason);
          continue;
        }
        if (result.kind === "skipped_non_latest") {
          counters.skippedNonLatest++;
          continue;
        }
        try {
          const action = await store.upsert(result.payload);
          counters[action]++;
          if (result.updatedAt && (!maxUpdatedAt || Date.parse(result.updatedAt) > Date.parse(maxUpdatedAt))) {
            // Normalise to ISO-8601 (ms) so stored and compared values have one format. Sub-millisecond
            // precision from the registry is truncated; the overlap window covers that.
            maxUpdatedAt = new Date(result.updatedAt).toISOString();
          }
        } catch (err) {
          counters.failed++;
          logError(`entry:${result.payload.registry_name}`, err instanceof Error ? err.message : "upsert failed");
        }
      }

      if (page.nextCursor) {
        cursor = page.nextCursor;
        await store.saveProgress(SOURCE_NAME, { resumeCursor: cursor, resumeUpdatedSince: updatedSince, status: "running" });
      } else {
        finished = true;
      }
    }
  } catch (err) {
    fatal = err instanceof Error ? err.message : "sync crashed";
    logError("run", fatal);
  }

  let status: SyncResult["status"];
  let highWaterMark = state.highWaterMark;
  if (finished && counters.failed === 0) {
    status = "success";
    // Advance only after a complete, failure-free traversal, using registry timestamps (not our clock).
    if (maxUpdatedAt && (!highWaterMark || Date.parse(maxUpdatedAt) > Date.parse(highWaterMark))) highWaterMark = maxUpdatedAt;
    await store.saveProgress(SOURCE_NAME, {
      resumeCursor: null,
      resumeUpdatedSince: null,
      ...(highWaterMark && highWaterMark !== state.highWaterMark ? { highWaterMark } : {}),
      status: "idle",
      error: null,
      success: true,
    });
  } else {
    status = fatal && counters.inserted + counters.updated + counters.unchanged === 0 ? "failed" : "partial";
    // Keep the high-water mark; keep the cursor so the next run resumes. Previously stored records are untouched.
    const keepCursor = finished ? null : cursor;
    await store.saveProgress(SOURCE_NAME, {
      resumeCursor: keepCursor,
      resumeUpdatedSince: keepCursor ? updatedSince : null,
      status: stoppedEarly && !fatal ? "partial" : "failed",
      error: fatal ?? (counters.failed ? `${counters.failed} entries failed to store` : null),
    });
  }

  await store.finishRun(runId, status, counters, errors);
  return { status, mode, counters, errors, highWaterMark };
}
