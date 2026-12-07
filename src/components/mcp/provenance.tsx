import { Sparkles } from "lucide-react";

export function InferredMark({ reason }: { reason: string }) {
  return (
    <span title={reason} className="inline-flex items-center gap-0.5 text-[11px] font-medium uppercase tracking-wide text-warning">
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      Inferred
      <span className="sr-only">: {reason}</span>
    </span>
  );
}

export function NotAvailable() {
  return <span className="text-muted-foreground/80">Not available</span>;
}
