/**
 * Tylko do testów: udaje, że wszyscy gracze potwierdzili udział w grze
 * (zamiast odpowiadać na zaproszenie z każdego telefonu po kolei).
 */
import type { Db } from "./db";
import { publishLiveGame, saveGame, type GameInput, type Me } from "./league";

export async function confirmAll(db: Db, me: Me, input: GameInput) {
  const players = Array.isArray(input.players) ? (input.players as string[]) : [];
  const others = players.filter((p) => p !== me.member.id);
  const lobby = { by: me.member.id, need: others, free: [], ok: others, no: [] };
  await db.query(
    `insert into live_games (id, league_id, state, scorer_id, finished, rev, lobby, updated_at)
     values ($1, $2, '{"turns": []}', $3, true, 0, $4, '2000-01-01')
     on conflict (id) do update set lobby = jsonb_set(live_games.lobby, '{ok}', live_games.lobby->'need')
     where live_games.lobby is not null and live_games.league_id = excluded.league_id`,
    [input.id, me.league.id, me.member.id, JSON.stringify(lobby)],
  );
}

/** Zapis wyniku gry, którą wszyscy potwierdzili. */
export async function saveC(db: Db, me: Me, input: GameInput) {
  await confirmAll(db, me, input);
  return saveGame(db, me, input);
}

/** Stan gry na żywo; start (bez serii) idzie jak z aplikacji, potem wszyscy potwierdzają. */
export async function publishC(db: Db, me: Me, input: GameInput & { rev?: unknown }) {
  const turns = Array.isArray(input.turns) ? input.turns : [];
  if (turns.length === 0) {
    const out = await publishLiveGame(db, me, input);
    await confirmAll(db, me, input);
    return out;
  }
  await confirmAll(db, me, input);
  return publishLiveGame(db, me, input);
}
