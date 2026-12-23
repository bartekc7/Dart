import { countsDown } from "./modes";
import { currentPlayer, finishOrder, remainingFor } from "./engine";
import { seededRandom } from "./shuffle";
import type { GameState, PlayerId, Turn } from "./types";

/*
 * Kursy na wygraną w podglądzie: odwrotność szansy, że gracz pierwszy zejdzie do zera.
 * Szansę daje wielokrotne dogranie gry do końca seriami, które gracze rzucali wcześniej.
 * - Daleko od zera losujemy punkty serii.
 * - W końcówce liczy się celność, więc losujemy, jaką część brakujących punktów ktoś zdobył
 *   (1 = trafione równo, więcej = seria za duża).
 * - Komu brakuje własnych serii, temu dokładamy serie całej ligi.
 */

/** Ile zostało, od kiedy zaczyna się końcówka, i jej przedziały (górne granice). */
const ENDGAME = [20, 40, 60];
/** Tyle serii ligi „waży” przy własnych seriach gracza. */
const LEAGUE_WEIGHT = 12;
/** Poniżej tylu serii w lidze kursy byłyby zgadywaniem, więc ich nie pokazujemy. */
const MIN_LEAGUE_SERIES = 30;
const MAX_SAMPLES = 200;
const ROUNDS = 4000;
/** Gra bez końca (np. same pudła) nie zawiesi telefonu. */
const MAX_SERIES = 400;
/** Zapas na przedziały, w których liga nie ma jeszcze żadnej serii. */
const DEFAULT_ENDGAME = [1, 1, 0.3, 0.5, 0.7, 0, 2, 2];

/** Wcześniejsze serie: punkty z dala od zera i części brakujących punktów w przedziałach końcówki. */
export interface ThrowProfile {
  open: number[];
  end: number[][];
}

export interface OddsData {
  league: ThrowProfile;
  players: Record<PlayerId, ThrowProfile>;
}

const empty = (): ThrowProfile => ({ open: [], end: ENDGAME.map(() => []) });
/** Przedział końcówki albo -1, gdy do zera jeszcze daleko. */
const bucketOf = (left: number) => ENDGAME.findIndex((max) => left <= max);

/** Zbiera serie z gier (od najnowszej); przy nadmiarze zostają najnowsze. */
export function oddsData(games: { target: number; turns: Turn[] }[], players: PlayerId[]): OddsData {
  const data: OddsData = { league: empty(), players: Object.fromEntries(players.map((id) => [id, empty()])) };
  for (const g of games) {
    const left = new Map<PlayerId, number>();
    for (const t of g.turns) {
      const before = left.get(t.playerId) ?? g.target;
      const bucket = bucketOf(before);
      for (const p of [data.league, data.players[t.playerId]]) {
        const list = p && (bucket < 0 ? p.open : p.end[bucket]);
        if (list && list.length < MAX_SAMPLES) list.push(bucket < 0 ? t.scored : Math.round((t.scored / before) * 1000) / 1000);
      }
      if (!t.bust) left.set(t.playerId, before - t.scored);
    }
  }
  return data;
}

/** Szanse na wygraną graczy, którzy jeszcze grają; null, gdy nie ma czego liczyć. */
export function winChances(state: GameState, data: OddsData): Map<PlayerId, number> | null {
  const next = currentPlayer(state);
  if (state.teams || !countsDown(state.mode) || state.players.length < 2 || !next || finishOrder(state).length > 0) return null;
  if (data.league.open.length < MIN_LEAGUE_SERIES) return null;

  // To samo ziarno na każdym telefonie, więc wszyscy widzą te same kursy.
  const random = seededRandom(`${state.id}:${state.turns.length}`);
  const pick = (list: number[]) => list[Math.floor(random() * list.length)];
  const sample = (own: number[] | undefined, league: number[]) =>
    own?.length && random() * (own.length + LEAGUE_WEIGHT) < own.length ? pick(own) : pick(league);

  const profiles = state.players.map((p) => data.players[p.id]);
  const leagueEnd = data.league.end.map((list) => (list.length ? list : DEFAULT_ENDGAME));
  const start = state.players.map((p) => remainingFor(state, p.id));
  const first = state.players.findIndex((p) => p.id === next.id);
  const wins = state.players.map(() => 0);
  for (let r = 0; r < ROUNDS; r++) {
    const left = [...start];
    for (let n = 0, i = first; n < MAX_SERIES; n++, i = (i + 1) % left.length) {
      const bucket = bucketOf(left[i]);
      let scored: number;
      if (bucket < 0) scored = sample(profiles[i]?.open, data.league.open);
      else {
        const part = sample(profiles[i]?.end[bucket], leagueEnd[bucket]);
        // Zaokrąglenie nie może zamienić „prawie” w trafione równo.
        scored = part < 1 ? Math.min(left[i] - 1, Math.round(part * left[i])) : part === 1 ? left[i] : Infinity;
      }
      if (scored > left[i]) continue;
      left[i] -= scored;
      if (left[i] === 0) {
        wins[i]++;
        break;
      }
    }
  }
  // Pół wygranej dla każdego: bez tego szansa mogłaby wyjść zerowa.
  const total = wins.reduce((a, b) => a + b, 0) + wins.length / 2;
  return new Map(state.players.map((p, i) => [p.id, (wins[i] + 0.5) / total]));
}

/** Najwyższy kurs; przy tak małych szansach dokładna liczba nic już nie mówi. */
const MAX_ODDS = 100;

/** Kurs dziesiętny jak u bukmachera (bez marży): 50% to 2,00. */
export function decimalOdds(chance: number): number {
  return Math.min(MAX_ODDS, Math.max(1.01, Math.round(100 / chance) / 100));
}

const twoDigits = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatOdds(odds: number): string {
  return odds >= MAX_ODDS ? "100+" : twoDigits.format(odds);
}
