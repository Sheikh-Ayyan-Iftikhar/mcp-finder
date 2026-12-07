import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";
import { createRateLimiter } from "@/lib/utils/rate-limit";

const allow = createRateLimiter(60, 60_000);

export async function GET(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(ip)) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "retry-after": "60" } });

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100).toLowerCase();
  if (q.length < 2) return NextResponse.json({ suggestions: [] });

  const items = await loadCatalog();
  const matches = items
    .filter((item) => item.status !== "deleted")
    .map((item) => {
      const name = item.name.toLowerCase();
      const desc = (item.description ?? "").toLowerCase();
      let score = 0;
      if (name === q) score = 100;
      else if (name.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 60;
      else if (desc.includes(q)) score = 30;
      return { item, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, 6)
    .map((m) => ({ slug: m.item.slug, name: m.item.name, description: m.item.description }));

  return NextResponse.json(
    { suggestions: matches },
    { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
