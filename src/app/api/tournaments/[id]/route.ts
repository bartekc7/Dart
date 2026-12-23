import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle } from "@/lib/server/http";
import { requireMe } from "@/lib/server/league";
import { getTournament } from "@/lib/server/tournaments";

/** Turniej: skład, potwierdzenia i wyniki meczów. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/tournaments/[id]">) {
  const { id } = await ctx.params;
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    return NextResponse.json({ tournament: await getTournament(db, me, id) });
  }, req);
}
