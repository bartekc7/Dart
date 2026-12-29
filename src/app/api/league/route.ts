import { NextResponse, type NextRequest } from "next/server";
import { sendGalaPush } from "@/lib/server/gala";
import { deviceToken, handle, later } from "@/lib/server/http";
import { inactiveMembers, leagueRanking, listMembers, recentGamesOf, whoAmI } from "@/lib/server/league";
import { openTournament } from "@/lib/server/tournaments";

/** Stan ligi dla tego urządzenia: liga, kim jestem, gracze (także nieaktywni), ranking moje ostatnie gry i trwający turniej. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await whoAmI(db, deviceToken(req));
    if (!me) return NextResponse.json({ me: null });
    const [members, inactive, ranking, myGames, tournament] = await Promise.all([
      listMembers(db, me.league.id),
      inactiveMembers(db, me.league.id),
      leagueRanking(db, me.league.id),
      recentGamesOf(db, me.member.id),
      openTournament(db, me.league.id),
    ]);
    // Ostatni dzień sezonu po 16:00: powiadomienie o gali (poza tym nic nie robi).
    later(() => sendGalaPush(db, new Date(), me.league.id));
    return NextResponse.json({ me, members, inactive, ranking, myGames, tournament });
  }, req);
}
