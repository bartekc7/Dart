import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson } from "@/lib/server/http";
import { requireMe } from "@/lib/server/league";
import { answerTournament, cancelTournament, removeFromTournament, walkover } from "@/lib/server/tournaments";

/** Odpowiedź na zaproszenie, zmiana składu, walkower i anulowanie turnieju. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/tournaments/[id]/[action]">) {
  const { id, action } = await ctx.params;
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const body = await readJson(req);
    switch (action) {
      case "answer":
        await answerTournament(db, me, id, body.yes === true);
        break;
      case "remove":
        await removeFromTournament(db, me, id, body.player);
        break;
      case "walkover":
        await walkover(db, me, id, body.match, body.winner);
        break;
      case "cancel":
        await cancelTournament(db, me, id);
        break;
      default:
        return NextResponse.json({ error: "Nieznana akcja." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }, req);
}
