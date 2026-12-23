import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { leagueOdds, requireMe } from "@/lib/server/league";

/** Wcześniejsze serie ligi i podanych graczy, z których podgląd liczy kursy. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const players = (req.nextUrl.searchParams.get("players") ?? "").split(",").filter(Boolean).slice(0, 50);
    return NextResponse.json(await leagueOdds(db, me.league.id, players));
  }, req);
}
