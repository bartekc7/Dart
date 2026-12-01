import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson } from "@/lib/server/http";
import { requireMe } from "@/lib/server/league";
import { deleteLiveTraining, getLiveTraining, putLiveTraining } from "@/lib/server/training";

/** Mój trening w toku (z dowolnego mojego urządzenia) albo null. */
export async function GET(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    return NextResponse.json({ training: await getLiveTraining(db, me) });
  }, req);
}

/** Zapis treningu w toku; przy konflikcie zwraca { ok: false, server } i niczego nie nadpisuje. */
export async function PUT(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    return NextResponse.json(await putLiveTraining(db, me, await readJson(req)));
  }, req);
}

/** Przerwany / odrzucony trening: znika też z innych urządzeń. */
export async function DELETE(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const id = req.nextUrl.searchParams.get("id") ?? "";
    if (id) await deleteLiveTraining(db, me, id);
    return NextResponse.json({ ok: true });
  }, req);
}
