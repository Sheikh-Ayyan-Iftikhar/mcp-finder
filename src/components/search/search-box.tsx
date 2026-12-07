"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface Suggestion {
  slug: string;
  name: string;
  description: string | null;
}

export function SearchBox({ initialQuery = "", size = "lg", autoFocus = false }: { initialQuery?: string; size?: "md" | "lg"; autoFocus?: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => setValue(initialQuery), [initialQuery]);

  // Platform-aware shortcut hint, set after mount to avoid a hydration mismatch.
  useEffect(() => {
    setHint(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced suggestions; failures are silent because suggestions are optional.
  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) return setSuggestions([]);
        const json = (await res.json()) as { suggestions?: Suggestion[] };
        setSuggestions(json.suggestions ?? []);
      } catch {
        /* aborted or offline */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [value]);

  function go(q: string) {
    const trimmed = q.trim();
    setOpen(false);
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  }

  const showList = open && value.trim().length >= 2;

  return (
    <Command shouldFilter={false} label="Search MCP servers" className="relative w-full" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <div
        className={cn(
          "flex items-center gap-3 rounded-xl border border-border-strong bg-card px-4 shadow-lg shadow-black/20 transition-colors focus-within:border-accent",
          size === "lg" ? "h-16" : "h-12",
        )}
      >
        <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <Command.Input
          ref={inputRef}
          value={value}
          onValueChange={(v) => {
            setValue(v);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          autoFocus={autoFocus}
          aria-label="Search MCP servers"
          placeholder="Describe what you want to build, e.g. “manage GitHub issues”"
          className={cn("h-full w-full min-w-0 bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none", size === "lg" ? "text-base sm:text-lg" : "text-base")}
        />
        {hint && (
          <kbd className="hidden shrink-0 rounded-md border border-border-strong px-2 py-1 font-mono text-xs text-muted-foreground sm:block" aria-label={`Keyboard shortcut ${hint}`}>
            {hint}
          </kbd>
        )}
      </div>

      {/* The list element is always mounted so the input's aria-controls target exists; it is only shown when open. */}
      <Command.List
        className={cn(showList ? "absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-border-strong bg-sidebar p-1 shadow-xl shadow-black/40" : "hidden")}
      >
        {showList && (
          <>
            <Command.Item
              value="__search__"
              onSelect={() => go(value)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm data-[selected=true]:bg-card"
            >
              <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Search for “{value.trim()}”
            </Command.Item>
            {suggestions.length > 0 && (
              <Command.Group heading="Matching servers" className="px-1 pt-2 text-xs text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1">
                {suggestions.map((s) => (
                  <Command.Item
                    key={s.slug}
                    value={s.slug}
                    onSelect={() => go(s.name)}
                    className="flex min-h-11 cursor-pointer flex-col justify-center rounded-md px-2 py-1 text-foreground data-[selected=true]:bg-card"
                  >
                    <span className="text-sm font-medium">{s.name}</span>
                    {s.description && <span className="line-clamp-1 text-xs text-muted-foreground">{s.description}</span>}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </>
        )}
      </Command.List>
    </Command>
  );
}
