import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, later, readJson } from "@/lib/server/http";
import { requireMe } from "@/lib/server/league";
import { notifyTournamentInvite } from "@/lib/server/push";
import { createTournament } from "@/lib/server/tournaments";

/** Nowy turniej: rodzaj, gracze i cel. Pary losuje serwer, gdy wszyscy potwierdzą udział. */
export async function POST(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const { id, invited } = await createTournament(db, me, await readJson(req));
    if (invited.length) later(() => notifyTournamentInvite(db, id, invited));
    return NextResponse.json({ id });
  }, req);
}
