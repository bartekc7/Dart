import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureSchema } from "./db";
import {
  addMember,
  answerInvite,
  createLeague,
  deleteLiveGame,
  joinLeague,
  leagueGames,
  liveGame,
  liveGames,
  myGameInvite,
  newDeviceToken,
  publishLiveGame,
  requireMe,
  saveGame,
  type Me,
} from "./league";

/** Potwierdzanie udziału w grze ligowej. Prawdziwy Postgres (TEST_DATABASE_URL), własny schemat. */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("potwierdzanie udziału w grze", () => {
  let db: Pool;
  const ania = newDeviceToken();
  const bartek = newDeviceToken();
  const celina = newDeviceToken();
  let A: Me, B: Me, C: Me;
  let darek: string; // bez telefonu (dodany przez organizatora)

  beforeAll(async () => {
    db = new Pool({ connectionString: url, options: "-c search_path=lobby_test" });
    await db.query("drop schema if exists lobby_test cascade; create schema lobby_test;");
    await ensureSchema(db);
    await createLeague(db, ania, "Biuro", "Ania");
    A = await requireMe(db, ania);
    await joinLeague(db, bartek, A.league.joinCode, "Bartek");
    await joinLeague(db, celina, A.league.joinCode, "Celina");
    B = await requireMe(db, bartek);
    C = await requireMe(db, celina);
    darek = (await addMember(db, A, "Darek")).id;
  });
  afterAll(() => db?.end());

  const game = (id: string, players: string[], turns: number[] = []) => ({
    id,
    target: 101,
    players,
    turns: turns.map((s) => ({ scored: s })),
  });

  it("start wysyła zaproszenia tylko graczom z telefonem; bez potwierdzenia nie ma serii ani zapisu", async () => {
    const g = game("g1", [A.member.id, B.member.id, C.member.id, darek]);
    expect((await publishLiveGame(db, A, { ...g, rev: 1 })).created).toBe(true);

    const live = await liveGame(db, A.league.id, "g1");
    expect(live?.lobby).toMatchObject({ by: A.member.id, need: [B.member.id, C.member.id], free: [darek], ok: [], no: [] });
    // Zaproszenie widzą Bartek i Celina, a zaczynająca Ania nie.
    expect(await myGameInvite(db, B)).toMatchObject({ id: "g1", target: 101, by: "Ania", players: ["Ania", "Bartek", "Celina", "Darek"] });
    expect(await myGameInvite(db, A)).toBeNull();

    // Ania próbuje wpisać punkty i zapisać wynik bez zgody reszty.
    await expect(publishLiveGame(db, A, { ...game("g1", g.players, [101]), rev: 2 })).rejects.toThrow(/potwierdzili/);
    const done = game("g1", g.players, [101, 101, 101]);
    await expect(saveGame(db, A, done)).rejects.toThrow(/potwierdzili/);
    // Gra, której serwer w ogóle nie zna (np. zaczęta bez sieci), też nie przejdzie.
    await expect(saveGame(db, A, game("nieznana", g.players, [101, 101, 101]))).rejects.toThrow(/potwierdzili/);
    await expect(publishLiveGame(db, A, { ...game("nieznana2", g.players, [40]), rev: 1 })).rejects.toThrow(/potwierdzili/);

    await answerInvite(db, B, "g1", true);
    await answerInvite(db, B, "g1", true); // drugi telefon Bartka – bez błędu
    expect(await myGameInvite(db, B)).toBeNull();
    await expect(publishLiveGame(db, A, { ...game("g1", g.players, [101]), rev: 3 })).rejects.toThrow(/potwierdzili/);

    await answerInvite(db, C, "g1", true);
    expect((await liveGame(db, A.league.id, "g1"))?.lobby?.ok).toEqual([B.member.id, C.member.id]);
    await publishLiveGame(db, A, { ...game("g1", g.players, [101]), rev: 4 });
    await saveGame(db, A, done);
    expect((await leagueGames(db, A.league.id)).find((x) => x.id === "g1")?.results).toHaveLength(4);
  });

  it("po potwierdzeniu nie da się podmienić składu na niepotwierdzony", async () => {
    await publishLiveGame(db, A, { ...game("g2", [A.member.id, B.member.id, darek]), rev: 1 });
    await answerInvite(db, B, "g2", true);
    // Celina nie była zaproszona – dopisanie jej przy pierwszej serii nie przejdzie.
    await expect(
      publishLiveGame(db, A, { ...game("g2", [A.member.id, B.member.id, darek, C.member.id], [20]), rev: 2 }),
    ).rejects.toThrow(/potwierdzili/);
    await expect(saveGame(db, A, game("g2", [A.member.id, C.member.id, darek], [101, 101]))).rejects.toThrow(/potwierdzili/);
    // Skład zmienia tylko zaczynający.
    await expect(publishLiveGame(db, B, { ...game("g2", [A.member.id, B.member.id, darek]), rev: 3 })).rejects.toThrow(
      /zaczęła/,
    );
    await deleteLiveGame(db, A, "g2");
  });

  it("wynik dosłany po czasie: data końca gry zostaje, a podgląd przestaje „trwać”", async () => {
    const players = [A.member.id, B.member.id, darek];
    await publishLiveGame(db, A, { ...game("late", players), rev: 1 });
    await answerInvite(db, B, "late", true);
    await publishLiveGame(db, A, { ...game("late", players, [40]), rev: 2 });
    // Reszta gry bez zasięgu; wynik dochodzi dwa dni później.
    const DAY = 24 * 60 * 60 * 1000;
    const done = game("late", players, [40, 101, 101]);
    await saveGame(db, A, { ...done, finishedAgo: 2 * DAY });
    const savedAt = async () =>
      new Date((await leagueGames(db, A.league.id)).find((x) => x.id === "late")!.finishedAt).getTime();
    const first = await savedAt();
    expect(Math.abs(Date.now() - 2 * DAY - first)).toBeLessThan(60_000);
    const live = await liveGame(db, A.league.id, "late");
    expect(live?.finished).toBe(true);
    expect(live?.state.turns).toHaveLength(3);
    // Ponowny zapis (np. wejście na ekran wyników) nie przesuwa daty.
    await saveGame(db, A, { ...done, finishedAgo: 1000 });
    expect(await savedAt()).toBe(first);
  });

  it("odmowa, zmiana składu i limit 3 graczy", async () => {
    await publishLiveGame(db, A, { ...game("g3", [A.member.id, B.member.id, C.member.id, darek]), rev: 1 });
    await answerInvite(db, B, "g3", true);
    await answerInvite(db, C, "g3", false);
    expect(await myGameInvite(db, C)).toBeNull();
    // Odmowy nie da się zamienić na zgodę.
    await expect(answerInvite(db, C, "g3", true)).rejects.toThrow(/nieaktualne/);
    // Ania usuwa Celinę: potwierdzenie Bartka zostaje, gra rusza.
    await publishLiveGame(db, A, { ...game("g3", [A.member.id, B.member.id, darek]), rev: 2 });
    const lobby = (await liveGame(db, A.league.id, "g3"))?.lobby;
    expect(lobby).toMatchObject({ need: [B.member.id], ok: [B.member.id], no: [C.member.id] });
    await publishLiveGame(db, A, { ...game("g3", [A.member.id, B.member.id, darek], [30]), rev: 3 });
    // Po pierwszej serii skład i zaproszenia już się nie zmieniają.
    await expect(answerInvite(db, C, "g3", true)).rejects.toThrow(/nieaktualne/);
    await deleteLiveGame(db, A, "g3");

    // Za mało graczy także po zmianie składu.
    await publishLiveGame(db, A, { ...game("g4", [A.member.id, B.member.id, C.member.id]), rev: 1 });
    await expect(publishLiveGame(db, A, { ...game("g4", [A.member.id, B.member.id]), rev: 2 })).rejects.toThrow(/od 3 graczy/);
    await deleteLiveGame(db, A, "g4");
  });

  it("gra tylko z graczami bez telefonu rusza od razu", async () => {
    const e = (await addMember(db, A, "Ewa")).id;
    await publishLiveGame(db, A, { ...game("g5", [A.member.id, darek, e]), rev: 1 });
    await publishLiveGame(db, A, { ...game("g5", [A.member.id, darek, e], [101]), rev: 2 });
    await deleteLiveGame(db, A, "g5");
  });

  it("nikt nie odpowiada: po 30 minutach zaproszenie i gra znikają", async () => {
    await publishLiveGame(db, A, { ...game("g6", [A.member.id, B.member.id, C.member.id]), rev: 1 });
    expect(await myGameInvite(db, B)).not.toBeNull();
    await db.query("update live_games set updated_at = now() - interval '31 minutes' where id = 'g6'");
    expect(await myGameInvite(db, B)).toBeNull();
    expect((await liveGames(db, A.league.id)).map((g) => g.id)).not.toContain("g6");
    await expect(answerInvite(db, B, "g6", true)).rejects.toThrow(/nieaktualne/);
  });

  it("anulowana gra nie zaprasza i nie przyjmuje odpowiedzi", async () => {
    await publishLiveGame(db, A, { ...game("g7", [A.member.id, B.member.id, C.member.id]), rev: 1 });
    await deleteLiveGame(db, A, "g7");
    expect(await myGameInvite(db, B)).toBeNull();
    await expect(answerInvite(db, B, "g7", true)).rejects.toThrow(/nieaktualne/);
    await expect(saveGame(db, A, game("g7", [A.member.id, B.member.id, C.member.id], [101, 101]))).rejects.toThrow(
      /potwierdzili/,
    );
  });

  it("gra sprzed potwierdzania (bez zaproszeń) toczy się i zapisuje jak dawniej", async () => {
    const players = [A.member.id, B.member.id, C.member.id];
    await db.query("insert into live_games (id, league_id, state, rev) values ('stara', $1, '{}', 0)", [A.league.id]);
    await publishLiveGame(db, A, { ...game("stara", players, [40]), rev: 1 });
    expect((await liveGame(db, A.league.id, "stara"))?.lobby).toBeNull();
    await saveGame(db, A, game("stara", players, [40, 101, 101]));
    expect(await myGameInvite(db, B)).toBeNull();
  });
});
