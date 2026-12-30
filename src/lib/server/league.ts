import { createHash, randomBytes, randomUUID } from "node:crypto";
import { MAX_NAME } from "../names";
import { isGameMode, type GameMode } from "../game/modes";
import { isSniperSeries } from "../game/sniper";
import { isTurkish, turkishHit, turkishNext, turkishOf, type TurkishGame } from "../game/turkish";
import { areTeams, parseTeams, TEAM_TARGETS } from "../game/teams";
import { applyTurn, createGame, createMatch, createModeGame, createTeamGame, endGame, enoughPlayers, gameDuration, gameEnd, gameStart, isGameOver, MIN_PLAYERS, standings } from "../game/engine";
import { computeForm, formGame, type FormGame, type PlayerForm } from "../game/form";
import type { GameRecord, RankingRow } from "../game/history";
import { endingSeason, SEASON_LOCKED } from "../game/gala";
import { computeSeasons, MAX_SEASON_NAME, seasonKey, seasonLabel, seasonRanking, type SeasonSummary } from "../game/seasons";
import { seasonTrophies, type SeasonTrophies, type TrophyGame } from "../game/trophies";
import { computeLeagueStats, type LeagueStats, type StatsGame } from "../game/leagueStats";
import { computeMonths, homeCard, titlesOf, type MonthCard, type MonthSummary } from "../game/monthly";
import { computeProgress, type AchGame, type AchProgress } from "../game/achievements";
import { computeRecords, type RecordsState } from "../game/records";
import { ORDER_MODES, toOrderMode, type OrderMode } from "../game/order";
import type { EntryMode, GameState, Turn } from "../game/types";
import type { Db } from "./db";
import { oddsData, type OddsData } from "../game/odds";
import { seriesByPlayer, type GameSeries } from "../game/series";
import { closeIfFinished, parseMatchRef, reopenForUndo, requireMatch } from "./tournaments";
import { defaultLook, lookKey, parseLook, type Look, type LookKey } from "../looks";

/** Błąd, który pokazujemy użytkownikowi wprost (z kodem HTTP). */
export class UserError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface Member {
  id: string;
  name: string;
  isOrganizer: boolean;
  hasDevice: boolean;
  /** Numer koloru gracza (lib/colors); -1 gdy gracz wybrał ikonkę. */
  color: number;
  /** Ikonka gracza (lib/looks) zamiast koloru albo null. */
  icon: string | null;
  /** Nieaktywny = usunięty gracz z grami: zostaje ze starą nazwą, ale nie da się go wybrać do gry. */
  active: boolean;
}

export interface League {
  id: string;
  name: string;
  joinCode: string;
  /** Sposób wpisywania punktów w lidze; zmienia go tylko organizator. */
  entryMode: EntryMode;
  /** Kolejność rzucania w nowej grze; zmienia ją tylko organizator. */
  orderMode: OrderMode;
  /** Czy organizator ma zapisany kod odzyskiwania (sam kod znamy tylko w chwili tworzenia). */
  hasRecoveryCode: boolean;
}

function toEntryMode(v: unknown): EntryMode {
  return v === "darts" ? "darts" : "sum";
}

export interface Me {
  league: League;
  member: Member;
}

export { MAX_NAME };
export const MAX_LEAGUE_NAME = 40;
const CLAIM_TTL_HOURS = 48;

// Bez liter i cyfr łatwych do pomylenia (0/O, 1/I/L).
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newJoinCode(length = 8): string {
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/** Jak często odświeżamy „ostatnio widziany” telefonu (panel admina, nieaktywne ligi). */
export const LAST_SEEN_EVERY = "5 minutes";

export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function cleanName(raw: unknown, max = MAX_NAME): string {
  const name = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  if (!name) throw new UserError("Podaj nazwę.");
  if (name.length > max) throw new UserError(`Nazwa może mieć najwyżej ${max} znaków.`);
  return name;
}

export function isUniqueViolation(e: unknown) {
  return (e as { code?: string })?.code === "23505";
}

/** Znaki (kolory i ikonki) zajęte w lidze, także przez nieaktywnych graczy. */
export async function takenLooks(db: Db, leagueId: string, exceptId?: string): Promise<LookKey[]> {
  const { rows } = await db.query(
    `select m.color_idx, m.icon, (select count(*) from members x where x.league_id = m.league_id and (x.created_at, x.id) < (m.created_at, m.id))::int as rank
       from members m where m.league_id = $1 and m.id <> coalesce($2, '')`,
    [leagueId, exceptId ?? null],
  );
  return rows.map((r) => lookKey({ color: r.color_idx ?? r.rank, icon: r.icon }));
}

/** Wybrany znak (np. „icon:🐛”) albo domyślny, gdy gracz nic nie wybrał. */
async function resolveLook(db: Db, leagueId: string, raw: unknown, exceptId?: string): Promise<Look> {
  const taken = await takenLooks(db, leagueId, exceptId);
  if (raw === undefined || raw === null || raw === "") {
    const { rows } = await db.query("select count(*)::int as n from members where league_id = $1", [leagueId]);
    return defaultLook(rows[0].n, taken);
  }
  const look = parseLook(raw);
  if (!look) throw new UserError("Nieznany kolor albo ikonka.");
  if (taken.includes(lookKey(look))) throw takenLook(look);
  return look;
}

/** Wybrany kolor/ikonka jest zajęty (inny błąd niż zajęta nazwa). */
class LookTakenError extends UserError {}

function takenLook(look: Look) {
  return new LookTakenError(
    look.icon ? "Tę ikonkę ma już inny gracz. Wybierz inną." : "Ten kolor ma już inny gracz. Wybierz inny.",
    409,
  );
}

async function insertMember(db: Db, leagueId: string, name: string, organizer = false, rawLook?: unknown) {
  const id = randomUUID();
  try {
    const { rows } = await db.query(
      "select 1 from members where league_id = $1 and lower(name) = lower($2)",
      [leagueId, name],
    );
    // Powracający nieaktywny gracz zachowuje swój znak (niżej), więc wybór sprawdzamy tylko dla nowych.
    const look = rows[0] ? { color: 0, icon: null } : await resolveLook(db, leagueId, rawLook);
    await db.query(
      "insert into members (id, league_id, name, is_organizer, color_idx, icon) values ($1, $2, $3, $4, $5, $6)",
      [id, leagueId, name, organizer, look.color, look.icon],
    );
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    if ((e as { constraint?: string }).constraint === "members_league_icon")
      throw takenLook({ color: null, icon: "?" });
    // Ta sama nazwa co usunięty gracz z grami: przywracamy go razem z jego wynikami.
    const { rows } = await db.query(
      "update members set active = true where league_id = $1 and lower(name) = lower($2) and not active returning id",
      [leagueId, name],
    );
    if (rows[0]) return rows[0].id as string;
    throw new UserError(`W lidze jest już gracz „${name}”.`, 409);
  }
  return id;
}

async function bindDevice(db: Db, token: string, memberId: string) {
  await db.query(
    `insert into devices (token_hash, member_id) values ($1, $2)
     on conflict (token_hash) do update set member_id = excluded.member_id, last_seen = now()`,
    [hashToken(token), memberId],
  );
}

/** Zakłada ligę; zakładający zostaje organizatorem i jest przypisany do tego urządzenia. */
export async function createLeague(db: Db, token: string, leagueName: unknown, playerName: unknown, look?: unknown) {
  const name = cleanName(leagueName, MAX_LEAGUE_NAME);
  const player = cleanName(playerName);
  const id = randomUUID();
  for (let attempt = 0; ; attempt++) {
    try {
      await db.query("insert into leagues (id, name, join_code) values ($1, $2, $3)", [
        id,
        name,
        newJoinCode(),
      ]);
      break;
    } catch (e) {
      if (!isUniqueViolation(e) || attempt > 3) throw e;
    }
  }
  const memberId = await insertMember(db, id, player, true, look);
  await bindDevice(db, token, memberId);
}

/** Kim jest to urządzenie (liga + gracz), albo null. */
export async function whoAmI(db: Db, token: string | undefined): Promise<Me | null> {
  if (!token) return null;
  const { rows } = await db.query(
    `select m.id, m.name, m.is_organizer, case when m.icon is not null then -1 else coalesce(m.color_idx, (select count(*) from members x where x.league_id = m.league_id and (x.created_at, x.id) < (m.created_at, m.id))::int) end as color, m.icon, l.id as league_id, l.name as league_name, l.join_code, l.entry_mode, l.order_mode, l.recovery_hash is not null as has_recovery
       from devices d join members m on m.id = d.member_id join leagues l on l.id = m.league_id
      where d.token_hash = $1 and m.active`,
    [hashToken(token)],
  );
  const r = rows[0];
  if (!r) return null;
  // „Ostatnio widziany” wystarczy z dokładnością do kilku minut. Telefon pyta serwer
  // co kilka sekund, więc bez tego warunku baza dostawałaby ciągłe zapisy.
  await db.query(`update devices set last_seen = now() where token_hash = $1 and last_seen < now() - interval '${LAST_SEEN_EVERY}'`, [
    hashToken(token),
  ]);
  return {
    league: { id: r.league_id, name: r.league_name, joinCode: r.join_code, entryMode: toEntryMode(r.entry_mode), orderMode: toOrderMode(r.order_mode), hasRecoveryCode: r.has_recovery },
    member: { id: r.id, name: r.name, isOrganizer: r.is_organizer, hasDevice: true, color: r.color, icon: r.icon ?? null, active: true },
  };
}

export async function requireMe(db: Db, token: string | undefined): Promise<Me> {
  const me = await whoAmI(db, token);
  if (!me) throw new UserError("Ten telefon nie należy do żadnej ligi.", 401);
  return me;
}

function requireOrganizer(me: Me) {
  if (!me.member.isOrganizer) throw new UserError("To może zrobić tylko organizator ligi.", 403);
}

/** Aktywni gracze ligi; `withInactive` dokłada też usuniętych, którzy mają gry (np. do karty gracza). */
export async function listMembers(db: Db, leagueId: string, withInactive = false): Promise<Member[]> {
  const { rows } = await db.query(
    `select m.id, m.name, m.is_organizer, m.active, case when m.icon is not null then -1 else coalesce(m.color_idx, (select count(*) from members x where x.league_id = m.league_id and (x.created_at, x.id) < (m.created_at, m.id))::int) end as color, m.icon, exists (select 1 from devices d where d.member_id = m.id) as has_device
       from members m where m.league_id = $1 and (m.active or $2) order by m.active desc, m.is_organizer desc, lower(m.name)`,
    [leagueId, withInactive],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    isOrganizer: r.is_organizer,
    hasDevice: r.has_device,
    color: r.color,
    icon: r.icon ?? null,
    active: r.active,
  }));
}

