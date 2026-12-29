import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminInactiveLeagues } from "./admin";
import { sniperFields } from "../game/sniper";
import { ensureSchema } from "./db";
import {
  addMember,
  clearLeague,
  createLeague,
  deleteGame,
  gameSeries,
  inactiveMembers,
  leagueAchievements,
  leagueGames,
  leagueOdds,
  leagueRanking,
  liveGame,
  memberStats,
  newDeviceToken,
  recentGamesOf,
  removeMember,
  requireMe,
  saveGame,
  type Me,
} from "./league";
import { publishC, saveC } from "./testConfirm";

/** Killer i Przetrwanie na prawdziwym Postgresie (TEST_DATABASE_URL, jak league.test.ts). */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("gry na eliminację w bazie", () => {
  let db: Pool;
  let me: Me;
  let ids: string[];
  const turns = (...scores: number[]) => scores.map((scored) => ({ scored }));

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url });
    await admin.query("drop schema if exists mode_test cascade; create schema mode_test;");
    await admin.end();
    db = new Pool({ connectionString: url, options: "-c search_path=mode_test" });
    await ensureSchema(db);
    const token = newDeviceToken();
    await createLeague(db, token, "Biuro", "Ola");
    me = await requireMe(db, token);
    ids = [me.member.id, (await addMember(db, me, "Kuba")).id, (await addMember(db, me, "Marek")).id];
  });
  afterAll(() => db?.end());

  const survival = (id: string, ...scores: number[]) => ({ id, mode: "survival", target: 0, players: ids, turns: turns(...scores) });

  it("podgląd na żywo zna rodzaj gry", async () => {
    await publishC(db, me, { ...survival("s1"), rev: 1 });
    await publishC(db, me, { ...survival("s1", 10), rev: 2 });
    expect((await liveGame(db, me.league.id, "s1"))?.state).toMatchObject({ mode: "survival", turns: [{ scored: 10, bust: false }] });
  });

  it("zapis: miejsca liczy serwer, gra jest w historii, ale nie w rankingu ani statystykach", async () => {
    await expect(saveC(db, me, survival("s1", 10, 20, 30))).rejects.toThrow(/nie jest zakończona/);
    await saveC(db, me, survival("s1", 10, 20, 30, 40, 50));
    await saveGame(db, me, survival("s1", 10, 20, 30, 60, 50)); // poprawka zastępuje zapis
    await saveC(db, me, { id: "z1", target: 101, players: ids, turns: turns(101, 101) });

    const games = await leagueGames(db, me.league.id);
    expect(games.map((g) => [g.id, g.mode])).toEqual([["z1", undefined], ["s1", "survival"]]);
    expect(games[1].results.map((r) => [r.name, r.place, r.thrown])).toEqual([["Kuba", 1, 80], ["Marek", 2, 80], ["Ola", 3, 10]]);
    expect((await recentGamesOf(db, ids[1])).map((g) => [g.mode, g.place, g.players])).toEqual([[undefined, 2, 3], ["survival", 1, 3]]);

    // Kursy korzystają tylko z gier, w których schodzi się do zera.
    const odds = await leagueOdds(db, me.league.id, [ids[1]]);
    expect(odds.league.open).toEqual([101, 101]);
    expect(odds.players).toEqual({ [ids[1]]: { open: [101], end: [[], [], []] } });

    expect((await leagueRanking(db, me.league.id)).games).toBe(1);
    expect((await memberStats(db, me.league.id, ids[1])).games).toBe(1);
    expect(JSON.stringify(await leagueAchievements(db, me.league.id))).not.toContain("s1");
  });

  it("Turkish Tournament: serwer odtwarza zmiany żyć i kolejkę", async () => {
    const [a, b, c] = ids;
    const kill = (to: string) => Array.from({ length: 4 }, () => ({ to, by: -3 }));
    const game = (turns: object[]) => ({ id: "tt1", mode: "turkish", target: 0, players: ids, turns });
    const all = [{ playerId: a, hits: kill(b), done: true }, { playerId: c, hits: kill(c) }];
    await expect(saveC(db, me, game([{ playerId: b, hits: [], done: true }]))).rejects.toThrow(/Nieprawidłowe serie/);
    await expect(saveC(db, me, game([{ playerId: a, hits: [{ to: b, by: 2 }] }]))).rejects.toThrow(/Nieprawidłowe serie/);
    await saveC(db, me, game(all));
    const saved = (await leagueGames(db, me.league.id)).find((g) => g.id === "tt1");
    expect(saved?.results.map((r) => [r.id, r.place])).toEqual([[a, 1], [c, 2], [b, 3]]);
    await deleteGame(db, me, "tt1");
  });

  it("odrzuca nieznany rodzaj, za mało graczy i serie po końcu gry", async () => {
    await expect(saveC(db, me, { ...survival("x", 1, 2, 3), mode: "inny" })).rejects.toThrow(/rodzaj gry/);
    await expect(saveC(db, me, { ...survival("x", 1, 2), players: ids.slice(0, 2) })).rejects.toThrow(/od 3 graczy/);
    await expect(saveC(db, me, survival("x", 10, 20, 30, 40, 50, 60))).rejects.toThrow(/Nieprawidłowe serie/);
  });

  it("Snajper: serwer sprawdza pola, a historia pokazuje punkty bez dogrywki", async () => {
    const [f1, f2, f3, f4, f5, extra] = sniperFields("sn1").map(String);
    const hit = (f: string, n: number) => ({ scored: n, darts: [0, 1, 2].map((i) => Number(i < n)), fields: [0, 1, 2].map((i) => (i < n ? f : "0")) });
    const all = [f1, f2, f3, f4, f5].flatMap((f) => [hit(f, 1), hit(f, 0), hit(f, 1)]);
    const game = (turns: object[], target = 5) => ({ id: "sn1", mode: "sniper", target, players: ids, turns });
    await expect(saveC(db, me, game(all))).rejects.toThrow(/nie jest zakończona/); // remis Oli i Marka
    await expect(saveC(db, me, game([hit("inne", 1)]))).rejects.toThrow(/Nieprawidłowe serie/);
    await expect(saveC(db, me, game(all, 6))).rejects.toThrow(/Niepełne dane/);
    await saveC(db, me, game([...all, hit(extra, 1), hit(extra, 3)]));
    const [g] = await leagueGames(db, me.league.id);
    expect(g).toMatchObject({ id: "sn1", mode: "sniper", target: 5 });
    expect(g.results.map((r) => [r.name, r.place, r.thrown])).toEqual([["Marek", 1, 5], ["Ola", 2, 5], ["Kuba", 3, 0]]);
    expect((await recentGamesOf(db, ids[1]))[0]).toMatchObject({ mode: "sniper", target: 5, place: 3 });
    // Przebieg: dogrywka zaznaczona, obca liga i nieznana gra odrzucone.
    const series = await gameSeries(db, me.league.id, "sn1");
    expect(series[ids[2]].map((s) => [s.scored, s.playoff])).toEqual([1, 1, 1, 1, 1].map((n) => [n, undefined] as unknown[]).concat([[3, true]]));
    expect(series[ids[1]]).toHaveLength(5);
    await expect(gameSeries(db, "inna", "sn1")).rejects.toThrow(/Nie ma już/);
    await deleteGame(db, me, "sn1");
  });

  it("Wojna drużyn: miejsce drużyny dla całego składu, drużyny w historii, serwer pilnuje składów", async () => {
    const four = [...ids, (await addMember(db, me, "Zosia")).id];
    const teams = [{ name: " Orły ", color: "#16a34a", players: [four[0], four[2]] }, { name: "", color: "#dc2626", players: [four[1], four[3]] }];
    const game = { id: "tm1", mode: "teams", target: 201, teams, players: four, turns: turns(180, 100, 21) };
    await expect(saveC(db, me, { ...game, players: [four[0], four[2], four[1], four[3]] })).rejects.toThrow(/równe/);
    await expect(saveC(db, me, { ...game, teams: undefined })).rejects.toThrow(/równe/);
    await expect(saveC(db, me, { ...game, target: 101 })).rejects.toThrow(/Niepełne dane/);
    await saveC(db, me, game);
    const [g] = await leagueGames(db, me.league.id);
    expect(g).toMatchObject({ id: "tm1", target: 201, teams: [{ ...teams[0], name: "Orły" }, { ...teams[1], name: "Czerwoni" }] });
    expect(Object.fromEntries(g.results.map((r) => [r.name, r.place]))).toEqual({ Ola: 1, Marek: 1, Kuba: 2, Zosia: 2 });
    expect((await recentGamesOf(db, ids[1]))[0]).toMatchObject({ mode: "teams", place: 2, players: 2 });
    await deleteGame(db, me, "tm1");
  });

  it("sama gra na eliminację liczy się jako aktywność ligi", async () => {
    await db.query("delete from games; delete from live_games; update leagues set created_at = now() - interval '90 days'");
    expect(await adminInactiveLeagues(db)).toEqual([]);
  });

  it("usunięcie gracza z taką grą to dezaktywacja, wynik zostaje; grę i historię da się wyczyścić", async () => {
    await removeMember(db, me, ids[1]);
    expect((await inactiveMembers(db, me.league.id)).map((m) => m.name)).toEqual(["Kuba"]);
    expect((await leagueGames(db, me.league.id))[0].results).toHaveLength(3);
    await deleteGame(db, me, "s1");
    expect(await leagueGames(db, me.league.id)).toEqual([]);

    await db.query("insert into mode_games (id, league_id, mode, turns) values ('s2', $1, 'killer', '[]')", [me.league.id]);
    await clearLeague(db, me, "games", "Biuro");
    expect((await db.query("select 1 from mode_games")).rowCount).toBe(0);
  });
});
