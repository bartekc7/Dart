import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { leagueGala } from "@/lib/server/gala";
import { requireMe } from "@/lib/server/league";

/** Gala końca sezonu dla ligi tego telefonu (null, gdy nie pora). `?season=2026-4` – ponownie. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    return NextResponse.json({ gala: await leagueGala(db, me.league.id, new Date(), me.member.id, req.nextUrl.searchParams.get("season") ?? undefined) });
  }, req);
}
