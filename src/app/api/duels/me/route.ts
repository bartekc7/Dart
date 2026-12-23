import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { duelsMe } from "@/lib/server/duels";
import { liveGames, myGameInvite, whoAmI } from "@/lib/server/league";
import { myTournamentInvite } from "@/lib/server/tournaments";

/**
 * Zaproszenie do mnie (1 na 1 i `gameInvite` – gra ligowa do potwierdzenia, `tournamentInvite` – turniej), moja trwająca gra 1 na 1 i moje zaproszenie. Telefon pyta co kilka sekund.
 * Z `?live=1` (ekran startowy) w tej samej odpowiedzi są też trwające gry ligi (`live`,
 * null poza ligą) – jedno zapytanie zamiast dwóch osobnych (/api/live zostaje dla starszych wersji).
 */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const token = deviceToken(req);
    const me = token ? await whoAmI(db, token) : null;
    // Zaproszenie do gry ligowej (potwierdzenie udziału) wyskakuje na każdym ekranie, jak zaproszenie 1 na 1.
    const [duels, gameInvite, tournamentInvite, live] = await Promise.all([
      duelsMe(db, token, me),
      me ? myGameInvite(db, me) : null,
      me ? myTournamentInvite(db, me) : null,
      req.nextUrl.searchParams.has("live") && me ? liveGames(db, me.league.id) : null,
    ]);
    return NextResponse.json(req.nextUrl.searchParams.has("live") ? { ...duels, gameInvite, tournamentInvite, live } : { ...duels, gameInvite, tournamentInvite });
  }, req);
}