/** Nieaktywni gracze ligi (usunięci, ale z rozegranymi grami) – pokazywani wyszarzeni. */
export async function inactiveMembers(db: Db, leagueId: string): Promise<Member[]> {
  return (await listMembers(db, leagueId, true)).filter((m) => !m.active);
}

/**
 * Zmiana nazwy gracza: każdy zmienia swoją, organizator także innym.
 * Nazwa musi być unikalna w lidze (bez względu na wielkość liter), łącznie
 * z nieaktywnymi graczami. Gry i ranking są powiązane po id, więc wszędzie
 * od razu widać nową nazwę.
 */
export async function renameMember(db: Db, me: Me, memberId: string, rawName: unknown): Promise<Member> {
  if (memberId !== me.member.id) requireOrganizer(me);
  await requireMemberOfLeague(db, me.league.id, memberId);
  const name = cleanName(rawName);
  const { rows } = await db.query(
    "select active from members where league_id = $1 and lower(name) = lower($2) and id <> $3",
    [me.league.id, name, memberId],
  );
  if (rows[0]) throw takenName(name, rows[0].active);
  try {
    await db.query("update members set name = $3 where id = $1 and league_id = $2", [memberId, me.league.id, name]);
  } catch (e) {
    if (isUniqueViolation(e)) throw takenName(name, true);
    throw e;
  }
  return (await listMembers(db, me.league.id)).find((m) => m.id === memberId)!;
}

/**
 * Zmiana znaku (kolor albo ikonka): każdy swój, organizator także innym.
 * Znak nie może się powtarzać w lidze (łącznie z nieaktywnymi graczami).
 */
