import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { leagueMonthCard, leagueMonths, requireMe } from "@/lib/server/league";

/**
 * Gracz i Rozczarowanie miesiąca: wszystkie miesiące ligi (od najnowszego),
 * a z `?karta` tylko karta na ekran główny.
 */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    if (req.nextUrl.searchParams.has("karta")) return NextResponse.json({ card: await leagueMonthCard(db, me.league.id) });
    return NextResponse.json({ months: await leagueMonths(db, me.league.id) });
  }, req);
}
