import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson, track } from "@/lib/server/http";
import { leagueGames, requireMe, saveGame } from "@/lib/server/league";
import { tournamentHistory } from "@/lib/server/tournaments";

/** Zapis zakończonej gry (miejsca przelicza serwer). */
export async function POST(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const { created } = await saveGame(db, me, await readJson(req));
    if (created) track(db, { type: "game_end", memberId: me.member.id, token: deviceToken(req) });
    return NextResponse.json({ ok: true });
  }, req);
}

/** Historia gier i zakończonych turniejów ligi. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const [games, tournaments] = await Promise.all([leagueGames(db, me.league.id), tournamentHistory(db, me.league.id)]);
    return NextResponse.json({ games, tournaments });
  }, req);
}