export async function setMemberLook(db: Db, me: Me, memberId: string, raw: unknown): Promise<Member> {
  if (memberId !== me.member.id) requireOrganizer(me);
  await requireMemberOfLeague(db, me.league.id, memberId);
  const look = parseLook(raw);
  if (!look) throw new UserError("Nieznany kolor albo ikonka.");
  if ((await takenLooks(db, me.league.id, memberId)).includes(lookKey(look))) throw takenLook(look);
  try {
    await db.query("update members set color_idx = $3, icon = $4 where id = $1 and league_id = $2", [
      memberId,
      me.league.id,
      look.color,
      look.icon,
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw takenLook(look);
    throw e;
  }
  return (await listMembers(db, me.league.id, true)).find((m) => m.id === memberId)!;
}

function takenName(name: string, active: boolean) {
  return new UserError(
    active
      ? `W lidze jest już gracz „${name}”. Wybierz inną nazwę.`
      : `Nazwa „${name}” należy do nieaktywnego gracza. Wybierz inną.`,
    409,
  );
}

export async function leagueByCode(db: Db, code: string): Promise<League | null> {
  const { rows } = await db.query("select id, name, join_code, entry_mode, order_mode, recovery_hash is not null as has_recovery from leagues where join_code = $1", [
    code.toUpperCase(),
  ]);
  return rows[0] ? { id: rows[0].id, name: rows[0].name, joinCode: rows[0].join_code, entryMode: toEntryMode(rows[0].entry_mode), orderMode: toOrderMode(rows[0].order_mode), hasRecoveryCode: rows[0].has_recovery } : null;
}

/** Dołączenie po linku: nowy gracz z podaną nazwą, przypisany do tego urządzenia. */
export async function joinLeague(db: Db, token: string, code: string, playerName: unknown, look?: unknown) {
  const league = await leagueByCode(db, code);
  if (!league) throw new UserError("Nie ma ligi z takim kodem. Sprawdź link.", 404);
  const name = cleanName(playerName);
  try {
    const memberId = await insertMember(db, league.id, name, false, look);
    await bindDevice(db, token, memberId);
  } catch (e) {
    if (e instanceof UserError && e.status === 409 && !(e instanceof LookTakenError))
      throw new UserError(
        `Gracz „${name}” już jest w tej lidze. Jeśli to Ty na nowym telefonie, poproś organizatora o link „Nowy telefon”.`,
        409,
      );
    throw e;
  }
}

/** Dodanie gracza bez telefonu (do wyboru przy nowej grze). */
export async function addMember(db: Db, me: Me, playerName: unknown, look?: unknown): Promise<Member> {
  const name = cleanName(playerName);
  const id = await insertMember(db, me.league.id, name, false, look);
  return (await listMembers(db, me.league.id)).find((m) => m.id === id)!;
}

/**
 * Jednorazowy link, który przypisuje gracza do kolejnego telefonu (poprzednie zostają).
 * Dla innych graczy tworzy go organizator, dla siebie (drugie urządzenie) każdy.
 */
export async function createClaimToken(db: Db, me: Me, memberId: string): Promise<string> {
  if (memberId !== me.member.id) requireOrganizer(me);
  await requireMemberOfLeague(db, me.league.id, memberId);
  const token = randomBytes(18).toString("base64url");
  await db.query(
    `insert into claim_tokens (token, member_id, expires_at)
     values ($1, $2, now() + make_interval(hours => $3))`,
    [token, memberId, CLAIM_TTL_HOURS],
  );
  return token;
}

export async function claimPreview(db: Db, claim: string) {
  const { rows } = await db.query(
    `select m.name, l.name as league_name from claim_tokens c
       join members m on m.id = c.member_id join leagues l on l.id = m.league_id
      where c.token = $1 and c.used_at is null and c.expires_at > now()`,
    [claim],
  );
  return rows[0] ? { playerName: rows[0].name as string, leagueName: rows[0].league_name as string } : null;
}

export async function claimDevice(db: Db, token: string, claim: string) {
  const { rows } = await db.query(
    `update claim_tokens set used_at = now()
      where token = $1 and used_at is null and expires_at > now() returning member_id`,
    [claim],
  );
  if (!rows[0]) throw new UserError("Ten link wygasł albo został już użyty. Poproś organizatora o nowy.", 410);
  await bindDevice(db, token, rows[0].member_id);
}

export async function makeOrganizer(db: Db, me: Me, memberId: string) {
  requireOrganizer(me);
  await requireMemberOfLeague(db, me.league.id, memberId);
  await db.query("update members set is_organizer = (id = $2) where league_id = $1", [
    me.league.id,
    memberId,
  ]);
  // Kod odzyskiwania należał do poprzedniego organizatora – nowy tworzy swój.
  await db.query("update leagues set recovery_hash = null where id = $1", [me.league.id]);
}

function normalizeRecoveryCode(raw: unknown): string {
  return typeof raw === "string" ? raw.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
}

/**
 * Nowy kod odzyskiwania ligi (np. „ABCD-EFGH-JKMN”). W bazie trzymamy tylko skrót,
 * więc kod widać jeden raz; nowy kod unieważnia poprzedni.
 */
export async function createRecoveryCode(db: Db, me: Me): Promise<string> {
  requireOrganizer(me);
  const raw = newJoinCode(12);
  await db.query("update leagues set recovery_hash = $2 where id = $1", [me.league.id, hashToken(raw)]);
  return raw.match(/.{4}/g)!.join("-");
}

/**
 * Organizator zgubił telefon: kod odzyskiwania przypisuje ten telefon do organizatora,
 * odłącza jego poprzednie telefony i przestaje działać (trzeba utworzyć nowy).
 */
export async function recoverWithCode(db: Db, token: string, code: unknown) {
  const normalized = normalizeRecoveryCode(code);
  if (!normalized) throw new UserError("Wpisz kod odzyskiwania.");
  const { rows } = await db.query(
    `select m.id from leagues l join members m on m.league_id = l.id and m.is_organizer
      where l.recovery_hash = $1 order by m.created_at limit 1`,
    [hashToken(normalized)],
  );
  if (!rows[0]) throw new UserError("Nieprawidłowy kod odzyskiwania. Sprawdź, czy przepisałeś go dokładnie.", 404);
  const memberId: string = rows[0].id;
  await db.query("delete from devices where member_id = $1 and token_hash <> $2", [memberId, hashToken(token)]);
  await bindDevice(db, token, memberId);
  await db.query("update leagues set recovery_hash = null where recovery_hash = $1", [hashToken(normalized)]);
}

/** Organizator ustala, jak w lidze wpisuje się punkty serii. */
export async function setEntryMode(db: Db, me: Me, mode: unknown) {
  requireOrganizer(me);
  if (mode !== "sum" && mode !== "darts") throw new UserError("Nieznany sposób wpisywania punktów.");
  await db.query("update leagues set entry_mode = $2 where id = $1", [me.league.id, mode]);
}

/** Organizator ustala kolejność rzucania w nowych grach ligi. */
export async function setOrderMode(db: Db, me: Me, mode: unknown) {
  requireOrganizer(me);
  if (!ORDER_MODES.includes(mode as OrderMode)) throw new UserError("Nieznany sposób ustalania kolejności.");
  await db.query("update leagues set order_mode = $2 where id = $1", [me.league.id, mode]);
}

/**
 * Organizator usuwa gracza z ligi: znika z listy, rankingu i historii, a jego
 * telefony zostają odłączone. Organizatora (siebie) usunąć się nie da.
 */
export async function removeMember(db: Db, me: Me, memberId: string) {
  requireOrganizer(me);
  if (memberId === me.member.id) throw new UserError("Nie możesz usunąć siebie.");
  await requireMemberOfLeague(db, me.league.id, memberId);
  const { rowCount } = await db.query("select 1 from game_results where member_id = $1 union all select 1 from mode_results where member_id = $1 union all select 1 from tournaments where league_id = $2 and players ? $1 limit 1", [memberId, me.league.id]);
  if (rowCount) {
    // Gracz z grami: tylko dezaktywacja, żeby ranking i historia zostały bez zmian.
    await db.query("update members set active = false, is_organizer = false where id = $1", [memberId]);
    await db.query("delete from devices where member_id = $1", [memberId]);
    await db.query("delete from claim_tokens where member_id = $1", [memberId]);
  } else {
    await db.query("delete from members where id = $1 and league_id = $2", [memberId, me.league.id]);
  }
}

export type ClearMode = "games" | "all";

/**
 * „Wyczyść ligę”: same gry (ranking od zera) albo gry i wszyscy gracze poza
 * organizatorem. Dla bezpieczeństwa trzeba podać nazwę ligi.
 */
export async function clearLeague(db: Db, me: Me, mode: unknown, confirmName: unknown) {
  requireOrganizer(me);
  if (mode !== "games" && mode !== "all") throw new UserError("Nieznany sposób czyszczenia.");
  const typed = typeof confirmName === "string" ? confirmName.trim().toLowerCase() : "";
  if (typed !== me.league.name.trim().toLowerCase())
    throw new UserError("Wpisz dokładnie nazwę ligi, żeby potwierdzić.");
  await db.query("delete from games where league_id = $1", [me.league.id]);
  await db.query("delete from mode_games where league_id = $1", [me.league.id]);
  await db.query("delete from tournaments where league_id = $1", [me.league.id]);
  await db.query("delete from live_games where league_id = $1", [me.league.id]);
  // Usunięci gracze byli trzymani tylko dla swoich gier, a tych już nie ma.
  await db.query("delete from members where league_id = $1 and not active", [me.league.id]);
  if (mode === "all")
    await db.query("delete from members where league_id = $1 and id <> $2", [me.league.id, me.member.id]);
}

async function requireMemberOfLeague(db: Db, leagueId: string, memberId: string) {
  const { rowCount } = await db.query("select 1 from members where id = $1 and league_id = $2 and active", [
    memberId,
    leagueId,
  ]);
  if (!rowCount) throw new UserError("Nie ma takiego gracza w lidze.", 404);
}

export interface GameInput {
  id?: unknown;
  target?: unknown;
  /** Rodzaj gry spoza rankingu (zob. GameMode); brak = zwykła gra do `target`. */
  mode?: unknown;
  /** Drużyny (tylko Wojna drużyn). */
  teams?: unknown;
  /** Mecz turniejowy: turniej i numer meczu. */
  tournament?: unknown;
  players?: unknown;
  turns?: unknown;
  /** true = gra zakończona przyciskiem „Zakończ grę”. */
  ended?: unknown;
  /** Pierwsza rzutka gry (ms). */
  startedAt?: unknown;
  /** Ile ms temu gra się skończyła (wynik bez zasięgu dochodzi później). */
  finishedAgo?: unknown;
}

/** Najstarszy wynik, któremu wierzymy co do daty (telefon ponawia wysyłkę do 30 dni). */
const MAX_FINISHED_AGO_MS = 31 * 24 * 60 * 60 * 1000;

/** Najdłuższa gra, której czas zapisujemy (dłuższa to raczej zapomniany telefon). */
const MAX_GAME_MS = 12 * 60 * 60 * 1000;

/** Czas z telefonu: liczba ms, nie z przyszłości (z zapasem na rozjechany zegar). */
function clientTime(v: unknown): number | null {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v < Date.now() + 60 * 60 * 1000 ? v : null;
}

/**
 * Odtwarza grę z serii według zasad (nie ufamy wynikom z telefonu) i sprawdza,
 * że wszyscy gracze są z ligi tego urządzenia.
 */
async function replayGame(db: Db, me: Me, input: GameInput): Promise<GameState> {
  const id = typeof input.id === "string" && input.id.length <= 64 ? input.id : null;
  const target = Number(input.target);
  const playerIds = Array.isArray(input.players) ? input.players.filter((p) => typeof p === "string") : [];
  const turns = Array.isArray(input.turns) ? (input.turns as Turn[]) : [];
  const mode = input.mode ?? null;
  if (mode !== null && !isGameMode(mode)) throw new UserError("Nieznany rodzaj gry. Odśwież aplikację.");
  if (!id || ((!mode || mode === "match") && (!Number.isInteger(target) || target <= 0)) || (mode === "sniper" && !isSniperSeries(target)) || (mode === "teams" && !TEAM_TARGETS.includes(target)) || playerIds.length === 0)
    throw new UserError("Niepełne dane gry.");

  const members = await listMembers(db, me.league.id);
  const byId = new Map(members.map((m) => [m.id, m]));
  if (!playerIds.every((p) => byId.has(p))) throw new UserError("W grze jest gracz spoza ligi.");
  if (new Set(playerIds).size !== playerIds.length) throw new UserError("Gracz powtarza się w grze.");

  const matchRef = mode === "match" ? parseMatchRef(input.tournament) : null;
  if (mode === "match" && (!matchRef || playerIds.length !== 2)) throw new UserError("Niepełne dane meczu.");
  if (mode && !matchRef && !enoughPlayers(playerIds.length)) throw new UserError(TOO_FEW_PLAYERS);
  const players = playerIds.map((p) => ({ id: p, name: byId.get(p)!.name }));
  // Identyfikator od razu: w Snajperze wynikają z niego pola.
  const teams = mode === "teams" ? parseTeams(input.teams) : [];
  if (mode === "teams" && !areTeams(teams, players)) throw new UserError("Drużyny muszą być równe.");
  const fresh = matchRef
    ? createMatch(players, target, matchRef)
    : mode === "teams"
      ? createTeamGame(players, teams, target)
      : mode && mode !== "match"
        ? createModeGame(players, mode, target)
        : createGame(players, target);
  let state: GameState = { ...fresh, id };
  try {
    for (const t of turns) {
      if (isTurkish(state)) {
        state = replayTurkish(state, t, clientTime(input.startedAt) ?? undefined);
        continue;
      }
      const darts = Array.isArray(t?.darts) ? t.darts.map(Number) : undefined;
      const fields = Array.isArray(t?.fields) ? t.fields.filter((f) => typeof f === "string") : undefined;
      const startedAt = clientTime(input.startedAt) ?? undefined;
      state = applyTurn(state, Number(t?.scored), darts, fields, { at: clientTime(t?.at), startedAt });
    }
    if (input.ended === true) state = endGame(state);
  } catch {
    throw new UserError("Nieprawidłowe serie w grze.");
  }
  if (matchRef) await requireMatch(db, me, state);
  return state;
}

/** Seria Turkish Tournament: zmiany żyć po kolei i ewentualne przekazanie kolejki. */
function replayTurkish(state: TurkishGame, turn: Turn, startedAt?: number): TurkishGame {
  const player = turkishOf(state).current;
  if (turn?.playerId !== player) throw new Error("Zła kolejka.");
  const at = clientTime(turn.at);
  for (const h of Array.isArray(turn.hits) ? turn.hits : []) {
    // Po samobóju seria jest skończona.
    if (turkishOf(state).current !== player) throw new Error("Seria już się skończyła.");
    state = turkishHit(state, String(h?.to), Number(h?.by), at, startedAt);
  }
  if (turn.done === true) {
    if (turkishOf(state).current !== player) throw new Error("Seria już się skończyła.");
    state = turkishNext(state, at, startedAt);
  }
  return state;
}

export const TOO_FEW_PLAYERS = `Gra ligowa jest od ${MIN_PLAYERS} graczy. Sam zagraj trening, a we dwóch – 1 na 1.`;

/**
 * Nowa gra ligowa musi mieć co najmniej MIN_PLAYERS graczy. Gry, które serwer
 * już zna sprzed tej zasady (trwające bez potwierdzania albo zapisane), wolno
 * dokończyć, poprawić i zapisać – nie psujemy rozgrywek ani historii.
 */
async function requireEnoughPlayers(db: Db, me: Me, state: GameState) {
  // Mecz turniejowy grają dwie osoby (parę sprawdza requireMatch).
  if (state.tournament || enoughPlayers(state.players.length)) return;
  const { rowCount } = await db.query(
    `select 1 from live_games where id = $1 and league_id = $2 and lobby is null
     union all
     select 1 from games where id = $1 and league_id = $2`,
    [state.id, me.league.id],
  );
  if (!rowCount) throw new UserError(TOO_FEW_PLAYERS);
}

/**
 * Potwierdzanie udziału. Kto zaczyna grę, wybiera graczy, a każdy z nich, kto ma
 * telefon w lidze, musi na nim potwierdzić, że gra. Gracze bez telefonu (dodani
 * przez organizatora) i sam zaczynający są potwierdzeni od razu. Dopiero gdy
 * wszyscy potwierdzą, serwer przyjmuje serie i zapis wyniku.
 */
export interface Lobby {
  /** Kto zebrał graczy (telefon liczący). */
  by: string;
  /** Gracze z telefonem – muszą potwierdzić. */
  need: string[];
  /** Gracze bez telefonu w chwili zapraszania – potwierdzeni z góry. */
  free: string[];
  ok: string[];
  no: string[];
}

export const NOT_CONFIRMED = "Nie wszyscy gracze potwierdzili udział w tej grze.";
/** Jak długo wisi zaproszenie, na które nikt nie odpowiada (potem gra znika). */
const LOBBY_STALE = "30 minutes";

export async function lobbyFor(db: Db, me: Me, ids: string[]): Promise<Lobby> {
  const others = ids.filter((id) => id !== me.member.id);
  const { rows } = await db.query("select distinct member_id from devices where member_id = any($1::text[])", [others]);
  const withPhone = new Set(rows.map((r) => r.member_id as string));
  return {
    by: me.member.id,
    need: others.filter((id) => withPhone.has(id)),
    free: others.filter((id) => !withPhone.has(id)),
    ok: [],
    no: [],
  };
}

/** Gracze, którzy jeszcze nie potwierdzili (odmowa też się tu liczy). */
export function unconfirmed(lobby: Lobby, ids: string[]): string[] {
  return ids.filter((p) => p !== lobby.by && !lobby.ok.includes(p) && !lobby.free.includes(p));
}

/** Odpowiedź zaproszonego gracza: gram / nie gram. */
export async function answerInvite(db: Db, me: Me, id: string, yes: boolean) {
  if (typeof id !== "string" || !id || id.length > 64) throw new UserError("Nie ma takiej gry.", 404);
  const key = yes ? "ok" : "no";
  const { rowCount } = await db.query(
    `update live_games set lobby = jsonb_set(lobby, '{${key}}', (lobby->'${key}') || to_jsonb($3::text)), updated_at = now()
      where id = $1 and league_id = $2 and lobby is not null and not cancelled and not finished
        and jsonb_array_length(coalesce(state->'turns', '[]')) = 0
        and updated_at > now() - interval '${LOBBY_STALE}'
        and lobby->'need' ? $3 and not (lobby->'ok' ? $3) and not (lobby->'no' ? $3)`,
    [id, me.league.id, me.member.id],
  );
  if (rowCount) return;
  // Ta sama odpowiedź drugi raz (np. dwa telefony gracza) – bez błędu.
  const { rowCount: same } = await db.query(
    `select 1 from live_games where id = $1 and league_id = $2 and not cancelled and lobby->'${key}' ? $3`,
    [id, me.league.id, me.member.id],
  );
  if (!same) throw new UserError("To zaproszenie jest już nieaktualne.", 404);
}

/** Zaproszenie do gry ligowej, na które ten gracz jeszcze nie odpowiedział. */
export interface GameInvite {
  id: string;
  target: number;
  mode?: GameMode;
  /** Kto zaprasza. */
  by: string;
  /** Gracze w kolejności rzucania. */
  players: string[];
}

export async function myGameInvite(db: Db, me: Me): Promise<GameInvite | null> {
  const { rows } = await db.query(
    `select g.id, g.state, m.name as by_name from live_games g left join members m on m.id = g.lobby->>'by'
      where g.league_id = $1 and g.lobby is not null and not g.cancelled and not g.finished
        and jsonb_array_length(coalesce(g.state->'turns', '[]')) = 0
        and g.updated_at > now() - interval '${LOBBY_STALE}'
        and g.lobby->'need' ? $2 and not (g.lobby->'ok' ? $2) and not (g.lobby->'no' ? $2)
      order by g.updated_at desc limit 1`,
    [me.league.id, me.member.id],
  );
  const r = rows[0];
  if (!r) return null;
  const state = r.state as GameState;
  return {
    id: r.id,
    target: state.settings.target,
    ...(state.mode ? { mode: state.mode } : {}),
    by: r.by_name ?? "Ktoś",
    players: state.players.map((p) => p.name),
  };
}

/** Trwająca gra widoczna dla całej ligi (podgląd na żywo). */
export interface LiveGame {
  id: string;
  state: GameState;
  scorer: { id: string | null; name: string | null };
  finished: boolean;
  updatedAt: string;
  /** Potwierdzanie udziału (null = gra sprzed tej zasady). */
  lobby: Lobby | null;
}

/** Jak długo pokazujemy grę: trwającą (bez ruchu) i zakończoną. */
const LIVE_STALE = "3 hours";
const FINISHED_VISIBLE = "10 minutes";

/**
 * Telefon, który liczy punkty, wysyła stan gry po każdej serii. `rev` rośnie
 * z każdą zmianą, więc spóźnione żądanie nie nadpisze nowszego stanu.
 */
/** `now` podaje API: po rozstrzygnięciu sezonu (ostatni dzień od 16:00) nie przyjmujemy nowych gier do rankingu (trwające można dokończyć). */
export async function publishLiveGame(db: Db, me: Me, input: GameInput & { rev?: unknown }, now?: Date) {
  const rev = Number(input.rev);
  if (!Number.isSafeInteger(rev) || rev < 0) throw new UserError("Niepełne dane gry.");
  const id = typeof input.id === "string" ? input.id : "";
  // Anulowana gra już nie wraca – telefon liczący dostaje `cancelled` i czyści ją u siebie.
  if (await isCancelled(db, me.league.id, id)) return { updated: false, created: false, cancelled: true, invited: [] };
  const state = await replayGame(db, me, input);
  const ids = state.players.map((p) => p.id);
  const { rows: cur } = await db.query("select lobby from live_games where id = $1 and league_id = $2", [id, me.league.id]);
  const known = cur.length > 0;
  if (!known && !state.mode && now && endingSeason(now)) throw new UserError(SEASON_LOCKED, 409);
  const lobby = (cur[0]?.lobby ?? null) as Lobby | null;
  // Nowy skład (gra bez serii): zaproszenia liczymy od nowa, potwierdzenia obecnych zostają.
  let nextLobby: Lobby | null = null;
  // Udział w turnieju gracze potwierdzili raz, na jego początku.
  if (!state.tournament && (!known || lobby)) {
    if (state.turns.length === 0) {
      if (lobby && lobby.by !== me.member.id) throw new UserError("Skład gry zmienia tylko osoba, która ją zaczęła.", 403);
      if (!enoughPlayers(ids.length)) throw new UserError(TOO_FEW_PLAYERS);
      nextLobby = await lobbyFor(db, me, ids);
    } else if (!lobby || unconfirmed(lobby, ids).length > 0) {
      throw new UserError(NOT_CONFIRMED, 409);
    }
  } else {
    // Gra sprzed potwierdzania – dokańczamy jak dawniej.
    await requireEnoughPlayers(db, me, state);
  }
  const { rowCount, rows } = await db.query(
    `insert into live_games (id, league_id, state, scorer_id, finished, rev, lobby)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (id) do update
       set state = excluded.state, scorer_id = excluded.scorer_id, finished = excluded.finished,
           rev = excluded.rev, updated_at = now(),
           lobby = case when excluded.lobby is null then live_games.lobby
             else jsonb_set(jsonb_set(excluded.lobby, '{ok}', coalesce(
                    (select jsonb_agg(x) from jsonb_array_elements_text(live_games.lobby->'ok') x where excluded.lobby->'need' ? x),
                    '[]'::jsonb)), '{no}', coalesce(live_games.lobby->'no', '[]'::jsonb)) end
     where live_games.league_id = excluded.league_id and live_games.rev < excluded.rev and not live_games.cancelled
     returning (xmax = 0) as inserted`,
    [state.id, me.league.id, JSON.stringify(state), me.member.id, isGameOver(state), rev, nextLobby && JSON.stringify(nextLobby)],
  );
  // Anulowanie mogło wejść między sprawdzeniem a zapisem.
  if (rowCount === 0 && (await isCancelled(db, me.league.id, id))) return { updated: false, created: false, cancelled: true, invited: [] };
  // `created` – pierwszy stan tej gry (start gry w rejestrze zdarzeń).
  const created = rows[0]?.inserted === true;
  // `invited` – kto właśnie dostał zaproszenie (przy zmianie składu tylko nowi), do powiadomień.
  const invited = rowCount === 1 && nextLobby && (created || lobby) ? nextLobby.need.filter((p) => !lobby?.need.includes(p)) : [];
  return { updated: rowCount === 1, created, cancelled: false, invited };
}

/**
 * Zapis wyniku tylko dla gry, którą gracze potwierdzili (albo gry sprzed tej zasady
 * i ponownego zapisu już zapisanej gry, np. po poprawce).
 */
async function requireConfirmed(db: Db, me: Me, state: GameState) {
  if (state.tournament) return;
  const { rows } = await db.query(
    `select true as saved, null::jsonb as lobby, false as cancelled from games where id = $1 and league_id = $2
     union all
     select true, null, false from mode_games where id = $1 and league_id = $2
     union all
     select false, lobby, cancelled from live_games where id = $1 and league_id = $2`,
    [state.id, me.league.id],
  );
  if (rows.some((r) => r.saved)) return;
  const live = rows[0];
  if (!live || live.cancelled) throw new UserError(NOT_CONFIRMED, 409);
  if (live.lobby && unconfirmed(live.lobby as Lobby, state.players.map((p) => p.id)).length > 0)
    throw new UserError(NOT_CONFIRMED, 409);
}

async function isCancelled(db: Db, leagueId: string, id: string) {
  const { rowCount } = await db.query("select 1 from live_games where id = $1 and league_id = $2 and cancelled", [id, leagueId]);
  return rowCount === 1;
}

const LIVE_SELECT = `
  select g.id, g.state, g.finished, g.updated_at, g.scorer_id, g.lobby, m.name as scorer_name
    from live_games g left join members m on m.id = g.scorer_id
   where g.league_id = $1 and not g.cancelled
     and not (g.lobby is not null and jsonb_array_length(coalesce(g.state->'turns', '[]')) = 0
              and g.updated_at < now() - interval '${LOBBY_STALE}')
     and ((not g.finished and g.updated_at > now() - interval '${LIVE_STALE}')
       or (g.finished and g.updated_at > now() - interval '${FINISHED_VISIBLE}'))`;

function toLive(r: Record<string, unknown>): LiveGame {
  return {
    id: r.id as string,
    state: r.state as GameState,
    scorer: { id: (r.scorer_id as string) ?? null, name: (r.scorer_name as string) ?? null },
    finished: r.finished as boolean,
    updatedAt: new Date(r.updated_at as string).toISOString(),
    lobby: (r.lobby as Lobby) ?? null,
  };
}

export async function liveGames(db: Db, leagueId: string): Promise<LiveGame[]> {
  const { rows } = await db.query(`${LIVE_SELECT} order by g.updated_at desc limit 5`, [leagueId]);
  return rows.map(toLive);
}

export async function liveGame(db: Db, leagueId: string, id: string): Promise<LiveGame | null> {
  const { rows } = await db.query(`${LIVE_SELECT} and g.id = $2`, [leagueId, id]);
  return rows[0] ? toLive(rows[0]) : null;
}

/** Ostatnie gry danego gracza (z miejscem), najnowsze pierwsze. */
export interface MyGame {
  id: string;
  finishedAt: string;
  target: number;
  mode?: GameMode;
  place: number;
  /** Ilu graczy (w Wojnie drużyn: ile drużyn). */
  players: number;
}

export async function recentGamesOf(db: Db, memberId: string, limit = 5): Promise<MyGame[]> {
  const { rows } = await db.query(
    `select g.id, g.finished_at, g.target, null as mode, r.place,
            (select count(*)::int from game_results x where x.game_id = g.id) as players
       from game_results r join games g on g.id = r.game_id
      where r.member_id = $1
     union all
     select g.id, g.finished_at, g.target, g.mode, r.place,
            coalesce(jsonb_array_length(g.teams), (select count(*)::int from mode_results x where x.game_id = g.id))
       from mode_results r join mode_games g on g.id = r.game_id
      where r.member_id = $1 and g.tournament_id is null
      order by finished_at desc limit $2`,
    [memberId, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    finishedAt: new Date(r.finished_at).toISOString(),
    target: r.target,
    ...(r.mode ? { mode: r.mode } : {}),
    place: r.place,
    players: r.players,
  }));
}

/**
 * Zapis zakończonej gry. Serwer sam przelicza miejsca z serii, więc wyniki są
 * zawsze spójne z zasadami. Ponowny zapis tej samej gry (np. po cofnięciu i
 * poprawce) zastępuje poprzedni.
 */
export async function saveGame(db: Db, me: Me, input: GameInput): Promise<{ created: boolean }> {
  const state = await replayGame(db, me, input);
  await requireEnoughPlayers(db, me, state);
  await requireConfirmed(db, me, state);
  const id = state.id!;
  // Gry spoza rankingu (GameMode) mają osobne tabele – nie wchodzą do rankingu ani statystyk.
  const [table, results] = state.mode ? ["mode_games", "mode_results"] : ["games", "game_results"];
  if (!isGameOver(state)) throw new UserError("Gra nie jest zakończona.");

  const { rows } = await db.query(`select league_id, finished_at from ${table} where id = $1`, [id]);
  if (rows[0] && rows[0].league_id !== me.league.id) throw new UserError("Nie można zapisać tej gry.", 403);

  // Czas gry: od pierwszej rzutki do ostatniej serii (stare wersje aplikacji go nie wysyłają).
  const duration = gameDuration(state);
  const timed = duration !== null && duration <= MAX_GAME_MS;
  const startedAt = timed ? new Date(gameStart(state)!) : null;
  const endedAt = timed ? new Date(gameEnd(state)!) : null;

  // Data w historii (i sezon) to koniec gry, nie chwila wysłania; ponowny zapis jej nie zmienia.
  const ago = Number(input.finishedAgo);
  const finishedAt: Date =
    rows[0]?.finished_at ?? new Date(Date.now() - (ago > 0 && ago <= MAX_FINISHED_AGO_MS ? ago : 0));

  const extra = state.mode ? [state.mode, state.teams ? JSON.stringify(state.teams) : null, state.tournament?.id ?? null, state.tournament?.no ?? null] : [];
  await db.query(`delete from ${table} where id = $1`, [id]);
  try {
    await db.query(
      `insert into ${table} (id, league_id, target, turns, created_by, started_at, ended_at, finished_at${state.mode ? ", mode, teams, tournament_id, match_no" : ""})
       values ($1, $2, $3, $4, $5, $6, $7, $8${state.mode ? ", $9, $10, $11, $12" : ""})`,
      [id, me.league.id, state.settings.target, JSON.stringify(state.turns), me.member.id, startedAt, endedAt, finishedAt, ...extra],
    );
  } catch (e) {
    // Dwa telefony zapisały ten sam mecz w tej samej chwili.
    if (state.tournament && isUniqueViolation(e)) throw new UserError("Ten mecz już rozegrano.", 409);
    throw e;
  }
  for (const s of standings(state)) {
    await db.query(`insert into ${results} (game_id, member_id, place) values ($1, $2, $3)`, [
      id,
      s.player.id,
      s.place,
    ]);
  }
  if (state.tournament) await closeIfFinished(db, state.tournament.id);
  // Końcówka gry bez zasięgu nie doszła do podglądu – bez tego u innych dalej „trwa gra”.
  await db.query(
    "update live_games set finished = true, state = $3, updated_at = now() where id = $1 and league_id = $2 and not finished",
    [id, me.league.id, JSON.stringify(state)],
  );
  return { created: !rows[0] };
}

/**
 * Usunięcie gry z rankingu: organizator (np. gra zapisana przez pomyłkę) albo
 * telefon, który ją zapisał (cofnięcie ostatniej serii na ekranie wyników).
 */
export async function deleteGame(db: Db, me: Me, id: string) {
  const { rows } = await db.query("select created_by, null as tournament_id, null::int as match_no from games where id = $1 and league_id = $2 union all select created_by, tournament_id, match_no from mode_games where id = $1 and league_id = $2", [
    id,
    me.league.id,
  ]);
  if (!rows[0]) return;
  if (!me.member.isOrganizer && rows[0].created_by !== me.member.id)
    throw new UserError("Grę może usunąć tylko organizator albo osoba, która ją zapisała.", 403);
  if (rows[0].tournament_id) await reopenForUndo(db, me.league.id, rows[0].tournament_id, rows[0].match_no);
  await db.query("delete from games where id = $1 and league_id = $2", [id, me.league.id]);
  await db.query("delete from mode_games where id = $1 and league_id = $2", [id, me.league.id]);
}

/** Z tylu ostatnich gier i meczów turniejowych liczymy kursy. */
const ODDS_GAMES = 100;

/** Serie do liczenia kursów: gry ligowe i mecze turniejowe, bo w obu schodzi się do zera. */
export async function leagueOdds(db: Db, leagueId: string, players: string[]): Promise<OddsData> {
  const { rows } = await db.query(
    `select target, turns, finished_at from games where league_id = $1
     union all
     select target, turns, finished_at from mode_games where league_id = $1 and mode = 'match'
      order by finished_at desc limit $2`,
    [leagueId, ODDS_GAMES],
  );
  return oddsData(rows, players);
}

export const HISTORY_GAMES = 50;

/** Historia gier ligi (od najnowszej) z miejscami graczy: zwykłe i pozostałe rodzaje, bez meczów turniejowych (zob. tournamentHistory). */
export async function leagueGames(db: Db, leagueId: string, limit = HISTORY_GAMES): Promise<GameRecord[]> {
  const all = [...(await historyOf(db, leagueId, limit, "games")), ...(await historyOf(db, leagueId, limit, "mode_games"))];
  return all.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)).slice(0, limit);
}

