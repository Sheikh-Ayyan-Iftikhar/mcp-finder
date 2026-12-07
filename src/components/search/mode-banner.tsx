import { Info } from "lucide-react";
import type { SearchMode } from "@/features/discovery/types";

/**
 * Tells the user which engine produced the results. Only keyword search exists today
 * (semantic search requires embeddings and an AI provider, neither implemented yet), so
 * this must never imply AI ranking.
 */
export function ModeBanner({ mode }: { mode: SearchMode }) {
  if (mode === "browse") return null;
  return (
    <p className="flex items-start gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground" role="note">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        <strong className="font-medium text-foreground">Keyword results.</strong> AI semantic search is not enabled (no embeddings or AI provider configured), so results are ranked by text match.
      </span>
    </p>
  );
}
