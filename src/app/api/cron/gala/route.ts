import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/server/http";
import { sendGalaPush } from "@/lib/server/gala";

/**
 * Cron z vercel.json: powiadomienie o gali końca sezonu. Bez sekretu, bo poza
 * ostatnim dniem sezonu nic nie robi, a w tym dniu wysyła tylko raz.
 */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    await sendGalaPush(db);
    return NextResponse.json({ ok: true });
  }, req);
}