async function historyOf(db: Db, leagueId: string, limit: number, table: "games" | "mode_games"): Promise<GameRecord[]> {
  const [kind, results] = table === "games" ? ["target, null as mode, null::jsonb as teams", "game_results"] : ["target, mode, teams", "mode_results"];
  const { rows } = await db.query(
    `with recent as (
       select id, ${kind}, finished_at, started_at, ended_at, turns from ${table} where league_id = $1${table === "mode_games" ? " and tournament_id is null" : ""}
        order by finished_at desc limit $2)
     select recent.id, recent.target, recent.mode, recent.teams, recent.finished_at, r.member_id, m.name, r.place,
            (extract(epoch from recent.ended_at - recent.started_at) * 1000)::bigint as duration_ms,
            (select sum((t->>'scored')::int) from jsonb_array_elements(recent.turns) with ordinality as x(t, n)
              where t->>'playerId' = r.member_id
                -- Snajper: punkty z dogrywki rozstrzygają tylko remis.
                and (recent.mode is distinct from 'sniper' or n <= recent.target * (select count(*) from ${results} c where c.game_id = recent.id)))::int as thrown
       from recent join ${results} r on r.game_id = recent.id join members m on m.id = r.member_id
      order by recent.finished_at desc, recent.id, r.place`,
    [leagueId, limit],
  );
  const games = new Map<string, GameRecord>();
  for (const r of rows) {
    const g: GameRecord = games.get(r.id) ?? {
      id: r.id,
      finishedAt: new Date(r.finished_at).toISOString(),
      target: r.target,
      ...(r.mode ? { mode: r.mode } : {}),
      ...(r.teams ? { teams: r.teams } : {}),
      ...(r.duration_ms != null ? { durationMs: Number(r.duration_ms) } : {}),
      results: [],
    };
    g.results.push({
      id: r.member_id,
      name: r.name,
      place: r.place,
      // Suma wszystkich serii gracza, także za dużo; brak, gdy w zapisie nie ma jego serii.
      ...(r.thrown != null ? { thrown: Number(r.thrown) } : {}),
    });
    games.set(r.id, g);
  }
  return [...games.values()];
}

