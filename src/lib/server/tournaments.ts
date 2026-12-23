import { randomUUID } from "node:crypto";
import { bracketOf, bracketPlaces, isReady, matchOf, MAX_TOURNAMENT_PLAYERS, nextMatch, TOURNAMENT_TARGETS, type Bracket } from "../game/bracket";
import { currentPlayer, enoughPlayers, MIN_PLAYERS, placeOf } from "../game/engine";
import { seededShuffle } from "../game/shuffle";
import type { GameState, MatchRef, Player, PlayerId } from "../game/types";
import type { Db } from "./db";
import { isUniqueViolation, listMembers, lobbyFor, unconfirmed, UserError, type Lobby, type Me } from "./league";

/*
 * Turnieje ligi. Zakładający wybiera graczy, a każdy potwierdza udział raz, na początku.
 * Gdy wszyscy odpowiedzą, serwer losuje drabinkę i turniej rusza. Stan drabinki wynika
 * z kolejności graczy i zapisanych meczów (mode_games), więc nigdzie go nie trzymamy.
 */

const NO_TOURNAMENT = "Nie ma takiego turnieju.";
const MATCH_TAKEN = "Ten mecz już rozegrano.";
/** Po tylu minutach bez serii mecz można zacząć od nowa na innym telefonie. */
const MATCH_STALE = "30 minutes";

export interface MatchResult {
  no: number;
  gameId: string;
  winner: PlayerId;
  /** Wygrana bez gry. */
  walkover: boolean;
}

export interface Tournament {
  id: string;
  target: number;
  status: "lobby" | "active" | "finished";
  /** Po starcie w wylosowanej kolejności. */
  players: Player[];
  lobby: Lobby;
  results: MatchResult[];
  /** Mecze liczone teraz na czyimś telefonie. */
  live: { no: number; gameId: string }[];
  createdBy: string | null;
  finishedAt: string | null;
}

interface Row {
  id: string;
  target: number;
  players: PlayerId[];
  lobby: Lobby;
  created_by: string | null;
  started_at: Date | null;
  finished_at: Date | null;
}

const SELECT = "select id, target, players, lobby, created_by, started_at, finished_at from tournaments where league_id = $1 and cancelled_at is null";

async function find(db: Db, leagueId: string, id: unknown): Promise<Row> {
  const { rows } = typeof id === "string" && id.length <= 64 ? await db.query(`${SELECT} and id = $2`, [leagueId, id]) : { rows: [] };
  if (!rows[0]) throw new UserError(NO_TOURNAMENT, 404);
  return rows[0];
}

async function resultsOf(db: Db, ids: string[]): Promise<Map<string, MatchResult[]>> {
  const { rows } = await db.query(
    `select g.tournament_id, g.match_no, g.id, r.member_id, jsonb_array_length(g.turns) = 0 as walkover
       from mode_games g join mode_results r on r.game_id = g.id and r.place = 1
      where g.tournament_id = any($1) order by g.match_no`,
    [ids],
  );
  const out = new Map<string, MatchResult[]>(ids.map((id) => [id, []]));
  for (const r of rows) out.get(r.tournament_id)!.push({ no: r.match_no, gameId: r.id, winner: r.member_id, walkover: r.walkover });
  return out;
}

const bracket = (players: PlayerId[], results: MatchResult[]): Bracket => bracketOf(players, new Map(results.map((r) => [r.no, r.winner])));

async function liveMatches(db: Db, leagueId: string, id: string): Promise<Tournament["live"]> {
  const { rows } = await db.query(
    `select id, (state->'tournament'->>'no')::int as no from live_games
      where league_id = $1 and state->'tournament'->>'id' = $2 and not finished and not cancelled
        and updated_at > now() - interval '${MATCH_STALE}'`,
    [leagueId, id],
  );
  return rows.map((r) => ({ no: r.no, gameId: r.id }));
}

