import { NextResponse, type NextRequest } from "next/server";
import { deviceToken, handle, readJson } from "@/lib/server/http";
import { pushPublicKey, removePushSub, savePushSub } from "@/lib/server/push";

/** Klucz, którym telefon zapisuje się na powiadomienia. */
export async function GET(req: NextRequest) {
  return handle(async (db) => NextResponse.json({ key: await pushPublicKey(db) }), req);
}

/** Ten telefon chce powiadomień o zaproszeniach. */
export async function POST(req: NextRequest) {
  return handle(async (db) => {
    await savePushSub(db, deviceToken(req), await readJson(req));
    return NextResponse.json({ ok: true });
  }, req);
}

export async function DELETE(req: NextRequest) {
  return handle(async (db) => {
    await removePushSub(db, deviceToken(req));
    return NextResponse.json({ ok: true });
  }, req);
}