/** Przebieg gry z historii: serie każdego gracza po kolei. */
export async function gameSeries(db: Db, leagueId: string, id: string): Promise<Record<string, GameSeries[]>> {
  const { rows } = await db.query(
    `select target, null as mode, turns from games where id = $1 and league_id = $2
     union all
     select target, mode, turns from mode_games where id = $1 and league_id = $2`,
    [id, leagueId],
  );
  if (!rows[0]) throw new UserError("Nie ma już tej gry w historii.", 404);
  const { target, mode, turns } = rows[0] as { target: number; mode: GameMode | null; turns: Turn[] };
  // W pierwszej rundzie rzuca każdy, więc kolejność graczy wynika z serii.
  const players = [...new Set(turns.map((t) => t.playerId))].map((p) => ({ id: p, name: "" }));
  return seriesByPlayer({ id, settings: { target }, ...(mode ? { mode } : {}), players, turns });
}

/** Gry ligi (co najmniej dwóch graczy) z miejscami, od najnowszej; `since` – tylko od tej chwili. */
async function rankedGames(db: Db, leagueId: string, since?: Date): Promise<GameRecord[]> {
  const { rows } = await db.query(
    `with ranked as (
       select g.id, g.target, g.finished_at from games g
        where g.league_id = $1 and ($2::timestamptz is null or g.finished_at >= $2)
          and (select count(*) from game_results r where r.game_id = g.id) > 1)
     select ranked.id, ranked.target, ranked.finished_at, r.member_id, m.name, r.place
       from ranked join game_results r on r.game_id = ranked.id join members m on m.id = r.member_id
      order by ranked.finished_at desc, ranked.id, r.place`,
    [leagueId, since ?? null],
  );
  const games = new Map<string, GameRecord>();
  for (const r of rows) {
    const g: GameRecord = games.get(r.id) ?? {
      id: r.id,
      finishedAt: new Date(r.finished_at).toISOString(),
      target: r.target,
      results: [],
    };
    g.results.push({ id: r.member_id, name: r.name, place: r.place });
    games.set(r.id, g);
  }
  return [...games.values()];
}

