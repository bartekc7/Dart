import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson } from "@/lib/server/http";
import { leagueSeasons, requireMe, setSeasonName } from "@/lib/server/league";

/** Sezony ligi (kwartały) z rankingami, od najnowszego. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    return NextResponse.json({ seasons: await leagueSeasons(db, me.league.id) });
  }, req);
}

/** Organizator nadaje sezonowi nazwę: { season: "2026-4", name }. Pusta nazwa = domyślna. */
export async function POST(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const body = await readJson(req);
    await setSeasonName(db, me, body.season, body.name);
    return NextResponse.json({ seasons: await leagueSeasons(db, me.league.id) });
  }, req);
}
