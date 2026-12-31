import {
  endingSeason,
  galaAvailable,
  galaAwards,
  galaSeason,
  placeRows,
  seasonWrap,
  type GalaAward,
  type GalaGame,
  type SeasonWrap,
} from "../game/gala";
import type { RankingRow } from "../game/history";
import { seasonKey, seasonLabel } from "../game/seasons";
import type { Turn } from "../game/types";
import type { Db } from "./db";
import { leagueSeasons, listMembers } from "./league";
import { notifyGala, type PushSender } from "./push";

export interface GalaPlayer {
  id: string;
  name: string;
  color: number;
  icon: string | null;
}

export interface Gala {
  season: string;
  label: string;
  /** Miejsca 1–3 (przy remisie więcej osób). */
  podium: (RankingRow & GalaPlayer & { place: number })[];
  awards: (Omit<GalaAward, "memberId"> & { player: GalaPlayer })[];
  /** „Twój sezon w liczbach” dla oglądającego (brak, gdy w sezonie nie grał). */
  mine?: Wrap;
}

export type Wrap = Omit<SeasonWrap, "nemesis" | "victim"> & {
  player: GalaPlayer;
  place: number;
  of: number;
  nemesis?: { player: GalaPlayer; times: number; shared: number };
  victim?: { player: GalaPlayer; times: number; shared: number };
};

/** Gry sezonu od najstarszej, z seriami i czasem. */
async function seasonGames(db: Db, leagueId: string, season: string): Promise<GalaGame[]> {
  const { rows } = await db.query(
    `select g.finished_at, g.turns, to_jsonb(g) ->> 'started_at' as started_at, to_jsonb(g) ->> 'ended_at' as ended_at,
            coalesce((select json_agg(json_build_object('memberId', r.member_id, 'place', r.place))
                        from game_results r where r.game_id = g.id), '[]') as results
       from games g where g.league_id = $1 order by g.finished_at`,
    [leagueId],
  );
  return rows
    .filter((r) => seasonKey(new Date(r.finished_at)) === season && r.results.length > 1)
    .map((r) => ({
      turns: (r.turns as Turn[]) ?? [],
      results: r.results,
      durationMs: r.started_at && r.ended_at ? Date.parse(r.ended_at) - Date.parse(r.started_at) : null,
    }));
}

/**
 * Gala dla ligi albo null (nie pora na nią albo w sezonie nie było gier).
 * `wanted` – sezon do obejrzenia ponownie z ekranu „Sezony”.
 */
export async function leagueGala(db: Db, leagueId: string, now: Date = new Date(), memberId?: string, wanted?: string): Promise<Gala | null> {
  const season = wanted ? (galaAvailable(wanted, now) ? wanted : null) : galaSeason(now);
  if (!season) return null;
  const summary = (await leagueSeasons(db, leagueId, now)).find((s) => s.key === season);
  if (!summary?.games) return null;
  const members = new Map((await listMembers(db, leagueId, true)).map((m) => [m.id, m]));
  const player = (id: string): GalaPlayer => {
    const m = members.get(id)!;
    return { id, name: m.name, color: m.color, icon: m.icon };
  };
  const games = await seasonGames(db, leagueId, season);
  const rows = placeRows(summary.rows);
  const wrap = memberId ? seasonWrap(games, memberId) : null;
  const rival = (r: SeasonWrap["nemesis"]) => r && { player: player(r.memberId), times: r.times, shared: r.shared };
  const mine: Wrap | undefined = wrap
    ? {
        ...wrap,
        player: player(memberId!),
        place: rows.find((r) => r.id === memberId)!.place,
        of: rows.length,
        nemesis: rival(wrap.nemesis),
        victim: rival(wrap.victim),
      }
    : undefined;
  return {
    ...(mine ? { mine } : {}),
    season,
    label: seasonLabel(season, summary.name),
    podium: rows
      .filter((r) => r.place <= 3)
      .map((r) => ({ ...r, ...player(r.id!) })),
    awards: galaAwards(games, summary.rows).map(({ memberId, ...a }) => ({
      ...a,
      player: player(memberId),
    })),
  };
}

/**
 * Powiadomienie o gali: raz na ligę i sezon, tylko ostatniego dnia od 16:00.
 * Wywołuje je cron i pierwsze odświeżenie ligi po 16:00 (`leagueId`), bo cron
 * w darmowym planie Vercela potrafi się spóźnić prawie godzinę.
 */
export async function sendGalaPush(db: Db, now: Date = new Date(), leagueId?: string, send?: PushSender) {
  const season = endingSeason(now);
  if (!season) return;
  // Z zapasem na strefę czasową; dokładny sezon sprawdza seasonKey.
  const { rows } = await db.query(
    `select g.league_id, g.finished_at from games g
      where g.finished_at > $1::timestamptz - interval '95 days' and ($2::text is null or g.league_id = $2)
        and not exists (select 1 from gala_push p where p.league_id = g.league_id and p.season = $3)`,
    [now, leagueId ?? null, season],
  );
  const leagues = new Set<string>(rows.filter((r) => seasonKey(new Date(r.finished_at)) === season).map((r) => r.league_id));
  for (const id of leagues) {
    // Cron i telefon naraz: wysyła tylko ten, kto pierwszy zapisze wiersz.
    const claimed = await db.query("insert into gala_push (league_id, season) values ($1, $2) on conflict do nothing returning 1", [id, season]);
    if (!claimed.rows.length) continue;
    const name = (await db.query("select name from season_names where league_id = $1 and season = $2", [id, season])).rows[0]?.name;
    await notifyGala(db, id, season, seasonLabel(season, name), send);
  }
}
