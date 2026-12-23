import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ensureSchema } from "./db";
import { createDuel, createGuestProfile, opponents, profileForMember } from "./duels";
import { answerInvite, createLeague, joinLeague, newDeviceToken, publishLiveGame, removeMember, requireMe, type Me } from "./league";
import {
  notifyDuelInvite,
  notifyGameInvite,
  pushPublicKey,
  removePushSub,
  savePushSub,
  type PushMessage,
  type PushSender,
} from "./push";

/** Powiadomienia o zaproszeniach. Prawdziwy Postgres (TEST_DATABASE_URL), wysyłka podmieniona. */
const url = process.env.TEST_DATABASE_URL;

const sub = (name: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
});

describe.skipIf(!url)("powiadomienia o zaproszeniach", () => {
  let db: Pool;
  const ania = newDeviceToken();
  const bartek = newDeviceToken();
  const celina = newDeviceToken();
  const darek = newDeviceToken();
  let A: Me, B: Me, C: Me, D: Me;
  let sent: { to: string; msg: PushMessage }[] = [];
  const send: PushSender = async (s, msg) => {
    sent.push({ to: s.endpoint.split("/").pop()!, msg });
  };
  const to = () => sent.map((s) => s.to).sort();

  beforeAll(async () => {
    db = new Pool({ connectionString: url, options: "-c search_path=push_test" });
    await db.query("drop schema if exists push_test cascade; create schema push_test;");
    await ensureSchema(db);
    await createLeague(db, ania, "Biuro", "Ania");
    A = await requireMe(db, ania);
    for (const [t, n] of [[bartek, "Bartek"], [celina, "Celina"], [darek, "Darek"]]) await joinLeague(db, t, A.league.joinCode, n);
    [B, C, D] = await Promise.all([bartek, celina, darek].map((t) => requireMe(db, t)));
    await savePushSub(db, ania, sub("ania"));
    await savePushSub(db, bartek, sub("bartek"));
    await savePushSub(db, celina, sub("celina"));
  });
  beforeEach(() => {
    sent = [];
  });
  afterAll(() => db?.end());

  const game = (id: string, players: Me[], rev: number) => ({
    id,
    target: 101,
    players: players.map((p) => p.member.id),
    turns: [],
    rev,
  });

  it("klucze serwera powstają raz, także przy kilku zapytaniach naraz", async () => {
    const keys = await Promise.all([1, 2, 3].map(() => pushPublicKey(db)));
    expect(new Set(keys).size).toBe(1);
    expect(await pushPublicKey(db)).toBe(keys[0]);
  });

  it("gra ligowa: dostają zaproszeni z włączonymi powiadomieniami, bez zaczynającego", async () => {
    const { invited } = await publishLiveGame(db, A, game("g1", [A, B, C, D], 1));
    expect(invited.sort()).toEqual([B, C, D].map((m) => m.member.id).sort());
    await notifyGameInvite(db, "g1", invited, send);
    expect(to()).toEqual(["bartek", "celina"]);
    expect(sent[0].msg).toMatchObject({
      title: "🎯 Ania zaprasza Cię do gry",
      body: "Gra do 101: Ania, Bartek, Celina, Darek",
      url: "/na-zywo/g1",
    });
  });

  it("zmiana składu nie powiadamia drugi raz; nowy w składzie dostaje swoje", async () => {
    expect((await publishLiveGame(db, A, game("g2", [A, B, D], 1))).invited).toHaveLength(2);
    await answerInvite(db, B, "g2", true);
    expect((await publishLiveGame(db, A, game("g2", [A, B, C], 2))).invited).toEqual([C.member.id]);
    // Spóźniony, starszy zapis niczego nie zmienia i nikogo nie powiadamia.
    expect((await publishLiveGame(db, A, game("g2", [A, B, C, D], 1))).invited).toEqual([]);
  });

  it("1 na 1: tylko rywal; gość spoza ligi też", async () => {
    const b = (await opponents(db, ania)).find((o) => o.name === "Bartek")!;
    const { id } = await createDuel(db, ania, { target: 301, rivalId: b.id });
    await notifyDuelInvite(db, id, send);
    expect(to()).toEqual(["bartek"]);
    expect(sent[0].msg).toMatchObject({ title: "🎯 Ania zaprasza Cię na 1 na 1", url: `/1na1/${id}` });

    sent = [];
    const guest = newDeviceToken();
    const g = await createGuestProfile(db, guest, "Gość");
    await savePushSub(db, guest, sub("gosc"));
    await notifyDuelInvite(db, (await createDuel(db, ania, { target: 101, rivalId: g.id })).id, send);
    expect(to()).toEqual(["gosc"]);
    // Zaproszenie linkiem nie ma jeszcze rywala.
    sent = [];
    await notifyDuelInvite(db, (await createDuel(db, ania, { target: 101 })).id, send);
    expect(sent).toEqual([]);
  });

  it("wypisany telefon znika, a inny błąd trafia do rejestru i nie przeszkadza reszcie", async () => {
    const flaky: PushSender = async (s, msg, keys) => {
      if (s.endpoint.endsWith("bartek")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (s.endpoint.endsWith("ania")) throw Object.assign(new Error("bad"), { statusCode: 500 });
      return send(s, msg, keys);
    };
    await notifyGameInvite(db, "g1", [A, B, C].map((m) => m.member.id), flaky);
    expect(to()).toEqual(["celina"]);
    expect((await db.query("select message from server_errors")).rows).toEqual([
      { message: expect.stringContaining("fcm.googleapis.com, status 500") },
    ]);
    sent = [];
    await notifyGameInvite(db, "g1", [A, B, C].map((m) => m.member.id), send);
    expect(to()).toEqual(["ania", "celina"]);
  });

  it("ten sam telefon po zmianie ciasteczka nie dostaje podwójnie; wyłączenie i usunięcie gracza działają od razu", async () => {
    await savePushSub(db, bartek, sub("wspolny"));
    await savePushSub(db, darek, sub("wspolny"));
    const all = [B, C, D].map((m) => m.member.id);
    await notifyGameInvite(db, "g1", all, send);
    expect(to()).toEqual(["celina", "wspolny"]);
    sent = [];
    await removePushSub(db, celina);
    await profileForMember(db, D.member);
    await removeMember(db, A, D.member.id);
    await notifyGameInvite(db, "g1", all, send);
    expect(sent).toEqual([]);
  });

  it("odrzuca obce adresy i nieznane telefony", async () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/x",
      "https://localhost/x",
      "https://zlyfcm.googleapis.com.evil.pl/x",
      "https://evilpush.apple.com.pl/x",
      "https://fcm.googleapis.com:8443/x",
      "https://fcm.googleapis.com@evil.pl/x",
      "x",
    ])
      await expect(savePushSub(db, ania, { ...sub("x"), endpoint })).rejects.toThrow(/nie obsługuje/);
    await expect(savePushSub(db, ania, { endpoint: sub("x").endpoint })).rejects.toThrow(/nie obsługuje/);
    await expect(savePushSub(db, newDeviceToken(), sub("obcy"))).rejects.toThrow(/nazwę/);
  });
});
