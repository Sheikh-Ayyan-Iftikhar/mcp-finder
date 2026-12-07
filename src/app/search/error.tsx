"use client";

import { Button } from "@/components/ui/button";

export default function SearchError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center" role="alert">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">The search page failed to load. This is a temporary problem on our side.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