export interface LeagueRanking {
  rows: RankingRow[];
  /** Nazwa bieżącego sezonu nadana przez organizatora (brak = „Sezon IV 2026”). */
  seasonName?: string;
  /** Gry w bieżącym sezonie. */
  games: number;
  /** Klucz bieżącego sezonu („2026-4”). */
  season: string;
  /** Liga ma jakiekolwiek gry (także z poprzednich sezonów). */
  anyGames: boolean;
  /**
   * Tylko dopóki w bieżącym sezonie nie ma gier: ranking ostatniego sezonu z grami.
   * Służy wyłącznie do ułożenia kolejności rzucania w pierwszej grze nowego sezonu.
   */
  previousRows?: RankingRow[];
}

/** Ranking bieżącego sezonu (kwartał w czasie polskim): wszystkie jego gry. */
export async function leagueRanking(db: Db, leagueId: string, now: Date = new Date()): Promise<LeagueRanking> {
  // Z zapasem dwóch dni (strefa czasowa); dokładny podział na sezony robi seasonRanking.
  const history = await rankedGames(db, leagueId, new Date(seasonStartGuess(now) - 2 * 86_400_000));
  const current = seasonRanking(history, now);
  const anyGames =
    current.games > 0 ||
    (await db.query("select 1 from games where league_id = $1 limit 1", [leagueId])).rows.length > 0;
  const season = seasonKey(now);
  const name = (await seasonNames(db, leagueId)).get(season);
  const previousRows =
    current.games === 0 && anyGames
      ? computeSeasons(await rankedGames(db, leagueId), now).find((s) => s.key !== season)?.rows
      : undefined;
  return { ...current, season, anyGames, ...(name ? { seasonName: name } : {}), ...(previousRows ? { previousRows } : {}) };
}

