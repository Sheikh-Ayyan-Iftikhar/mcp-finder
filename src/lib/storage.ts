import { type McpListItem } from "@/features/discovery/types";

/**
 * Local storage keys. All user data (favorites, history, settings) lives in the
 * browser; nothing is sent to a server. This keeps the app working with no
 * database and no user account.
 */
export const STORAGE_KEYS = {
  favorites: "mcp-discovery:favorites",
  history: "mcp-discovery:history",
  settings: "mcp-discovery:settings",
} as const;

const MAX_HISTORY = 50;

/** Read a JSON value from localStorage, returning a default on any failure. */
export function readLocal<T>(key: string, defaultValue: T): T {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

/** Write a JSON value to localStorage, silently ignoring failures (e.g. quota). */
export function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota exceeded or private mode — ignore */
  }
}

/** Favorites: set of MCP slugs the user has saved. */
export function getFavorites(): string[] {
  return readLocal<string[]>(STORAGE_KEYS.favorites, []);
}

export function addFavorite(slug: string): string[] {
  const favs = getFavorites();
  if (favs.includes(slug)) return favs;
  const next = [...favs, slug];
  writeLocal(STORAGE_KEYS.favorites, next);
  return next;
}

export function removeFavorite(slug: string): string[] {
  const favs = getFavorites();
  const next = favs.filter((s) => s !== slug);
  writeLocal(STORAGE_KEYS.favorites, next);
  return next;
}

export function isFavorite(slug: string): boolean {
  return getFavorites().includes(slug);
}

/** Search history: most recent queries first. */
export function getHistory(): string[] {
  return readLocal<string[]>(STORAGE_KEYS.history, []);
}

export function addHistory(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return getHistory();
  const history = getHistory();
  const next = [trimmed, ...history.filter((q) => q !== trimmed)].slice(0, MAX_HISTORY);
  writeLocal(STORAGE_KEYS.history, next);
  return next;
}

export function clearHistory(): void {
  writeLocal(STORAGE_KEYS.history, []);
}

/** User settings. */
export interface UserSettings {
  theme: "dark" | "light" | "system";
  includeUnknown: boolean;
  defaultSort: "relevance" | "popularity" | "freshness" | "newest";
}

export function getSettings(): UserSettings {
  return readLocal<UserSettings>(STORAGE_KEYS.settings, {
    theme: "dark",
    includeUnknown: true,
    defaultSort: "relevance",
  });
}

export function saveSettings(partial: Partial<UserSettings>): void {
  const next = { ...getSettings(), ...partial };
  writeLocal(STORAGE_KEYS.settings, next);
}

/** Type of a catalog list item used throughout the app. */
export interface LocalMcpItem extends McpListItem {
  isFavorite?: boolean;
}
