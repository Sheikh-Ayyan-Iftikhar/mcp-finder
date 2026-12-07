import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Cron endpoint kept for Vercel schedule compatibility.
 * This deployment uses a local catalog (public/catalog.json) generated from the
 * official MCP Registry, so there is nothing to sync into a database.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    status: "ok",
    mode: "local",
    message: "Using local catalog (public/catalog.json). No database sync configured.",
  });
}