async function view(db: Db, leagueId: string, t: Row): Promise<Tournament> {
  const [members, results, live] = await Promise.all([listMembers(db, leagueId, true), resultsOf(db, [t.id]), liveMatches(db, leagueId, t.id)]);
  const names = new Map(members.map((m) => [m.id, m.name]));
  return {
    id: t.id,
    target: t.target,
    status: t.finished_at ? "finished" : t.started_at ? "active" : "lobby",
    players: t.players.map((id) => ({ id, name: names.get(id) ?? "Usunięty gracz" })),
    lobby: t.lobby,
    results: results.get(t.id)!,
    live,
    createdBy: t.created_by,
    finishedAt: t.finished_at?.toISOString() ?? null,
  };
}

export async function getTournament(db: Db, me: Me, id: string): Promise<Tournament> {
  return view(db, me.league.id, await find(db, me.league.id, id));
}

/** Trwający turniej ligi (także zbierający graczy). */
export async function openTournament(db: Db, leagueId: string): Promise<Tournament | null> {
  const { rows } = await db.query(`${SELECT} and finished_at is null`, [leagueId]);
  return rows[0] ? view(db, leagueId, rows[0]) : null;
}

export async function createTournament(db: Db, me: Me, input: { players?: unknown; target?: unknown }): Promise<{ id: string; invited: string[] }> {
  const target = Number(input.target);
  if (!TOURNAMENT_TARGETS.includes(target)) throw new UserError("Wybierz, do ilu gracie.");
  const active = new Set((await listMembers(db, me.league.id)).map((m) => m.id));
  const ids = Array.isArray(input.players) ? [...new Set(input.players)] : [];
  if (!ids.every((p): p is string => active.has(p as string))) throw new UserError("W turnieju jest gracz spoza ligi.");
  if (!enoughPlayers(ids.length)) throw new UserError(`Turniej jest od ${MIN_PLAYERS} graczy.`);
  if (ids.length > MAX_TOURNAMENT_PLAYERS) throw new UserError(`W turnieju może grać najwyżej ${MAX_TOURNAMENT_PLAYERS} osób.`);
  const id = randomUUID();
  // Zakładający nie musi grać, ale jeśli gra, jest potwierdzony od razu.
  const lobby = await lobbyFor(db, me, ids);
  try {
    await db.query("insert into tournaments (id, league_id, target, players, lobby, created_by) values ($1, $2, $3, $4, $5, $6)", [
      id,
      me.league.id,
      target,
      JSON.stringify(ids),
      JSON.stringify(lobby),
      me.member.id,
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new UserError("W lidze trwa już turniej. Najpierw go dokończcie albo anulujcie.", 409);
    throw e;
  }
  await startIfReady(db, me.league.id, id);
  return { id, invited: lobby.need };
}

/** Gdy wszyscy odpowiedzieli i zostało dość osób, losuje drabinkę i zaczyna turniej. */
async function startIfReady(db: Db, leagueId: string, id: string) {
  const t = await find(db, leagueId, id);
  if (t.started_at) return;
  const playing = t.players.filter((p) => !t.lobby.no.includes(p));
  if (!enoughPlayers(playing.length) || unconfirmed(t.lobby, playing).length > 0) return;
  // Warunek na lobby: gdy ktoś w tej chwili zmienił skład, losuje jego zapytanie.
  await db.query("update tournaments set players = $2, started_at = now() where id = $1 and started_at is null and lobby = $3 and players = $4", [
    id,
    JSON.stringify(seededShuffle([...playing].sort(), randomUUID())),
    JSON.stringify(t.lobby),
    JSON.stringify(t.players),
  ]);
}

export async function answerTournament(db: Db, me: Me, id: string, yes: boolean) {
  const key = yes ? "ok" : "no";
  const { rowCount } = await db.query(
    `update tournaments set lobby = jsonb_set(lobby, '{${key}}', (lobby->'${key}') || to_jsonb($3::text))
      where id = $1 and league_id = $2 and started_at is null and cancelled_at is null
        and players ? $3 and lobby->'need' ? $3 and not (lobby->'ok' ? $3) and not (lobby->'no' ? $3)`,
    [id, me.league.id, me.member.id],
  );
  if (!rowCount) {
    // Ta sama odpowiedź z drugiego telefonu gracza – bez błędu.
    const t = await find(db, me.league.id, id);
    if (!t.lobby[key].includes(me.member.id)) throw new UserError("To zaproszenie jest już nieaktualne.", 404);
  }
  await startIfReady(db, me.league.id, id);
}

function requireManager(me: Me, t: Row) {
  if (!me.member.isOrganizer && t.created_by !== me.member.id) throw new UserError("Może to zrobić tylko organizator ligi albo osoba, która założyła turniej.", 403);
}

/** Usuwa ze składu kogoś, kto nie odpowiada na zaproszenie. */
export async function removeFromTournament(db: Db, me: Me, id: string, memberId: unknown) {
  const t = await find(db, me.league.id, id);
  requireManager(me, t);
  if (t.started_at) throw new UserError("Turniej już się zaczął.", 409);
  if (typeof memberId !== "string") throw new UserError("Nie ma takiego gracza w turnieju.");
  await db.query("update tournaments set players = players - $2::text where id = $1 and started_at is null", [id, memberId]);
  await startIfReady(db, me.league.id, id);
}

/** Anulowany turniej znika, ale jego mecze zostają w bazie. */
export async function cancelTournament(db: Db, me: Me, id: string) {
  const t = await find(db, me.league.id, id);
  requireManager(me, t);
  if (t.finished_at) throw new UserError("Ten turniej już się skończył.", 409);
  await db.query("update tournaments set cancelled_at = now() where id = $1", [id]);
}

export interface TournamentInvite {
  id: string;
  target: number;
  by: string;
  players: string[];
}

/** Zaproszenie do turnieju, na które ten gracz jeszcze nie odpowiedział. */
export async function myTournamentInvite(db: Db, me: Me): Promise<TournamentInvite | null> {
  const { rows } = await db.query(
    `${SELECT} and finished_at is null and started_at is null and players ? $2
        and lobby->'need' ? $2 and not (lobby->'ok' ? $2) and not (lobby->'no' ? $2)`,
    [me.league.id, me.member.id],
  );
  if (!rows[0]) return null;
  const t = await view(db, me.league.id, rows[0]);
  const members = await listMembers(db, me.league.id, true);
  return { id: t.id, target: t.target, by: members.find((m) => m.id === t.createdBy)?.name ?? "Ktoś", players: t.players.map((p) => p.name) };
}

/** Odwołanie do meczu z telefonu (nieufne dane). */
export function parseMatchRef(raw: unknown): MatchRef | null {
  const { id, no } = (raw ?? {}) as { id?: unknown; no?: unknown };
  return typeof id === "string" && id.length <= 64 && Number.isInteger(no) ? { id, no: no as number } : null;
}

/**
 * Czy tę grę wolno liczyć i zapisać jako mecz turnieju: para wynika z drabinki, mecz nie ma
 * innego wyniku, a poprawka zwycięzcy nie zmienia meczu, który już rozegrano dalej.
 */
export async function requireMatch(db: Db, me: Me, state: GameState) {
  const { id, no } = state.tournament!;
  const t = await find(db, me.league.id, id);
  if (!t.started_at) throw new UserError("Turniej jeszcze się nie zaczął.", 409);
  const results = (await resultsOf(db, [id])).get(id)!;
  const saved = results.find((r) => r.gameId === state.id);
  const before = bracket(t.players, results.filter((r) => r !== saved));
  const match = matchOf(before, no);
  const pair = state.players.map((p) => p.id);
  if (!match || t.target !== state.settings.target || !match.a.player || !match.b.player || !pair.includes(match.a.player) || !pair.includes(match.b.player))
    throw new UserError("Tego meczu nie ma w drabince.", 409);
  if (match.winner) throw new UserError(MATCH_TAKEN, 409);
  if (saved && currentPlayer(state) === null && placeOf(state, saved.winner) === 1) return;
  if (saved || results.some((r) => r.no === nextMatch(before, no)?.no)) await requireNextUntouched(db, me.league.id, t, results, no);
  if (state.turns.length === 0) {
    const other = (await liveMatches(db, me.league.id, id)).find((l) => l.no === no && l.gameId !== state.id);
    if (other) throw new UserError("Ten mecz jest już liczony na innym telefonie.", 409);
  }
}

async function requireNextUntouched(db: Db, leagueId: string, t: Row, results: MatchResult[], no: number) {
  const next = nextMatch(bracket(t.players, results), no)?.no;
  if (next === undefined) return;
  if (results.some((r) => r.no === next) || (await liveMatches(db, leagueId, t.id)).some((l) => l.no === next))
    throw new UserError("Następny mecz zwycięzcy już się zaczął, więc tego wyniku nie da się zmienić.", 409);
}

/** Po zapisie meczu: turniej z rozstrzygniętym finałem jest zakończony. */
export async function closeIfFinished(db: Db, id: string) {
  const { rows } = await db.query("select players from tournaments where id = $1", [id]);
  if (bracket(rows[0].players, (await resultsOf(db, [id])).get(id)!).champion)
    await db.query("update tournaments set finished_at = now() where id = $1 and finished_at is null", [id]);
}

/** Przed cofnięciem wyniku meczu: sprawdza, czy wolno, i otwiera turniej, jeśli to był finał. */
export async function reopenForUndo(db: Db, leagueId: string, id: string, no: number) {
  const t = await find(db, leagueId, id);
  await requireNextUntouched(db, leagueId, t, (await resultsOf(db, [id])).get(id)!, no);
  if (!t.finished_at) return;
  try {
    await db.query("update tournaments set finished_at = null where id = $1", [id]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new UserError("W lidze trwa już następny turniej, więc tego wyniku nie da się cofnąć.", 409);
    throw e;
  }
}

/** Walkower: ktoś nie może zagrać, więc rywal przechodzi dalej bez meczu. */
export async function walkover(db: Db, me: Me, id: string, no: unknown, winner: unknown) {
  const t = await find(db, me.league.id, id);
  requireManager(me, t);
  const match = t.started_at ? matchOf(bracket(t.players, (await resultsOf(db, [id])).get(id)!), Number(no)) : null;
  if (!match || !isReady(match) || (winner !== match.a.player && winner !== match.b.player)) throw new UserError("Tego meczu nie można rozstrzygnąć walkowerem.", 409);
  if ((await liveMatches(db, me.league.id, id)).some((l) => l.no === match.no)) throw new UserError("Ten mecz właśnie trwa.", 409);
  const loser = winner === match.a.player ? match.b.player : match.a.player;
  try {
    // Mecz i oba miejsca jednym poleceniem, żeby nie został mecz bez zwycięzcy.
    await db.query(
      `with g as (
         insert into mode_games (id, league_id, mode, target, turns, created_by, tournament_id, match_no)
         values ($1, $2, 'match', $3, '[]', $4, $5, $6) returning id)
       insert into mode_results (game_id, member_id, place) select g.id, x.member_id, x.place from g, (values ($7::text, 1), ($8::text, 2)) as x (member_id, place)`,
      [randomUUID(), me.league.id, t.target, me.member.id, id, match.no, winner, loser],
    );
  } catch (e) {
    if (isUniqueViolation(e)) throw new UserError(MATCH_TAKEN, 409);
    throw e;
  }
  await closeIfFinished(db, id);
}

/** Zakończony turniej w historii gier. */
export interface TournamentRecord {
  id: string;
  target: number;
  finishedAt: string;
  results: (Player & { place: number })[];
}

export async function tournamentHistory(db: Db, leagueId: string, limit = 50): Promise<TournamentRecord[]> {
  const { rows } = await db.query(`${SELECT} and finished_at is not null order by finished_at desc limit $2`, [leagueId, limit]);
  if (!rows.length) return [];
  const [results, members] = await Promise.all([resultsOf(db, rows.map((r) => r.id)), listMembers(db, leagueId, true)]);
  const names = new Map(members.map((m) => [m.id, m.name]));
  return (rows as Row[]).map((t) => ({
    id: t.id,
    target: t.target,
    finishedAt: t.finished_at!.toISOString(),
    results: [...bracketPlaces(bracket(t.players, results.get(t.id)!))]
      .map(([id, place]) => ({ id, name: names.get(id) ?? "Usunięty gracz", place }))
      .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name, "pl")),
  }));
}
