import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { scheduleOf } from "../game/tournament";
import { ensureSchema } from "./db";
import { addMember, clearLeague, createLeague, deleteGame, gameSeries, leagueGames, leagueRanking, memberStats, newDeviceToken, publishLiveGame, recentGamesOf, removeMember, requireMe, saveGame, type Me } from "./league";
import {
  answerTournament,
  cancelTournament,
  createTournament,
  getTournament,
  myTournamentInvite,
  openTournament,
  removeFromTournament,
  tournamentHistory,
  walkover,
} from "./tournaments";

/** Turnieje na prawdziwym Postgresie (TEST_DATABASE_URL, jak league.test.ts). */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("turnieje w bazie", () => {
  let db: Pool;
  let me: Me;
  let ids: string[];
  /** Gracz z telefonem w lidze (bez uprawnień organizatora). */
  const as = (id: string): Me => ({ ...me, member: { ...me.member, id, isOrganizer: false } });
  /** Potwierdzenia wymagają telefonu, więc wszyscy poza Olą go mają. */
  const giveDevice = (id: string) => db.query("insert into devices (token_hash, member_id) values ($1, $2)", [`tel-${id}`, id]);

  const matchesOf = async (id: string) => {
    const t = await getTournament(db, me, id);
    return scheduleOf(t.kind, t.players.map((p) => p.id), t.results).rounds.flatMap((r) => r.matches);
  };
  /** Mecz do 101: pierwszy na liście kończy pierwszą serią. */
  const play = (id: string, no: number, players: string[], gameId = `${id}-${no}`) => ({
    id: gameId,
    mode: "match",
    target: 101,
    players,
    tournament: { id, no },
    turns: [{ scored: 101 }],
  });

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url });
    await admin.query("drop schema if exists tournaments_test cascade; create schema tournaments_test;");
    await admin.end();
    db = new Pool({ connectionString: url, options: "-c search_path=tournaments_test" });
    await ensureSchema(db);
    const token = newDeviceToken();
    await createLeague(db, token, "Biuro", "Ola");
    me = await requireMe(db, token);
    ids = [me.member.id];
    for (const name of ["Kuba", "Marek", "Zosia", "Iga"]) ids.push((await addMember(db, me, name)).id);
    for (const id of ids.slice(1)) await giveDevice(id);
  });
  afterAll(() => db?.end());

  it("zbiera potwierdzenia i losuje drabinkę, gdy wszyscy odpowiedzą", async () => {
    await expect(createTournament(db, me, { players: ids.slice(0, 2), target: 101 })).rejects.toThrow(/od 3 graczy/);
    await expect(createTournament(db, me, { players: ids, target: 150 })).rejects.toThrow(/do ilu/);
    await expect(createTournament(db, me, { players: [...ids, "obcy"], target: 101 })).rejects.toThrow(/spoza ligi/);

    const { id, invited } = await createTournament(db, me, { players: ids, target: 101 });
    expect([...invited].sort()).toEqual(ids.slice(1).sort());
    await expect(createTournament(db, me, { players: ids, target: 101 })).rejects.toThrow(/trwa już turniej/);
    expect(await myTournamentInvite(db, as(ids[1]))).toMatchObject({ id, by: "Ola", target: 101 });
    expect(await myTournamentInvite(db, me)).toBeNull();
    await expect(saveGame(db, me, play(id, 1, ids.slice(0, 2)))).rejects.toThrow(/jeszcze się nie zaczął/);

    await answerTournament(db, as(ids[1]), id, true);
    await answerTournament(db, as(ids[1]), id, true); // drugi telefon tej samej osoby
    await answerTournament(db, as(ids[2]), id, false);
    await answerTournament(db, as(ids[3]), id, true);
    expect((await getTournament(db, me, id)).status).toBe("lobby");
    await expect(removeFromTournament(db, as(ids[1]), id, ids[4])).rejects.toThrow(/tylko organizator/);
    await removeFromTournament(db, me, id, ids[4]);
    const t = await openTournament(db, me.league.id);
    expect(t).toMatchObject({ id, status: "active" });
    expect(t!.players.map((p) => p.name).sort()).toEqual(["Kuba", "Ola", "Zosia"]);

    await expect(cancelTournament(db, as(ids[1]), id)).rejects.toThrow(/tylko organizator/);
    await cancelTournament(db, me, id);
    expect(await openTournament(db, me.league.id)).toBeNull();
  });

  it("mecze przesuwają drabinkę, a po finale turniej jest w historii i poza rankingiem", async () => {
    const { id } = await createTournament(db, me, { players: ids.slice(0, 4), target: 101 });
    for (const p of ids.slice(1, 4)) await answerTournament(db, as(p), id, true);
    const [m1, m2, final] = await matchesOf(id);
    const [a, b, c, d] = [m1.a.player!, m1.b.player!, m2.a.player!, m2.b.player!];
    expect(final.a.player).toBeNull();

    await expect(saveGame(db, me, play(id, 1, [a, c]))).rejects.toThrow(/nie ma w turnieju/);
    await expect(saveGame(db, me, play(id, 3, [a, c]))).rejects.toThrow(/nie ma w turnieju/);
    await expect(saveGame(db, me, { ...play(id, 1, [a, b]), target: 201, turns: [{ scored: 180 }, { scored: 0 }, { scored: 21 }] })).rejects.toThrow(/nie ma w turnieju/);

    // Mecz trwa na jednym telefonie, więc drugi go nie zacznie, a walkower nie przejdzie.
    await publishLiveGame(db, me, { ...play(id, 1, [a, b]), turns: [], rev: 1 });
    expect((await getTournament(db, me, id)).live).toEqual([{ no: 1, gameId: `${id}-1` }]);
    await expect(publishLiveGame(db, me, { ...play(id, 1, [b, a], "inny"), turns: [], rev: 1 })).rejects.toThrow(/innym telefonie/);
    await expect(walkover(db, me, id, 1, a)).rejects.toThrow(/właśnie trwa/);

    await saveGame(db, me, play(id, 1, [b, a]));
    await saveGame(db, me, play(id, 1, [b, a])); // ponowiona wysyłka
    await expect(saveGame(db, me, play(id, 1, [a, b], "drugi"))).rejects.toThrow(/już rozegrano/);
    await expect(walkover(db, as(ids[1]), id, 2, d)).rejects.toThrow(/tylko organizator/);
    await expect(walkover(db, me, id, 2, a)).rejects.toThrow(/walkowerem/);
    await walkover(db, me, id, 2, d);
    expect(await gameSeries(db, me.league.id, `${id}-1`)).toEqual({ [b]: [{ scored: 101 }] });
    expect((await getTournament(db, me, id)).results.map((r) => [r.no, r.winner, r.walkover])).toEqual([[1, b, false], [2, d, true]]);

    await saveGame(db, me, play(id, 3, [d, b]));
    expect((await getTournament(db, me, id)).status).toBe("finished");
    await expect(deleteGame(db, me, `${id}-1`)).rejects.toThrow(/Następny mecz/);
    await expect(saveGame(db, me, play(id, 1, [a, b]))).rejects.toThrow(/Następny mecz/);

    const [record] = await tournamentHistory(db, me.league.id);
    expect(record).toMatchObject({ id, target: 101 });
    expect(record.results.map((r) => [r.id, r.place]).slice(0, 2)).toEqual([[d, 1], [b, 2]]);
    expect(record.results.slice(2).map((r) => r.place)).toEqual([3, 3]);
    expect(await leagueGames(db, me.league.id)).toEqual([]);
    expect(await recentGamesOf(db, d)).toEqual([]);
    expect((await leagueRanking(db, me.league.id)).games).toBe(0);
    expect((await memberStats(db, me.league.id, d)).games).toBe(0);

    // Cofnięty finał otwiera turniej, ale nie wtedy, gdy trwa już następny.
    await deleteGame(db, me, `${id}-3`);
    expect((await openTournament(db, me.league.id))?.id).toBe(id);
    await saveGame(db, me, play(id, 3, [b, d], "final2"));
    const next = await createTournament(db, me, { players: ids, target: 201 });
    await expect(deleteGame(db, me, "final2")).rejects.toThrow(/następny turniej/);
    await cancelTournament(db, me, next.id);
  });

  it("każdy z każdym: tabela liczy się z meczów, a turniej kończy się po ostatnim", async () => {
    await expect(createTournament(db, me, { kind: "inny", players: ids, target: 101 })).rejects.toThrow(/rodzaj turnieju/);
    const three = ids.slice(0, 3);
    const { id } = await createTournament(db, me, { kind: "roundrobin", players: three, target: 101 });
    expect(await myTournamentInvite(db, as(ids[1]))).toMatchObject({ kind: "roundrobin" });
    for (const p of three.slice(1)) await answerTournament(db, as(p), id, true);
    const matches = await matchesOf(id);
    expect(matches).toHaveLength(3);
    const no = (x: string, y: string) => matches.find((m) => [m.a.player, m.b.player].includes(x) && [m.a.player, m.b.player].includes(y))!.no;
    const [a, b, c] = three;
    // Mecze w dowolnej kolejności; w pierwszym zwycięzca rzuca drugi, a seria za duża się nie liczy.
    await saveGame(db, me, { ...play(id, no(a, b), [b, a]), turns: [{ scored: 100 }, { scored: 41 }, { scored: 60 }, { scored: 60 }] });
    expect((await getTournament(db, me, id)).results[0].scores).toEqual([{ id: a, points: 101, series: 2 }, { id: b, points: 100, series: 2 }]);
    await saveGame(db, me, play(id, no(b, c), [b, c]));
    expect((await getTournament(db, me, id)).status).toBe("active");
    await walkover(db, me, id, no(a, c), c);
    expect((await tournamentHistory(db, me.league.id))[0]).toMatchObject({
      id,
      kind: "roundrobin",
      // Po jednej wygranej: średnie 67, 50,5 i brak rzutów.
      results: [{ id: b, place: 1 }, { id: a, place: 2 }, { id: c, place: 3 }],
    });
    await deleteGame(db, me, `${id}-${no(a, b)}`); // cofnąć można każdy mecz
    expect((await openTournament(db, me.league.id))?.id).toBe(id);
    await cancelTournament(db, me, id);
  });

  it("gracz z turnieju po usunięciu z ligi zostaje w historii, a czyszczenie gier usuwa turnieje", async () => {
    await removeMember(db, me, ids[1]);
    expect((await tournamentHistory(db, me.league.id))[0].results.map((r) => r.name)).toContain("Kuba");
    await clearLeague(db, me, "games", "Biuro");
    expect(await tournamentHistory(db, me.league.id)).toEqual([]);
  });
});
