/**
 * TEST HARNESS ONLY. Serves PostgREST-style `POST /rest/v1/rpc/<fn>` on top of PGlite so the
 * real app (supabase-js client + real SQL functions from the migrations) can be exercised
 * locally without a Supabase project. Seeds clearly labelled test fixtures. Never used in production.
 */
import http from "node:http";
import { createDb } from "../integration/helpers";
import { normalizeEntry } from "../../src/lib/registry/normalize";
import { fixtureEntries } from "../fixtures/registry-entries";

const ALLOWED = new Set(["search_mcps", "suggest_mcps", "filter_options"]);

export async function startShim(opts: { seed?: boolean; port?: number; log?: (m: string) => void } = {}) {
  const db = await createDb({ withRls: true });
  if (opts.seed !== false) {
    for (const e of fixtureEntries) {
      const r = normalizeEntry(e);
      if (r.kind === "ok") await db.query("select upsert_registry_entry($1::jsonb)", [JSON.stringify(r.payload)]);
    }
  }
  // PGlite is a single connection: serialise requests so `set role` / `reset role` cannot interleave.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
  const server = http.createServer(async (req, res) => {
    const m = req.url?.match(/^\/rest\/v1\/rpc\/(\w+)/);
    if (req.method !== "POST" || !m || !ALLOWED.has(m[1])) {
      res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ message: "not found" }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const keys = Object.keys(body);
    const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    try {
      const t0 = Date.now();
      opts.log?.(`shim start ${m[1]}`);
      const r = await serial(async () => {
        await db.exec("set role anon"); // exactly what the public anon key gets
        try {
          return await db.query(`select * from ${m[1]}(${args})`, keys.map((k) => body[k]));
        } finally {
          await db.exec("reset role");
        }
      });
      opts.log?.(`shim end   ${m[1]} ${Date.now() - t0}ms`);
      const payload = m[1] === "filter_options" ? (r.rows[0] as Record<string, unknown>).filter_options : r.rows;
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(payload));
    } catch (err) {
      res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ message: String(err) }));
    }
  });
  await new Promise<void>((r) => server.listen(opts.port ?? 54321, r));
  return { db, server, close: async () => { server.close(); await db.close(); } };
}

if (process.argv[1]?.endsWith("postgrest-shim.ts")) {
  const seed = process.argv.includes("--empty") ? false : true;
  const port = Number(process.env.SHIM_PORT ?? 54321);
  startShim({ seed, port }).then(() => console.log(`shim ready on :${port} seed=${seed}`));
}
