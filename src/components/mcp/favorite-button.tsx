"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { getFavorites, addFavorite, removeFavorite } from "@/lib/storage";
import { cn } from "@/lib/utils/cn";

export function FavoriteButton({ slug, name }: { slug: string; name: string }) {
  const [saved, setSaved] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setSaved(getFavorites().includes(slug));
    setMounted(true);
  }, [slug]);

  function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (saved) {
      removeFavorite(slug);
      setSaved(false);
    } else {
      addFavorite(slug);
      setSaved(true);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={saved ? `Remove ${name} from favorites` : `Save ${name} to favorites`}
      aria-pressed={saved}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors",
        saved
          ? "border-accent/40 bg-accent/10 text-accent"
          : "border-border bg-transparent text-muted-foreground hover:border-border-strong hover:text-foreground"
      )}
    >
      <Heart className={cn("h-4 w-4", saved && "fill-current")} aria-hidden="true" />
      {!mounted && <span className="sr-only">Loading</span>}
    </button>
  );
}
