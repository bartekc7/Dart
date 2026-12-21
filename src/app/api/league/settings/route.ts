import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson } from "@/lib/server/http";
import { requireMe, setEntryMode, setOrderMode } from "@/lib/server/league";

/** Ustawienia ligi (tylko organizator): sposób wpisywania punktów, kolejność rzucania. */
export async function POST(req: NextRequest) {
  return handle(async (db) => {
    const me = await requireMe(db, deviceToken(req));
    const body = await readJson(req);
    if (body.orderMode !== undefined) await setOrderMode(db, me, body.orderMode);
    else await setEntryMode(db, me, body.entryMode);
    return NextResponse.json({ ok: true });
  }, req);
}
