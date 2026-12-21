import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { leagueSeasons, requireMe } from "@/lib/server/league";

/** Sezony ligi (kwartały) z rankingami, od najnowszego. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    return NextResponse.json({ seasons: await leagueSeasons(db, me.league.id) });
  }, req);
}
