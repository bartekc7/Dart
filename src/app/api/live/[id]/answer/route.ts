import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson, track } from "@/lib/server/http";
import { answerInvite, requireMe } from "@/lib/server/league";

type Ctx = RouteContext<"/api/live/[id]/answer">;

/** Zaproszony gracz potwierdza udział w grze ligowej (`yes: true`) albo odmawia. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const body = (await readJson(req)) as { yes?: unknown };
    const yes = body?.yes === true;
    await answerInvite(db, me, id, yes);
    track(db, { type: yes ? "game_join" : "game_decline", memberId: me.member.id, token: deviceToken(req) });
    return NextResponse.json({ ok: true });
  }, req);
}