async function seasonNames(db: Db, leagueId: string): Promise<Map<string, string>> {
  const { rows } = await db.query("select season, name from season_names where league_id = $1", [leagueId]);
  return new Map(rows.map((r) => [r.season as string, r.name as string]));
}

/** Organizator nadaje sezonowi nazwę (pusta = wraca domyślna „Sezon IV 2026”). */
export async function setSeasonName(db: Db, me: Me, season: unknown, name: unknown) {
  requireOrganizer(me);
  if (typeof season !== "string" || !/^\d{4}-[1-4]$/.test(season)) throw new UserError("Nieznany sezon.");
  const clean = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
  if (clean.length > MAX_SEASON_NAME) throw new UserError(`Nazwa sezonu może mieć najwyżej ${MAX_SEASON_NAME} znaków.`);
  if (!clean) {
    await db.query("delete from season_names where league_id = $1 and season = $2", [me.league.id, season]);
    return;
  }
  await db.query(
    `insert into season_names (league_id, season, name) values ($1, $2, $3)
     on conflict (league_id, season) do update set name = excluded.name`,
    [me.league.id, season, clean],
  );
}

/** Początek kwartału w UTC (bez strefy – tylko do zawężenia zapytania). */
function seasonStartGuess(now: Date): number {
  const q = Math.floor(now.getUTCMonth() / 3) * 3;
  return Date.UTC(now.getUTCFullYear(), q, 1);
}

/** Wszystkie sezony ligi z rankingami, od najnowszego. */
export async function leagueSeasons(db: Db, leagueId: string, now: Date = new Date()): Promise<SeasonSummary[]> {
  const [games, names] = await Promise.all([rankedGames(db, leagueId), seasonNames(db, leagueId)]);
  return computeSeasons(games, now, names);
}

/** Przerwana gra znika z podglądu (np. „Zacznij nową grę” w trakcie). */
/**
 * Anulowanie gry na żywo (albo sprzątanie po zakończonej). Zamiast kasować zostawiamy
 * ślad `cancelled`: zapis startu gry potrafi dojść do serwera dopiero po anulowaniu
 * (wolne łącze, zimny start funkcji) i bez śladu wskrzesiłby grę jako „Trwa gra”,
 * której nikt nie mógłby już usunąć. Ślad nie jest widoczny i znika po dobie.
 */
export async function deleteLiveGame(db: Db, me: Me, id: string): Promise<{ cancelled: boolean }> {
  if (typeof id !== "string" || !id || id.length > 64) return { cancelled: false };
  const { rows: before } = await db.query(
    "select finished, cancelled, scorer_id, jsonb_array_length(coalesce(state->'turns', '[]')) as turns from live_games where id = $1 and league_id = $2",
    [id, me.league.id],
  );
  // Cudzą grę wolno anulować tylko przed pierwszą serią (wisi, bo telefon liczący odłożono).
  const g = before[0];
  if (g && !g.cancelled && !g.finished && g.scorer_id && g.scorer_id !== me.member.id && Number(g.turns) > 0)
    throw new UserError("Tę grę może anulować tylko telefon, który liczy punkty.", 403);
  await db.query(
    `insert into live_games (id, league_id, state, finished, cancelled, rev)
     values ($1, $2, '{}', true, true, 0)
     on conflict (id) do update set cancelled = true, finished = true, updated_at = now()
     where live_games.league_id = excluded.league_id`,
    [id, me.league.id],
  );
  await db.query("delete from live_games where cancelled and updated_at < now() - interval '1 day'");
  // Usunięcie niezakończonej gry = anulowanie (do rejestru zdarzeń).
  return { cancelled: before.length > 0 && !before[0].finished && !before[0].cancelled };
}

/** Wyniki gracza z wybranych gier (wszystkich albo bieżącego sezonu). */
export interface MemberScores {
  /** Gry ligowe (co najmniej dwóch graczy). */
  games: number;
  wins: number;
  /** Średnie miejsce, null gdy brak gier. */
  avgPlace: number | null;
  /** Rzucone serie i średnio punktów na serię (przekroczenia liczą się jako 0). */
  series: number;
  avgPerSeries: number;
  bestSeries: number;
  busts: number;
  /** Ostatnie gry, od najnowszej. */
  recent: MyGame[];
  /** Trafienia w pola tarczy (np. { T20: 4, "5": 9 }) z rzutek wpisywanych osobno; „0” = pudła. */
  hits: Record<string, number>;
  /** Z ilu gier pochodzą trafienia. */
  hitGames: number;
}

export interface MemberStats extends MemberScores {
  id: string;
  name: string;
  color: number;
  icon: string | null;
  active: boolean;
  /** Te same wyniki tylko z gier bieżącego sezonu (kwartału). */
  season: MemberScores & { key: string; name?: string };
  /** Forma: 5 ostatnich gier wobec normy ze wszystkich gier (ligowych i 1 na 1). */
  form: PlayerForm;
  /** Wyróżnienia miesiąca („2026-11”), od najnowszego: Gracz miesiąca i Rozczarowanie. */
  monthTitles: { best: string[]; worst: string[] };
  /** Gablota: trofea za zakończone sezony, od najnowszego. */
  trophies: (SeasonTrophies & { label: string })[];
}

/**
 * Gry 1 na 1 gracza ligi do liczenia formy (przez jego profil 1 na 1).
 * Same punkty i serie – bez rywali, bo gry 1 na 1 są prywatne. Wszystkie gry, bo z nich liczymy normę.
 */
export async function memberDuelFormGames(db: Db, memberId: string): Promise<FormGame[]> {
  const { rows } = await db.query(
    `select d.state, d.winner_id, p.id as me, coalesce(d.ended_at, d.updated_at) as ended
       from duel_profiles p
       join duels d on d.status = 'finished' and (d.inviter_id = p.id or d.rival_id = p.id)
      where p.member_id = $1
      order by ended desc`,
    [memberId],
  );
  return duelFormGames(rows);
}

/** Wiersze zakończonych gier 1 na 1 (state, winner_id, me, ended) → gry do formy. */
export function duelFormGames(rows: { state: unknown; winner_id: string | null; me: string; ended: string | Date }[]): FormGame[] {
  const out: FormGame[] = [];
  for (const r of rows) {
    const fg = formGame(((r.state as { turns?: Turn[] } | null)?.turns) ?? [], r.me, new Date(r.ended).getTime());
    if (fg) out.push(fg);
  }
  return out;
}

