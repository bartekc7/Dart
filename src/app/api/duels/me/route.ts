import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { duelsMe } from "@/lib/server/duels";
import { liveGames, whoAmI } from "@/lib/server/league";

/**
 * Zaproszenie do mnie, moja trwająca gra 1 na 1 i moje zaproszenie. Telefon pyta co kilka sekund.
 * Z `?live=1` (ekran startowy) w tej samej odpowiedzi są też trwające gry ligi (`live`,
 * null poza ligą) – jedno zapytanie zamiast dwóch osobnych (/api/live zostaje dla starszych wersji).
 */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const token = deviceToken(req);
    if (!req.nextUrl.searchParams.has("live")) return NextResponse.json(await duelsMe(db, token));
    const me = await whoAmI(db, token);
    const [duels, live] = await Promise.all([duelsMe(db, token, me), me ? liveGames(db, me.league.id) : null]);
    return NextResponse.json({ ...duels, live });
  }, req);
}
