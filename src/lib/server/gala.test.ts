import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminPushes } from "./admin";
import { ensureSchema } from "./db";
import { leagueGala, sendGalaPush } from "./gala";
import { createLeague, joinLeague, memberStats, newDeviceToken, publishLiveGame, requireMe, type Me } from "./league";
import { savePushSub, type PushSender } from "./push";

/** Gala końca sezonu. Prawdziwy Postgres (TEST_DATABASE_URL), wysyłka podmieniona. */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("gala końca sezonu", () => {
  let db: Pool;
  const ania = newDeviceToken();
  const bartek = newDeviceToken();
  let A: Me, B: Me;
  const sent: string[] = [];
  const send: PushSender = async (s, msg) => {
    sent.push(`${s.endpoint.split("/").pop()}: ${msg.body}`);
  };

  beforeAll(async () => {
    db = new Pool({ connectionString: url, options: "-c search_path=gala_test" });
    await db.query("drop schema if exists gala_test cascade; create schema gala_test;");
    await ensureSchema(db);
    await createLeague(db, ania, "Biuro", "Ania");
    A = await requireMe(db, ania);
    await joinLeague(db, bartek, A.league.joinCode, "Bartek");
    B = await requireMe(db, bartek);
    await savePushSub(db, ania, { endpoint: "https://fcm.googleapis.com/fcm/send/ania", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
    await db.query("insert into games (id, league_id, target, turns, finished_at) values ('g1', $1, 101, $2, '2026-12-10T12:00:00Z')", [
      A.league.id,
      JSON.stringify([{ playerId: A.member.id, scored: 101, bust: false }]),
    ]);
    await db.query("insert into game_results (game_id, member_id, place) values ('g1', $1, 1), ('g1', $2, 2)", [A.member.id, B.member.id]);
  });
  afterAll(() => db?.end());

  it("pokazuje podium i nagrody dopiero od 16:00 ostatniego dnia", async () => {
    expect(await leagueGala(db, A.league.id, new Date("2026-12-31T12:00:00Z"))).toBeNull();
    const gala = await leagueGala(db, A.league.id, new Date("2026-12-31T15:05:00Z"), B.member.id);
    expect(gala?.mine).toMatchObject({ place: 2, of: 2, games: 1, wins: 0, nemesis: { player: { name: "Ania" } } });
    expect(gala?.podium.map((p) => [p.name, p.place])).toEqual([["Ania", 1], ["Bartek", 2]]);
    expect(gala?.awards[0]).toMatchObject({ title: "Rakieta sezonu", player: { name: "Ania" } });
  });

  it("po zakończeniu sezonu trofea trafiają na kartę gracza", async () => {
    expect((await memberStats(db, A.league.id, A.member.id, new Date("2026-12-31T20:00:00Z"))).trophies).toEqual([]);
    const { trophies } = await memberStats(db, A.league.id, A.member.id, new Date("2027-01-02T12:00:00Z"));
    expect(trophies).toMatchObject([{ season: "2026-4", label: "Sezon IV 2026" }]);
    expect(trophies[0].trophies.map((t) => t.kind)).toEqual(["gold", "boot", "rocket", "flash"]);
  });

  it("ostatniego dnia po 16:00 nie przyjmuje nowej gry, a trwającą pozwala dokończyć", async () => {
    await joinLeague(db, newDeviceToken(), A.league.joinCode, "Celina");
    const { rows } = await db.query("select id from members where league_id = $1 order by name", [A.league.id]);
    const game = (id: string, rev: number) => ({ id, target: 101, players: rows.map((r) => r.id), turns: [], rev });
    const eve = new Date("2026-12-31T14:59:00Z");
    const last = new Date("2026-12-31T15:00:00Z");
    await publishLiveGame(db, A, game("trwa", 1), eve);
    await expect(publishLiveGame(db, A, game("nowa", 1), last)).rejects.toThrow("Sezon rozstrzygnięty");
    // Turnieje i tryby nie liczą się do rankingu, więc ich nie blokujemy.
    await expect(publishLiveGame(db, A, { ...game("tryb", 1), mode: "killer" }, last)).resolves.toMatchObject({ created: true });
    await expect(publishLiveGame(db, A, game("trwa", 2), last)).resolves.toMatchObject({ updated: true });
  });

  it("pozwala wrócić do gali z ekranu Sezony, ale nie przed czasem", async () => {
    const early = new Date("2026-12-31T12:00:00Z");
    expect(await leagueGala(db, A.league.id, early, A.member.id, "2026-4")).toBeNull();
    const later = new Date("2027-03-01T12:00:00Z");
    expect((await leagueGala(db, A.league.id, later, A.member.id, "2026-4"))?.season).toBe("2026-4");
  });

  it("wysyła powiadomienie tylko raz i tylko tego dnia", async () => {
    await sendGalaPush(db, new Date("2026-12-31T12:00:00Z"), undefined, send);
    await sendGalaPush(db, new Date("2027-01-02T16:00:00Z"), undefined, send);
    expect(sent).toEqual([]);
    const now = new Date("2026-12-31T15:05:00Z");
    await Promise.all([sendGalaPush(db, now, undefined, send), sendGalaPush(db, now, A.league.id, send)]);
    await sendGalaPush(db, now, undefined, send);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("ania: Sezon IV 2026");
  });

  it("panel admina pokazuje, komu poszło powiadomienie", async () => {
    const gala = (await adminPushes(db)).filter((p) => p.kind === "gala");
    expect(gala).toMatchObject([{ leagueName: "Biuro", people: [{ name: "Ania", status: "ok" }] }]);
    // Wysyłka sprzed zapisywania wyników: tylko kto miał wtedy włączone.
    await db.query("delete from push_log");
    await db.query("update push_subs set created_at = '2026-12-01'");
    await db.query("update gala_push set sent_at = now()");
    expect(await adminPushes(db)).toMatchObject([{ kind: "gala", people: [{ name: "Ania", status: null }] }]);
  });
});