interface MemberGameRow {
  id: string;
  finished_at: string | Date;
  target: number;
  turns: Turn[] | null;
  place: number;
  players: number;
}

/** Wyniki gracza z podanych gier (od najnowszej). */
function memberScores(rows: MemberGameRow[], memberId: string): MemberScores {
  let series = 0;
  let points = 0;
  let best = 0;
  let busts = 0;
  const hits: Record<string, number> = {};
  let hitGames = 0;
  for (const g of rows) {
    let counted = false;
    for (const t of g.turns ?? []) {
      if (t.playerId !== memberId) continue;
      for (const f of t.fields ?? []) {
        hits[f] = (hits[f] ?? 0) + 1;
        counted = true;
      }
      series++;
      if (t.bust) busts++;
      else {
        points += t.scored;
        best = Math.max(best, t.scored);
      }
    }
    if (counted) hitGames++;
  }
  return {
    games: rows.length,
    wins: rows.filter((g) => g.place === 1).length,
    avgPlace: rows.length ? rows.reduce((s, g) => s + g.place, 0) / rows.length : null,
    series,
    avgPerSeries: series ? points / series : 0,
    bestSeries: best,
    busts,
    hits,
    hitGames,
    recent: rows.slice(0, 10).map((r) => ({
      id: r.id,
      finishedAt: new Date(r.finished_at).toISOString(),
      target: r.target,
      place: r.place,
      players: r.players,
    })),
  };
}

/**
 * Karta gracza: wyniki ze wszystkich gier ligowych i osobno z bieżącego sezonu.
 * Forma i wyróżnienia miesiąca zawsze z całej historii.
 */
export async function memberStats(db: Db, leagueId: string, memberId: string, now: Date = new Date()): Promise<MemberStats> {
  const member = (await listMembers(db, leagueId, true)).find((m) => m.id === memberId);
  if (!member) throw new UserError("Nie ma takiego gracza w lidze.", 404);
  const { rows: raw } = await db.query(
    `select g.id, g.finished_at, g.target, g.turns, r.place,
            (select count(*)::int from game_results x where x.game_id = g.id) as players
       from game_results r join games g on g.id = r.game_id
      where r.member_id = $1 and g.league_id = $2
        and (select count(*) from game_results x where x.game_id = g.id) > 1
      order by g.finished_at desc`,
    [memberId, leagueId],
  );
  const rows = raw as MemberGameRow[];
  const formGames: FormGame[] = [];
  for (const g of rows) {
    const fg = formGame(g.turns ?? [], memberId, new Date(g.finished_at).getTime());
    if (fg) formGames.push(fg);
  }
  formGames.push(...(await memberDuelFormGames(db, memberId)));
  const monthTitles = titlesOf(await leagueMonths(db, leagueId), memberId);
  const key = seasonKey(now);
  const names = await seasonNames(db, leagueId);
  const seasonName = names.get(key);
  const trophies = seasonTrophies(await trophyGames(db, leagueId), memberId, now).map((t) => ({
    ...t,
    label: seasonLabel(t.season, names.get(t.season)),
  }));
  return {
    id: member.id,
    name: member.name,
    color: member.color,
    icon: member.icon,
    active: member.active,
    ...memberScores(rows, memberId),
    season: {
      key,
      ...(seasonName ? { name: seasonName } : {}),
      ...memberScores(
        rows.filter((g) => seasonKey(g.finished_at) === key),
        memberId,
      ),
    },
    form: computeForm(formGames),
    monthTitles,
    trophies,
  };
}

/** Wszystkie gry rankingowe ligi z seriami i miejscami, od najstarszej. */
async function trophyGames(db: Db, leagueId: string): Promise<TrophyGame[]> {
  const { rows } = await db.query(
    `select g.finished_at, g.target, g.turns,
            coalesce((select json_agg(json_build_object('memberId', r.member_id, 'place', r.place))
                        from game_results r where r.game_id = g.id), '[]') as results
       from games g where g.league_id = $1 order by g.finished_at`,
    [leagueId],
  );
  return rows.map((r) => ({
    finishedAt: new Date(r.finished_at).toISOString(),
    target: r.target,
    turns: (r.turns as Turn[] | null) ?? [],
    results: r.results,
  }));
}

/**
 * Statystyki całej ligi ze wszystkich gier i z bieżącego sezonu. Czas gry (started_at/ended_at)
 * czytamy przez to_jsonb, więc zapytanie działa także zanim te kolumny powstaną.
 */
export async function leagueStats(db: Db, leagueId: string, now: Date = new Date()): Promise<LeagueStatsWithSeason> {
  const [members, { rows }, names] = await Promise.all([
    listMembers(db, leagueId, true),
    db.query(
      `select g.id, g.finished_at, g.target, g.turns,
              to_jsonb(g) ->> 'started_at' as started_at, to_jsonb(g) ->> 'ended_at' as ended_at,
              coalesce((select json_agg(json_build_object('memberId', r.member_id, 'place', r.place))
                          from game_results r where r.game_id = g.id), '[]') as results
         from games g
        where g.league_id = $1
        order by g.finished_at desc`,
      [leagueId],
    ),
    seasonNames(db, leagueId),
  ]);
  const games: StatsGame[] = rows.map((r) => ({
    id: r.id,
    finishedAt: new Date(r.finished_at).toISOString(),
    target: r.target,
    turns: (r.turns as Turn[]) ?? [],
    results: r.results,
    startedAt: r.started_at ? new Date(r.started_at).toISOString() : null,
    endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
  }));
  const people = members.map((m) => ({ id: m.id, name: m.name, color: m.color, icon: m.icon }));
  const key = seasonKey(now);
  const name = names.get(key);
  return {
    ...computeLeagueStats(games, people),
    season: {
      key,
      ...(name ? { name } : {}),
      ...computeLeagueStats(
        games.filter((g) => seasonKey(g.finishedAt) === key),
        people,
      ),
    },
  };
}

/** Statystyki ze wszystkich gier i osobno z bieżącego sezonu (kwartału). */
export interface LeagueStatsWithSeason extends LeagueStats {
  season: LeagueStats & { key: string; name?: string };
}

/**
 * Osiągnięcia wszystkich graczy ligi, liczone z historii gier od najstarszej.
 * `exclude` pomija jedną grę – telefon w trakcie gry dokłada ją sam,
 * żeby wiedzieć, co jest nowe (także gdy gra była już raz zapisana).
 */
export async function leagueAchievements(
  db: Db,
  leagueId: string,
  exclude?: string,
): Promise<{ members: Record<string, AchProgress>; records: RecordsState }> {
  const { rows } = await db.query(
    `select g.id, g.finished_at, g.target, g.turns,
            coalesce((select json_object_agg(r.member_id, r.place)
                        from game_results r where r.game_id = g.id), '{}') as places
       from games g
      where g.league_id = $1 and g.id <> $2
      order by g.finished_at asc, g.id`,
    [leagueId, exclude ?? ""],
  );
  const games: AchGame[] = rows.map((r) => {
    const places = r.places as Record<string, number>;
    return {
      id: r.id,
      target: r.target,
      players: Object.keys(places),
      turns: (r.turns as Turn[]) ?? [],
      at: new Date(r.finished_at).getTime(),
      places,
    };
  });
  // Osiągnięcia i rekordy z tej samej historii: jedno zapytanie, dwie odpowiedzi.
  return { members: computeProgress(games), records: computeRecords(games) };
}

/**
 * Gracz i Rozczarowanie miesiąca: podsumowania miesięcy ligi z historii gier
 * (bez osobnej tabeli). Potrzebne są wszystkie gry – z nich liczymy normę gracza.
 */
export async function leagueMonths(db: Db, leagueId: string): Promise<MonthSummary[]> {
  const { rows } = await db.query(
    `select g.finished_at, g.turns,
            coalesce((select json_agg(json_build_object('memberId', r.member_id, 'place', r.place))
                        from game_results r where r.game_id = g.id), '[]') as results
       from games g
      where g.league_id = $1
      order by g.finished_at`,
    [leagueId],
  );
  return computeMonths(
    rows.map((r) => ({
      finishedAt: new Date(r.finished_at).toISOString(),
      results: r.results,
      turns: (r.turns as Turn[]) ?? [],
    })),
  );
}

/** Karta „Gracz miesiąca” na ekran główny. */
export async function leagueMonthCard(db: Db, leagueId: string): Promise<MonthCard> {
  return homeCard(await leagueMonths(db, leagueId));
}
