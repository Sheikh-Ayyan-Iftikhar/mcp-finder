import { getServiceClient } from "../src/lib/database/supabase";
import { SupabaseSyncStore } from "../src/features/ingestion/supabase-store";
import { runRegistrySync } from "../src/features/ingestion/sync";

async function main() {
  const db = getServiceClient();
  if (!db) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. See .env.example.");
    process.exit(2);
  }
  const result = await runRegistrySync({
    store: new SupabaseSyncStore(db),
    baseUrl: process.env.REGISTRY_BASE_URL,
    forceFull: process.argv.includes("--full"),
  });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.status === "failed" ? 1 : 0);
}
main();
